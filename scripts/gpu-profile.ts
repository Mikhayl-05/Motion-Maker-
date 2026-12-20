import fs from 'node:fs';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import type {
  ActiveRenderConfig,
  EncoderHintOption,
  GlRendererOption,
  GpuProfile,
  GpuRenderMode,
  HardwareAccelOption,
  QualityPresetOption,
  RenderOptions,
} from '../src/engine/types';

const execFileAsync = promisify(execFile);

const SUPPORTED_HW_ENCODERS = [
  'h264_nvenc',
  'hevc_nvenc',
  'h264_vaapi',
  'hevc_vaapi',
  'h264_qsv',
  'hevc_qsv',
  'h264_videotoolbox',
  'hevc_videotoolbox',
  'h264_amf',
] as const;

export const ALLOWED_GPU_MODES = ['auto', 'gpu-max', 'cpu-safe'] as const;
export const ALLOWED_GL_RENDERERS = [
  'auto',
  'vulkan',
  'angle-egl',
  'egl',
  'angle',
  'swangle',
  'swiftshader',
] as const;
export const ALLOWED_HW_ACCEL = ['auto', 'if-possible', 'required', 'disable'] as const;
export const ALLOWED_ENCODER_HINTS = ['auto', 'nvenc', 'vaapi', 'libx264'] as const;
export const ALLOWED_QUALITY_PRESETS = ['default', 'draft', 'high', 'ultra'] as const;

type ConcreteGlRenderer = Exclude<GlRendererOption, 'auto'>;
type ConcreteHwAccel = Exclude<HardwareAccelOption, 'auto'>;

async function tryExec(
  cmd: string,
  args: string[],
  timeoutMs = 3000,
): Promise<string | null> {
  try {
    const {stdout} = await execFileAsync(cmd, args, {timeout: timeoutMs});
    return stdout.trim();
  } catch {
    return null;
  }
}

function listDriRenderDevices(): string[] {
  try {
    if (!fs.existsSync('/dev/dri')) return [];
    return fs
      .readdirSync('/dev/dri')
      .filter((name) => /^renderD\d+$/.test(name))
      .sort()
      .map((name) => `/dev/dri/${name}`);
  } catch {
    return [];
  }
}

async function detectFfmpegHwEncoders(): Promise<string[]> {
  const out = await tryExec('ffmpeg', ['-hide_banner', '-encoders'], 4000);
  if (!out) return [];
  const found: string[] = [];
  for (const encoder of SUPPORTED_HW_ENCODERS) {
    const pattern = new RegExp(`\\b${encoder}\\b`);
    if (pattern.test(out)) {
      found.push(encoder);
    }
  }
  return found;
}

export async function detectSystemGpuProfile(): Promise<GpuProfile> {
  const cpuCount = Math.max(1, os.cpus().length);
  const totalMemoryGb = Math.max(1, Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10);
  const platform = process.platform;
  const arch = process.arch;

  const [nvidiaOut, vulkanOut, hwEncoders] = await Promise.all([
    tryExec(
      'nvidia-smi',
      ['--query-gpu=name,driver_version,memory.total', '--format=csv,noheader'],
      3000,
    ),
    tryExec('vulkaninfo', ['--summary'], 2500),
    detectFfmpegHwEncoders(),
  ]);

  const driDevices = listDriRenderDevices();
  const vulkanAvailable = Boolean(vulkanOut && /GPU|deviceName/i.test(vulkanOut));

  let vendor: GpuProfile['vendor'] = 'software';
  let gpuAvailable = false;
  let gpuName: string | null = null;
  let driverVersion: string | null = null;
  let vram: string | null = null;

  if (nvidiaOut) {
    const firstLine = nvidiaOut.split('\n')[0]?.trim() ?? '';
    const [name, driver, mem] = firstLine.split(',').map((s) => s.trim());
    if (name) {
      vendor = 'nvidia';
      gpuAvailable = true;
      gpuName = name;
      driverVersion = driver || null;
      vram = mem || null;
    }
  } else if (platform === 'darwin') {
    vendor = 'apple';
    gpuAvailable = true;
    gpuName = arch === 'arm64' ? 'Apple Silicon GPU (Metal)' : 'macOS GPU (Metal)';
  } else if (driDevices.length > 0) {
    gpuAvailable = true;
    const isIntel = Boolean(vulkanOut && /Intel/i.test(vulkanOut));
    const isAmd = Boolean(vulkanOut && /AMD|Radeon/i.test(vulkanOut));
    vendor = isIntel ? 'intel' : isAmd ? 'amd' : 'unknown';
    gpuName = `DRI Render Device (${driDevices[0]})`;
  } else if (platform === 'win32') {
    // On Windows without nvidia-smi, ANGLE can still use Direct3D/WDDM GPU
    vendor = 'unknown';
    gpuAvailable = true;
    gpuName = 'Windows GPU (Direct3D / ANGLE)';
  }

  const hasNvenc = hwEncoders.includes('h264_nvenc');
  const hasVaapi = hwEncoders.includes('h264_vaapi');
  const hasVideoToolbox = hwEncoders.includes('h264_videotoolbox');

  let recommendedGl: ConcreteGlRenderer = 'swangle';
  if (gpuAvailable) {
    if (vendor === 'nvidia') {
      recommendedGl = vulkanAvailable ? 'vulkan' : 'angle-egl';
    } else if (platform === 'darwin' || platform === 'win32') {
      recommendedGl = 'angle';
    } else if (driDevices.length > 0) {
      recommendedGl = vulkanAvailable ? 'vulkan' : 'egl';
    } else {
      recommendedGl = 'angle';
    }
  }

  let recommendedHardwareAcceleration: ConcreteHwAccel = 'disable';
  let recommendedEncoder = 'libx264';

  if (vendor === 'nvidia' && hasNvenc) {
    recommendedHardwareAcceleration = 'if-possible';
    recommendedEncoder = 'h264_nvenc';
  } else if (platform === 'darwin' && hasVideoToolbox) {
    recommendedHardwareAcceleration = 'if-possible';
    recommendedEncoder = 'h264_videotoolbox';
  } else if (driDevices.length > 0 && hasVaapi) {
    recommendedHardwareAcceleration = 'disable';
    recommendedEncoder = 'h264_vaapi';
  }

  const ramLimitedConcurrency = Math.max(1, Math.floor(totalMemoryGb / 2));
  const recommendedConcurrency = gpuAvailable
    ? Math.max(2, Math.min(8, Math.floor(cpuCount * 0.75) || 2, ramLimitedConcurrency))
    : totalMemoryGb <= 6
      ? Math.max(1, Math.min(2, cpuCount))
      : Math.max(2, Math.min(4, Math.floor(cpuCount / 2)));

  return {
    vendor,
    gpuAvailable,
    gpuName,
    driverVersion,
    vram,
    driDevices,
    vulkanAvailable,
    hwEncoders,
    cpuCount,
    totalMemoryGb,
    platform,
    arch,
    recommendedGl,
    recommendedHardwareAcceleration,
    recommendedEncoder,
    recommendedConcurrency,
  };
}

export interface ResolvedRenderPlan {
  config: ActiveRenderConfig;
  chromiumFlags: Record<string, string | boolean>;
  enableMultiProcessOnLinux: boolean;
  jpegQuality: number;
  x264Preset: 'veryfast' | 'medium' | 'slow' | null;
  useVaapiOverride: boolean;
  vaapiDevice: string | null;
}

export function normalizeRenderOptions(raw: Partial<Record<string, unknown>>): RenderOptions {
  const gpuMode: GpuRenderMode = ALLOWED_GPU_MODES.includes(raw.gpuMode as GpuRenderMode)
    ? (raw.gpuMode as GpuRenderMode)
    : 'auto';
  const glRenderer: GlRendererOption = ALLOWED_GL_RENDERERS.includes(
    raw.glRenderer as GlRendererOption,
  )
    ? (raw.glRenderer as GlRendererOption)
    : 'auto';
  const hardwareAcceleration: HardwareAccelOption = ALLOWED_HW_ACCEL.includes(
    raw.hardwareAcceleration as HardwareAccelOption,
  )
    ? (raw.hardwareAcceleration as HardwareAccelOption)
    : 'auto';
  const encoderHint: EncoderHintOption = ALLOWED_ENCODER_HINTS.includes(
    raw.encoderHint as EncoderHintOption,
  )
    ? (raw.encoderHint as EncoderHintOption)
    : 'auto';
  const qualityPreset: QualityPresetOption = ALLOWED_QUALITY_PRESETS.includes(
    raw.qualityPreset as QualityPresetOption,
  )
    ? (raw.qualityPreset as QualityPresetOption)
    : 'default';

  let concurrency: 'auto' | number = 'auto';
  if (raw.concurrency !== undefined && raw.concurrency !== 'auto' && raw.concurrency !== '') {
    const parsed = Number(raw.concurrency);
    if (Number.isFinite(parsed) && parsed >= 1) {
      concurrency = Math.max(1, Math.min(16, Math.round(parsed)));
    }
  }

  return {
    gpuMode,
    glRenderer,
    hardwareAcceleration,
    encoderHint,
    concurrency,
    qualityPreset,
  };
}

export function resolveRenderPlan(
  options: RenderOptions,
  profile: GpuProfile,
): ResolvedRenderPlan {
  const isCpuSafe = options.gpuMode === 'cpu-safe';
  const isGpuMax = options.gpuMode === 'gpu-max';

  // Resolve OpenGL / WebGL backend
  let gl: ConcreteGlRenderer;
  if (options.glRenderer !== 'auto') {
    gl = options.glRenderer;
  } else if (isCpuSafe) {
    gl = 'swangle';
  } else if (isGpuMax) {
    if (profile.vendor === 'nvidia') {
      gl = profile.vulkanAvailable ? 'vulkan' : 'angle-egl';
    } else if (profile.platform === 'darwin' || profile.platform === 'win32') {
      gl = 'angle';
    } else {
      gl = profile.vulkanAvailable ? 'vulkan' : 'egl';
    }
  } else {
    gl = profile.recommendedGl;
  }

  const isSoftwareGl = gl === 'swangle' || gl === 'swiftshader';

  // Resolve hardware video encoding
  let useVaapiOverride = false;
  let vaapiDevice: string | null = null;
  let hardwareAcceleration: ConcreteHwAccel;
  let encoder = 'libx264';

  const hasNvenc = profile.hwEncoders.includes('h264_nvenc');
  const hasVaapi =
    profile.hwEncoders.includes('h264_vaapi') && profile.driDevices.length > 0;
  const hasVideoToolbox =
    profile.platform === 'darwin' && profile.hwEncoders.includes('h264_videotoolbox');

  if (isCpuSafe || options.encoderHint === 'libx264') {
    hardwareAcceleration = 'disable';
    encoder = 'libx264';
  } else if (options.encoderHint === 'vaapi' && hasVaapi) {
    hardwareAcceleration = 'disable';
    useVaapiOverride = true;
    vaapiDevice = profile.driDevices[0];
    encoder = 'h264_vaapi';
  } else if (options.encoderHint === 'nvenc') {
    hardwareAcceleration = options.hardwareAcceleration === 'required' ? 'required' : 'if-possible';
    encoder = 'h264_nvenc';
  } else if (options.hardwareAcceleration !== 'auto') {
    hardwareAcceleration = options.hardwareAcceleration;
    if (hardwareAcceleration === 'disable') {
      encoder = 'libx264';
    } else if (profile.vendor === 'nvidia' || hasNvenc) {
      encoder = 'h264_nvenc';
    } else if (hasVideoToolbox) {
      encoder = 'h264_videotoolbox';
    } else {
      encoder = 'libx264';
    }
  } else if (isGpuMax) {
    if (profile.vendor === 'nvidia' && hasNvenc) {
      hardwareAcceleration = 'required';
      encoder = 'h264_nvenc';
    } else if (hasVideoToolbox) {
      hardwareAcceleration = 'required';
      encoder = 'h264_videotoolbox';
    } else if (hasVaapi) {
      hardwareAcceleration = 'disable';
      useVaapiOverride = true;
      vaapiDevice = profile.driDevices[0];
      encoder = 'h264_vaapi';
    } else {
      hardwareAcceleration = 'if-possible';
      encoder = profile.recommendedEncoder;
    }
  } else {
    // auto
    if (profile.vendor === 'nvidia' && hasNvenc) {
      hardwareAcceleration = 'if-possible';
      encoder = 'h264_nvenc';
    } else if (hasVideoToolbox) {
      hardwareAcceleration = 'if-possible';
      encoder = 'h264_videotoolbox';
    } else if (hasVaapi && profile.gpuAvailable) {
      hardwareAcceleration = 'disable';
      useVaapiOverride = true;
      vaapiDevice = profile.driDevices[0];
      encoder = 'h264_vaapi';
    } else {
      hardwareAcceleration = 'disable';
      encoder = 'libx264';
    }
  }

  // Concurrency
  const ramMax = Math.max(1, Math.floor(profile.totalMemoryGb / 2));
  let concurrency = profile.recommendedConcurrency;
  if (typeof options.concurrency === 'number') {
    concurrency = Math.max(1, Math.min(16, Math.round(options.concurrency)));
  } else if (isCpuSafe) {
    concurrency = Math.max(1, Math.min(2, profile.cpuCount));
  } else if (isGpuMax) {
    concurrency = Math.max(2, Math.min(12, profile.cpuCount, ramMax));
  }

  // Quality preset uses videoBitrate (never crf) so NVENC/VideoToolbox work seamlessly
  let videoBitrate: string | null = null;
  let jpegQuality = 90;
  let x264Preset: 'veryfast' | 'medium' | 'slow' | null = null;

  switch (options.qualityPreset) {
    case 'draft':
      videoBitrate = '6M';
      jpegQuality = 82;
      x264Preset = 'veryfast';
      break;
    case 'high':
      videoBitrate = '16M';
      jpegQuality = 94;
      x264Preset = 'medium';
      break;
    case 'ultra':
      videoBitrate = '30M';
      jpegQuality = 96;
      x264Preset = 'slow';
      break;
    default:
      videoBitrate = null;
      jpegQuality = 90;
      x264Preset = 'medium';
      break;
  }

  if (hardwareAcceleration !== 'disable' || useVaapiOverride) {
    x264Preset = null;
  }

  // Chromium flags tuned for hardware GPU vs software fallback
  const chromiumFlags: Record<string, string | boolean> = isSoftwareGl
    ? {
        'enable-unsafe-swiftshader': true,
      }
    : {
        'ignore-gpu-blocklist': true,
        'enable-gpu-rasterization': true,
        'enable-zero-copy': true,
        'enable-webgl': true,
        'disable-gpu-vsync': true,
      };

  return {
    config: {
      gpuMode: options.gpuMode,
      gl,
      hardwareAcceleration,
      encoder,
      concurrency,
      qualityPreset: options.qualityPreset,
      videoBitrate,
      jpegQuality,
    },
    chromiumFlags,
    enableMultiProcessOnLinux: true,
    jpegQuality,
    x264Preset,
    useVaapiOverride,
    vaapiDevice,
  };
}

/**
 * Rewrites Remotion's libx264 FFmpeg arguments to use VAAPI hardware encoding
 * on Linux AMD/Intel GPUs when explicitly chosen or auto-selected.
 */
export function buildVaapiFfmpegArgs(
  args: string[],
  vaapiDevice: string,
  videoBitrate: string | null,
): string[] {
  const result: string[] = [];
  let replacedCodec = false;

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '-c:v' || token === '-vcodec') {
      const next = args[i + 1];
      if (next === 'libx264') {
        result.push('-c:v', 'h264_vaapi');
        replacedCodec = true;
        i++;
        continue;
      }
    }
    if (token === '-pix_fmt') {
      const next = args[i + 1];
      if (next === 'yuv420p') {
        // Upload frames to VAAPI surface in NV12 format
        result.push('-vf', 'format=nv12,hwupload');
        i++;
        continue;
      }
    }
    // Strip x264-only flags that h264_vaapi does not support
    if (token === '-crf' || token === '-preset' || token === '-tune') {
      i++;
      continue;
    }
    result.push(token);
  }

  if (!replacedCodec) {
    return args;
  }

  const finalArgs = ['-vaapi_device', vaapiDevice, ...result];
  if (videoBitrate && !finalArgs.includes('-b:v')) {
    // Insert bitrate before the output file (last element)
    finalArgs.splice(finalArgs.length - 1, 0, '-b:v', videoBitrate);
  }
  return finalArgs;
}
