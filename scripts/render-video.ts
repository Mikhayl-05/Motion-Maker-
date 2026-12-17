import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {DEFAULT_PROJECT_ID, getVideoProjectById} from '../src/projects';
import {MOTION_MAKER_REEL_AUDIO_SPEC, synthesizeWavFromSpec} from './generate-audio';

async function main() {
  const rootDir = process.cwd();
  const compositionId = process.env.MOTION_MAKER_COMPOSITION_ID || DEFAULT_PROJECT_ID;
  const project = getVideoProjectById(compositionId);

  const requestedOutput = process.env.MOTION_MAKER_OUTPUT_FILE || project.outputFileName;
  const safeOutputName = path.basename(requestedOutput).replace(/[^a-zA-Z0-9._-]/g, '_');
  const outputLocation = path.resolve(rootDir, 'out', safeOutputName);
  fs.mkdirSync(path.dirname(outputLocation), {recursive: true});

  const audioSrc = process.env.MOTION_MAKER_AUDIO_SRC ?? project.defaultAudioSrc;
  const enableAudio = process.env.MOTION_MAKER_ENABLE_AUDIO !== 'false';
  const parsedVolume = Number(process.env.MOTION_MAKER_AUDIO_VOLUME ?? project.defaultAudioVolume);
  const audioVolume = Number.isFinite(parsedVolume)
    ? Math.max(0, Math.min(1, parsedVolume))
    : project.defaultAudioVolume;
  const parsedFadeIn = Number(process.env.MOTION_MAKER_FADE_IN_FRAMES ?? project.defaultFadeInFrames);
  const fadeInFrames = Number.isFinite(parsedFadeIn)
    ? Math.max(0, Math.round(parsedFadeIn))
    : project.defaultFadeInFrames;
  const parsedFadeOut = Number(process.env.MOTION_MAKER_FADE_OUT_FRAMES ?? project.defaultFadeOutFrames);
  const fadeOutFrames = Number.isFinite(parsedFadeOut)
    ? Math.max(0, Math.round(parsedFadeOut))
    : project.defaultFadeOutFrames;

  // Ensure default reel soundtrack exists if selected
  if (audioSrc === 'audio/motion_maker_reel.wav') {
    const defaultAudioPath = path.resolve(rootDir, 'public', audioSrc);
    if (!fs.existsSync(defaultAudioPath)) {
      console.log('Synthesizing default studio audio...');
      synthesizeWavFromSpec(defaultAudioPath, MOTION_MAKER_REEL_AUDIO_SPEC);
    }
  }

  const entryPoint = path.resolve(rootDir, 'src/remotion-entry.ts');
  console.log('Bundling Remotion composition...');
  const bundleLocation = await bundle({
    entryPoint,
    publicDir: path.resolve(rootDir, 'public'),
  });

  const inputProps = {
    audioSrc,
    audioVolume,
    enableAudio,
    fadeInFrames,
    fadeOutFrames,
  };

  console.log(`Selecting composition "${project.id}"...`);
  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: project.id,
    inputProps,
    chromiumOptions: {
      gl: 'swangle',
      flags: {
        'enable-unsafe-swiftshader': true,
      },
    },
  });

  console.log(
    `Rendering ${composition.width}x${composition.height} @ ${composition.fps}fps (${composition.durationInFrames} frames) to ${outputLocation}...`,
  );

  let lastLoggedPct = -2;
  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    inputProps,
    codec: 'h264',
    outputLocation,
    imageFormat: 'jpeg',
    jpegQuality: 90,
    pixelFormat: 'yuv420p',
    concurrency: 2,
    timeoutInMilliseconds: 180000,
    chromiumOptions: {
      gl: 'swangle',
      enableMultiProcessOnLinux: true,
      flags: {
        'enable-unsafe-swiftshader': true,
      },
    },
    onProgress: ({progress, renderedFrames, encodedFrames}) => {
      const pct = Math.floor(progress * 100);
      if (pct >= lastLoggedPct + 2 || pct === 100) {
        lastLoggedPct = pct;
        console.log(
          `Render progress: ${pct}% (rendered ${renderedFrames}/${composition.durationInFrames}, encoded ${encodedFrames}/${composition.durationInFrames})`,
        );
      }
    },
  });

  const stats = fs.statSync(outputLocation);
  console.log(`Rendered MP4 saved: ${outputLocation} (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`);

  try {
    const ffprobeOut = execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=format_name,duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames',
        '-of',
        'json',
        outputLocation,
      ],
      {encoding: 'utf-8'},
    );
    console.log('ffprobe verification:\n', ffprobeOut);
  } catch {
    console.warn('ffprobe verification skipped (ffprobe unavailable)');
  }
}

main().catch((err) => {
  console.error('Remotion render failed:', err);
  process.exit(1);
});
