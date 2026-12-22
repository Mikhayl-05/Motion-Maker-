import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {execFile, spawn, type ChildProcess} from 'node:child_process';
import {promisify} from 'node:util';
import type {ActiveRenderConfig} from './src/engine/types';
import {detectSystemGpuProfile, normalizeRenderOptions, resolveRenderPlan} from './scripts/gpu-profile.ts';

const execFileAsync = promisify(execFile);

interface ProbeMetadata {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  codec: string;
  audioCodec: string | null;
  container: string;
  nbFrames: number;
}

interface RenderJobState {
  inProgress: boolean;
  compositionId: string | null;
  outputFileName: string | null;
  progress: number;
  renderedFrames: number;
  encodedFrames: number;
  totalFrames: number;
  message: string;
  error: string | null;
  startedAt: string | null;
  elapsedSec: number;
  renderFps: number;
  activeConfig: ActiveRenderConfig | null;
  logs: string[];
}

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_ASSET_BYTES = 25 * 1024 * 1024;
const DEFAULT_OUTPUT_NAME = 'MotionMaker_Reel_16x9.mp4';

const ALLOWED_AUDIO_EXT = /\.(wav|mp3|ogg|m4a|aac)$/i;
const ALLOWED_ASSET_EXT = /\.(png|jpg|jpeg|webp|svg|woff2|ttf|otf|glb|gltf|mp4|webm)$/i;
const SAFE_COMPOSITION_ID = /^[a-zA-Z0-9_-]{1,80}$/;
const SAFE_OUTPUT_FILENAME = /^[a-zA-Z0-9_.-]{1,100}\.mp4$/;
const SAFE_FILENAME = /^[a-zA-Z0-9._-]+$/;

const renderState: RenderJobState = {
  inProgress: false,
  compositionId: null,
  outputFileName: null,
  progress: 0,
  renderedFrames: 0,
  encodedFrames: 0,
  totalFrames: 0,
  message: 'Idle',
  error: null,
  startedAt: null,
  elapsedSec: 0,
  renderFps: 0,
  activeConfig: null,
  logs: [],
};

let activeRenderProcess: ChildProcess | null = null;

function pushRenderLog(line: string) {
  const cleaned = line.trim();
  if (!cleaned) return;
  renderState.logs = [...renderState.logs.slice(-29), cleaned];
}

function resolveConfinedPath(baseDir: string, fileName: string): string | null {
  const cleanName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleanName || cleanName === '.' || cleanName === '..' || !SAFE_FILENAME.test(cleanName)) {
    return null;
  }
  const resolved = path.resolve(baseDir, cleanName);
  const normalizedBase = path.resolve(baseDir) + path.sep;
  if (!resolved.startsWith(normalizedBase)) {
    return null;
  }
  return resolved;
}

function isSafeAudioSource(src: string): boolean {
  if (!src) return true;
  if (src.includes('..') || /[\0\r\n]/.test(src)) return false;
  if (src.startsWith('http://') || src.startsWith('https://')) {
    try {
      const url = new URL(src);
      const host = url.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host === '169.254.169.254' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
  return /^[a-zA-Z0-9/_.-]+$/.test(src);
}

function classifyAssetKind(name: string): 'image' | 'video' | 'font' | '3d' | 'other' {
  if (/\.(png|jpg|jpeg|webp|svg)$/i.test(name)) return 'image';
  if (/\.(mp4|webm)$/i.test(name)) return 'video';
  if (/\.(woff2|ttf|otf)$/i.test(name)) return 'font';
  if (/\.(glb|gltf)$/i.test(name)) return '3d';
  return 'other';
}

async function checkBinary(cmd: string): Promise<boolean> {
  try {
    await execFileAsync('which', [cmd]);
    return true;
  } catch {
    return false;
  }
}

async function probeMp4(filePath: string): Promise<ProbeMetadata | null> {
  try {
    const {stdout} = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=format_name,duration:stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames',
      '-of',
      'json',
      filePath,
    ]);
    const parsed = JSON.parse(stdout) as {
      format?: {format_name?: string; duration?: string};
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
        nb_frames?: string;
      }>;
    };
    const videoStream = parsed.streams?.find((s) => s.codec_type === 'video');
    const audioStream = parsed.streams?.find((s) => s.codec_type === 'audio');
    if (!videoStream) return null;

    let fps = 30;
    if (videoStream.r_frame_rate && videoStream.r_frame_rate.includes('/')) {
      const [num, den] = videoStream.r_frame_rate.split('/').map(Number);
      if (den > 0) fps = Math.round((num / den) * 100) / 100;
    }

    return {
      width: videoStream.width ?? 1920,
      height: videoStream.height ?? 1080,
      fps,
      durationSec: Number(parsed.format?.duration ?? 0),
      codec: videoStream.codec_name ?? 'h264',
      audioCodec: audioStream?.codec_name ?? null,
      container: parsed.format?.format_name ?? 'mp4',
      nbFrames: Number(videoStream.nb_frames ?? 0),
    };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  const rootDir = process.cwd();
  const outDir = path.resolve(rootDir, 'out');
  const audioDir = path.resolve(rootDir, 'public/audio');
  const assetsDir = path.resolve(rootDir, 'public/assets');

  fs.mkdirSync(outDir, {recursive: true});
  fs.mkdirSync(audioDir, {recursive: true});
  fs.mkdirSync(assetsDir, {recursive: true});

  app.use(express.json({limit: '35mb'}));

  app.get('/api/system/capabilities', async (_req, res) => {
    const [ffmpegAvailable, ffprobeAvailable, gpu] = await Promise.all([
      checkBinary('ffmpeg'),
      checkBinary('ffprobe'),
      detectSystemGpuProfile(),
    ]);
    const remotionDir = path.resolve(rootDir, 'node_modules/.remotion');
    const remotionBrowserReady = fs.existsSync(remotionDir);
    res.json({
      nodeVersion: process.version,
      ffmpegAvailable,
      ffprobeAvailable,
      remotionBrowserReady,
      renderSupported: ffmpegAvailable,
      gpu,
    });
  });

  app.get('/api/video/status', async (req, res) => {
    const requested = typeof req.query.output === 'string' ? req.query.output : DEFAULT_OUTPUT_NAME;
    const outputFileName = SAFE_OUTPUT_FILENAME.test(path.basename(requested))
      ? path.basename(requested)
      : DEFAULT_OUTPUT_NAME;
    const outputFile = resolveConfinedPath(outDir, outputFileName);

    if (!outputFile) {
      res.status(400).json({error: 'Invalid output filename'});
      return;
    }

    const exists = fs.existsSync(outputFile);
    let sizeBytes = 0;
    let updatedAt: string | null = null;
    let probe: ProbeMetadata | null = null;

    if (exists) {
      const stat = fs.statSync(outputFile);
      sizeBytes = stat.size;
      updatedAt = stat.mtime.toISOString();
      probe = await probeMp4(outputFile);
    }

    res.json({
      exists,
      outputFileName,
      outputPath: `out/${outputFileName}`,
      sizeBytes,
      updatedAt,
      probe,
      render: renderState,
    });
  });

  app.get('/api/video/stream', (req, res) => {
    const requested = typeof req.query.output === 'string' ? req.query.output : DEFAULT_OUTPUT_NAME;
    const outputFile = resolveConfinedPath(outDir, path.basename(requested));
    if (!outputFile || !SAFE_OUTPUT_FILENAME.test(path.basename(outputFile))) {
      res.status(400).json({error: 'Invalid output filename'});
      return;
    }
    if (!fs.existsSync(outputFile)) {
      res.status(404).json({error: 'Rendered MP4 not found'});
      return;
    }

    const stat = fs.statSync(outputFile);
    const total = stat.size;
    const rangeHeader = req.headers.range;

    if (rangeHeader) {
      const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        if (start >= total || start > end) {
          res.status(416).end();
          return;
        }
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': 'video/mp4',
        });
        fs.createReadStream(outputFile, {start, end}).pipe(res);
        return;
      }
    }

    res.writeHead(200, {
      'Content-Length': total,
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(outputFile).pipe(res);
  });

  app.get('/api/video/download', (req, res) => {
    const requested = typeof req.query.output === 'string' ? req.query.output : DEFAULT_OUTPUT_NAME;
    const cleanName = path.basename(requested);
    const outputFile = resolveConfinedPath(outDir, cleanName);
    if (!outputFile || !SAFE_OUTPUT_FILENAME.test(cleanName)) {
      res.status(400).json({error: 'Invalid output filename'});
      return;
    }
    if (!fs.existsSync(outputFile)) {
      res.status(404).json({error: 'Rendered MP4 not found'});
      return;
    }
    res.download(outputFile, cleanName);
  });

  app.get('/api/audio/tracks', (_req, res) => {
    fs.mkdirSync(audioDir, {recursive: true});
    const files = fs
      .readdirSync(audioDir)
      .filter((f) => ALLOWED_AUDIO_EXT.test(f))
      .map((name) => {
        const stat = fs.statSync(path.join(audioDir, name));
        return {
          name,
          relativePath: `audio/${name}`,
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        };
      });
    res.json({tracks: files});
  });

  app.post('/api/audio/upload', (req, res) => {
    const {filename, dataBase64} = (req.body ?? {}) as {
      filename?: string;
      dataBase64?: string;
    };
    if (typeof filename !== 'string' || typeof dataBase64 !== 'string' || !filename || !dataBase64) {
      res.status(400).json({error: 'Missing filename or audio payload'});
      return;
    }
    const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!ALLOWED_AUDIO_EXT.test(safeName)) {
      res.status(400).json({error: 'Unsupported audio format (allowed: wav, mp3, ogg, m4a, aac)'});
      return;
    }
    const targetPath = resolveConfinedPath(audioDir, safeName);
    if (!targetPath) {
      res.status(400).json({error: 'Invalid audio filename'});
      return;
    }

    const cleanB64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_AUDIO_BYTES) {
      res.status(413).json({error: 'Audio file must be between 1 byte and 20 MB'});
      return;
    }

    fs.mkdirSync(audioDir, {recursive: true});
    fs.writeFileSync(targetPath, buffer);
    res.json({relativePath: `audio/${safeName}`, name: safeName, sizeBytes: buffer.byteLength});
  });

  app.delete('/api/audio/:name', (req, res) => {
    const targetPath = resolveConfinedPath(audioDir, req.params.name);
    if (!targetPath || !ALLOWED_AUDIO_EXT.test(targetPath)) {
      res.status(400).json({error: 'Invalid audio track name'});
      return;
    }
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({error: 'Audio track not found'});
      return;
    }
    fs.unlinkSync(targetPath);
    res.json({deleted: true});
  });

  app.get('/api/assets', (_req, res) => {
    fs.mkdirSync(assetsDir, {recursive: true});
    const assets = fs
      .readdirSync(assetsDir)
      .filter((f) => ALLOWED_ASSET_EXT.test(f))
      .map((name) => {
        const stat = fs.statSync(path.join(assetsDir, name));
        return {
          name,
          relativePath: `assets/${name}`,
          kind: classifyAssetKind(name),
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        };
      });
    res.json({assets});
  });

  app.post('/api/assets/upload', (req, res) => {
    const {filename, dataBase64} = (req.body ?? {}) as {
      filename?: string;
      dataBase64?: string;
    };
    if (typeof filename !== 'string' || typeof dataBase64 !== 'string' || !filename || !dataBase64) {
      res.status(400).json({error: 'Missing filename or asset payload'});
      return;
    }
    const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!ALLOWED_ASSET_EXT.test(safeName)) {
      res.status(400).json({
        error: 'Unsupported asset format (allowed: png, jpg, webp, svg, woff2, ttf, otf, glb, gltf, mp4, webm)',
      });
      return;
    }
    const targetPath = resolveConfinedPath(assetsDir, safeName);
    if (!targetPath) {
      res.status(400).json({error: 'Invalid asset filename'});
      return;
    }

    const cleanB64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_ASSET_BYTES) {
      res.status(413).json({error: 'Asset file must be between 1 byte and 25 MB'});
      return;
    }

    fs.mkdirSync(assetsDir, {recursive: true});
    fs.writeFileSync(targetPath, buffer);
    res.json({
      relativePath: `assets/${safeName}`,
      name: safeName,
      kind: classifyAssetKind(safeName),
      sizeBytes: buffer.byteLength,
    });
  });

  app.delete('/api/assets/:name', (req, res) => {
    const targetPath = resolveConfinedPath(assetsDir, req.params.name);
    if (!targetPath || !ALLOWED_ASSET_EXT.test(targetPath)) {
      res.status(400).json({error: 'Invalid asset name'});
      return;
    }
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({error: 'Asset not found'});
      return;
    }
    fs.unlinkSync(targetPath);
    res.json({deleted: true});
  });

  app.post('/api/video/render', async (req, res) => {
    if (renderState.inProgress) {
      res.status(409).json({error: 'A render job is already in progress'});
      return;
    }

    const body = (req.body ?? {}) as {
      compositionId?: string;
      outputFileName?: string;
      audioSrc?: string;
      audioVolume?: number;
      enableAudio?: boolean;
      fadeInFrames?: number;
      fadeOutFrames?: number;
      gpuMode?: string;
      glRenderer?: string;
      hardwareAcceleration?: string;
      encoderHint?: string;
      concurrency?: string | number;
      qualityPreset?: string;
    };

    const {
      compositionId,
      outputFileName,
      audioSrc,
      audioVolume,
      enableAudio,
      fadeInFrames,
      fadeOutFrames,
    } = body;

    if (typeof compositionId !== 'string' || !SAFE_COMPOSITION_ID.test(compositionId)) {
      res.status(400).json({error: 'Invalid compositionId'});
      return;
    }

    const safeOutput =
      typeof outputFileName === 'string' && SAFE_OUTPUT_FILENAME.test(path.basename(outputFileName))
        ? path.basename(outputFileName)
        : DEFAULT_OUTPUT_NAME;

    const cleanAudioSrc = typeof audioSrc === 'string' ? audioSrc.trim() : '';
    if (!isSafeAudioSource(cleanAudioSrc)) {
      res.status(400).json({error: 'Invalid or disallowed audioSrc'});
      return;
    }

    const safeVolume =
      typeof audioVolume === 'number' && Number.isFinite(audioVolume)
        ? Math.max(0, Math.min(1, audioVolume))
        : 0.9;
    const safeFadeIn =
      typeof fadeInFrames === 'number' && Number.isFinite(fadeInFrames)
        ? Math.max(0, Math.min(600, Math.round(fadeInFrames)))
        : 12;
    const safeFadeOut =
      typeof fadeOutFrames === 'number' && Number.isFinite(fadeOutFrames)
        ? Math.max(0, Math.min(600, Math.round(fadeOutFrames)))
        : 30;

    const gpuOptions = normalizeRenderOptions({
      gpuMode: body.gpuMode,
      glRenderer: body.glRenderer,
      hardwareAcceleration: body.hardwareAcceleration,
      encoderHint: body.encoderHint,
      concurrency: body.concurrency,
      qualityPreset: body.qualityPreset,
    });
    const gpuProfile = await detectSystemGpuProfile();
    const resolvedPlan = resolveRenderPlan(gpuOptions, gpuProfile);

    renderState.inProgress = true;
    renderState.compositionId = compositionId;
    renderState.outputFileName = safeOutput;
    renderState.progress = 0;
    renderState.renderedFrames = 0;
    renderState.encodedFrames = 0;
    renderState.totalFrames = 0;
    renderState.message = 'Starting Remotion render';
    renderState.error = null;
    renderState.startedAt = new Date().toISOString();
    renderState.elapsedSec = 0;
    renderState.renderFps = 0;
    renderState.activeConfig = resolvedPlan.config;
    renderState.logs = [];

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      MOTION_MAKER_COMPOSITION_ID: compositionId,
      MOTION_MAKER_OUTPUT_FILE: safeOutput,
      MOTION_MAKER_AUDIO_SRC: cleanAudioSrc,
      MOTION_MAKER_AUDIO_VOLUME: String(safeVolume),
      MOTION_MAKER_ENABLE_AUDIO: enableAudio === false ? 'false' : 'true',
      MOTION_MAKER_FADE_IN_FRAMES: String(safeFadeIn),
      MOTION_MAKER_FADE_OUT_FRAMES: String(safeFadeOut),
      MOTION_MAKER_GPU_MODE: gpuOptions.gpuMode,
      MOTION_MAKER_GL: gpuOptions.glRenderer,
      MOTION_MAKER_HW_ACCEL: gpuOptions.hardwareAcceleration,
      MOTION_MAKER_ENCODER: gpuOptions.encoderHint,
      MOTION_MAKER_CONCURRENCY:
        gpuOptions.concurrency === 'auto' ? 'auto' : String(gpuOptions.concurrency),
      MOTION_MAKER_QUALITY: gpuOptions.qualityPreset,
    };

    const localTsx = path.resolve(rootDir, 'node_modules/.bin/tsx');
    const cmd = fs.existsSync(localTsx) ? localTsx : 'npx';
    const args = fs.existsSync(localTsx)
      ? ['scripts/render-video.ts']
      : ['--no-install', 'tsx', 'scripts/render-video.ts'];

    const child = spawn(cmd, args, {
      cwd: rootDir,
      env,
      shell: false,
    });
    activeRenderProcess = child;

    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      for (const line of text.split('\n')) {
        pushRenderLog(line);
        if (line.startsWith('Render plan: ')) {
          try {
            renderState.activeConfig = JSON.parse(line.slice('Render plan: '.length)) as ActiveRenderConfig;
          } catch {
            // ignore malformed plan line
          }
        }
      }
      const match =
        /Render progress:\s*(\d+)%\s*\(rendered\s*(\d+)\/(\d+),\s*encoded\s*(\d+)\/(\d+)(?:,\s*speed\s*([\d.]+)\s*fps,\s*elapsed\s*([\d.]+)s)?\)/.exec(
          text,
        );
      if (match) {
        renderState.progress = Number(match[1]);
        renderState.renderedFrames = Number(match[2]);
        renderState.totalFrames = Number(match[3]);
        renderState.encodedFrames = Number(match[4]);
        if (match[6]) renderState.renderFps = Number(match[6]);
        if (match[7]) renderState.elapsedSec = Number(match[7]);
        renderState.message = `Rendering frames (${renderState.progress}%)`;
      } else if (text.includes('Bundling')) {
        renderState.message = 'Bundling Remotion project';
      } else if (text.includes('Selecting')) {
        renderState.message = `Initializing Chromium (${resolvedPlan.config.gl})`;
      } else if (text.includes('Rendered MP4 saved')) {
        renderState.message = 'Verifying MP4 stream';
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      const msg = chunk.toString().trim();
      for (const line of msg.split('\n')) {
        pushRenderLog(line);
      }
      if (msg.includes('Error') || msg.includes('failed')) {
        renderState.error = msg.slice(0, 320);
      }
    });

    child.on('error', (err) => {
      renderState.inProgress = false;
      activeRenderProcess = null;
      renderState.error = err.message;
      renderState.message = 'Render process error';
    });

    child.on('close', (code, signal) => {
      renderState.inProgress = false;
      activeRenderProcess = null;
      if (signal === 'SIGTERM' || signal === 'SIGKILL') {
        renderState.message = 'Render cancelled';
        renderState.error = 'Render cancelled by user';
      } else if (code === 0) {
        renderState.progress = 100;
        renderState.message = 'Render complete';
      } else {
        renderState.error = renderState.error ?? `Render exited with code ${code}`;
        renderState.message = 'Render failed';
      }
    });

    res.json({
      started: true,
      compositionId,
      outputFileName: safeOutput,
      activeConfig: resolvedPlan.config,
    });
  });

  app.post('/api/video/cancel', (_req, res) => {
    if (!renderState.inProgress || !activeRenderProcess) {
      res.status(400).json({error: 'No render job is currently running'});
      return;
    }
    activeRenderProcess.kill('SIGTERM');
    res.json({cancelling: true});
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    const publicDir = path.resolve(rootDir, 'public');
    app.use(express.static(distDir));
    app.use(express.static(publicDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Motion Maker Studio Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
