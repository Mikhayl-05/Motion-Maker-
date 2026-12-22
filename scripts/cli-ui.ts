import {execFile} from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import type {
  ActiveRenderConfig,
  EncoderHintOption,
  GlRendererOption,
  GpuProfile,
  GpuRenderMode,
  QualityPresetOption,
  RenderOptions,
  VideoProjectDefinition,
} from '../src/engine/types';
import {
  ALLOWED_QUALITY_PRESETS,
  resolveRenderPlan,
} from './gpu-profile';

const ESC = '\x1b[';

export const ansi = {
  reset: `${ESC}0m`,
  bold: `${ESC}1m`,
  dim: `${ESC}2m`,
  italic: `${ESC}3m`,
  underline: `${ESC}4m`,
  hideCursor: `${ESC}?25l`,
  showCursor: `${ESC}?25h`,
  clearScreen: `${ESC}2J${ESC}H`,
  clearLine: `${ESC}2K`,
  up: (n = 1) => (n > 0 ? `${ESC}${n}A` : ''),
  // Studio palette (purple/violet, cyan, emerald, amber, zinc)
  violet: `${ESC}38;2;167;139;250m`,
  violetStrong: `${ESC}38;2;139;92;246m`,
  cyan: `${ESC}38;2;56;189;248m`,
  emerald: `${ESC}38;2;52;211;153m`,
  amber: `${ESC}38;2;251;191;36m`,
  rose: `${ESC}38;2;251;113;133m`,
  white: `${ESC}38;2;255;255;255m`,
  muted: `${ESC}38;2;161;161;170m`,
  dimText: `${ESC}38;2;113;113;122m`,
  bgSelected: `${ESC}48;2;46;36;74m`,
  bgHeader: `${ESC}48;2;22;22;30m`,
};

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
}

function padRightVisible(str: string, width: number): string {
  const visible = stripAnsi(str).length;
  if (visible >= width) return str;
  return str + ' '.repeat(width - visible);
}

function boxRow(content: string, innerWidth = 70): string {
  return `${ansi.dimText}│${ansi.reset} ${padRightVisible(content, innerWidth)} ${ansi.dimText}│${ansi.reset}`;
}

function boxTop(title: string, innerWidth = 70): string {
  const titlePart = title ? ` ${title} ` : '';
  const remaining = Math.max(0, innerWidth + 2 - stripAnsi(titlePart).length - 2);
  return `${ansi.dimText}┌─${ansi.violet}${ansi.bold}${titlePart}${ansi.reset}${ansi.dimText}${'─'.repeat(remaining)}┐${ansi.reset}`;
}

function boxDivider(innerWidth = 70): string {
  return `${ansi.dimText}├${'─'.repeat(innerWidth + 2)}┤${ansi.reset}`;
}

function boxBottom(innerWidth = 70): string {
  return `${ansi.dimText}└${'─'.repeat(innerWidth + 2)}┘${ansi.reset}`;
}

export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function printStudioBanner(): void {
  const lines = [
    '',
    `${ansi.violetStrong}  ███╗   ███╗ ██████╗ ████████╗██╗ ██████╗ ███╗   ██╗    ${ansi.cyan}███╗   ███╗ █████╗ ██╗  ██╗███████╗██████╗ ${ansi.reset}`,
    `${ansi.violetStrong}  ████╗ ████║██╔═══██╗╚══██╔══╝██║██╔═══██╗████╗  ██║    ${ansi.cyan}████╗ ████║██╔══██╗██║ ██╔╝██╔════╝██╔══██╗${ansi.reset}`,
    `${ansi.violet}  ██╔████╔██║██║   ██║   ██║   ██║██║   ██║██╔██╗ ██║    ${ansi.cyan}██╔████╔██║███████║█████╔╝ █████╗  ██████╔╝${ansi.reset}`,
    `${ansi.violet}  ██║╚██╔╝██║██║   ██║   ██║   ██║██║   ██║██║╚██╗██║    ${ansi.cyan}██║╚██╔╝██║██╔══██║██╔═██╗ ██╔══╝  ██╔══██╗${ansi.reset}`,
    `${ansi.muted}  ██║ ╚═╝ ██║╚██████╔╝   ██║   ██║╚██████╔╝██║ ╚████║    ${ansi.muted}██║ ╚═╝ ██║██║  ██║██║  ██╗███████╗██║  ██║${ansi.reset}`,
    `${ansi.dimText}  ╚═╝     ╚═╝ ╚═════╝    ╚═╝   ╚═╝ ╚═════╝ ╚═╝  ╚═══╝    ╚═╝     ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝${ansi.reset}`,
    `  ${ansi.dim}GPU-Accelerated Remotion & Three.js Production CLI${ansi.reset}`,
    '',
  ];
  process.stdout.write(lines.join('\n') + '\n');
}

export function printGpuProfileCard(profile: GpuProfile): void {
  const gpuLabel = profile.gpuAvailable
    ? `${ansi.emerald}${ansi.bold}${profile.gpuName ?? 'Hardware GPU'}${ansi.reset}${profile.vram ? ` ${ansi.muted}(${profile.vram})${ansi.reset}` : ''}`
    : `${ansi.amber}Software Fallback (No Physical GPU Detected)${ansi.reset}`;

  const encodersLabel =
    profile.hwEncoders.length > 0
      ? `${ansi.cyan}${profile.hwEncoders.join(', ')}${ansi.reset}`
      : `${ansi.muted}libx264 (CPU software)${ansi.reset}`;

  const vulkanBadge = profile.vulkanAvailable
    ? `${ansi.emerald}● Vulkan Ready${ansi.reset}`
    : `${ansi.dimText}○ Vulkan N/A${ansi.reset}`;

  const rows = [
    boxTop('HARDWARE & GPU PROFILE'),
    boxRow(`${ansi.muted}GPU Device   :${ansi.reset} ${gpuLabel}`),
    boxRow(
      `${ansi.muted}System       :${ansi.reset} ${ansi.white}${profile.cpuCount} CPU Threads${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.white}${profile.totalMemoryGb} GB RAM${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.white}${profile.platform}/${profile.arch}${ansi.reset}`,
    ),
    boxRow(
      `${ansi.muted}HW Encoders  :${ansi.reset} ${encodersLabel}   ${vulkanBadge}`,
    ),
    boxRow(
      `${ansi.muted}Recommended  :${ansi.reset} ${ansi.violet}gl=${profile.recommendedGl}${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.violet}encoder=${profile.recommendedEncoder}${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.violet}workers=${profile.recommendedConcurrency}${ansi.reset}`,
    ),
    boxBottom(),
    '',
  ];
  process.stdout.write(rows.join('\n') + '\n');
}

export interface InteractiveSelection {
  project: VideoProjectDefinition;
  options: RenderOptions;
  cancelled: boolean;
}

const GPU_MODE_CYCLE: GpuRenderMode[] = ['gpu-max', 'auto', 'cpu-safe'];
const GL_WINDOWS_CYCLE: GlRendererOption[] = [
  'angle',
  'auto',
  'vulkan',
  'angle-egl',
  'egl',
  'swangle',
];
const GL_UNIX_CYCLE: GlRendererOption[] = [
  'auto',
  'vulkan',
  'angle-egl',
  'egl',
  'angle',
  'swangle',
];
const ENCODER_CYCLE: EncoderHintOption[] = ['auto', 'nvenc', 'vaapi', 'libx264'];
const CONCURRENCY_CYCLE: Array<'auto' | number> = ['auto', 2, 4, 6, 8, 12];

function nextInCycle<T>(list: readonly T[], current: T, delta = 1): T {
  const idx = list.indexOf(current);
  if (idx === -1) return list[0];
  return list[(idx + delta + list.length) % list.length];
}

export async function runInteractiveSetup(
  projects: VideoProjectDefinition[],
  initialProject: VideoProjectDefinition,
  initialOptions: RenderOptions,
  profile: GpuProfile,
): Promise<InteractiveSelection> {
  let projectIdx = Math.max(
    0,
    projects.findIndex((p) => p.id === initialProject.id),
  );
  const options: RenderOptions = {...initialOptions};

  const glCycle = profile.platform === 'win32' ? GL_WINDOWS_CYCLE : GL_UNIX_CYCLE;
  let activeRow = 0; // 0: Start button, 1: Project, 2: GPU Mode, 3: Quality, 4: WebGL, 5: Encoder, 6: Workers

  const totalRows = 7;

  const renderMenu = (prevLineCount: number): number => {
    const project = projects[projectIdx];
    const plan = resolveRenderPlan(options, profile);
    const durationSec = (project.durationInFrames / project.fps).toFixed(1);

    const row = (idx: number, label: string, valueText: string, hint = '') => {
      const selected = idx === activeRow;
      const pointer = selected ? `${ansi.violetStrong}❯${ansi.reset}` : ' ';
      const bg = selected ? ansi.bgSelected : '';
      const labelFmt = selected
        ? `${ansi.white}${ansi.bold}${label}${ansi.reset}`
        : `${ansi.muted}${label}${ansi.reset}`;
      const hintFmt = hint ? `  ${ansi.dimText}${hint}${ansi.reset}` : '';
      return boxRow(`${bg}${pointer} ${labelFmt} ${valueText}${hintFmt}${ansi.reset}`);
    };

    const startSelected = activeRow === 0;
    const startLine = startSelected
      ? `${ansi.bgSelected}${ansi.emerald}${ansi.bold}❯ ▶  MULAI RENDER GPU SEKARANG (Tekan ENTER)                              ${ansi.reset}`
      : `  ${ansi.emerald}▶  MULAI RENDER GPU SEKARANG${ansi.reset} ${ansi.dimText}(Tekan Enter atau S)${ansi.reset}`;

    const lines = [
      boxTop('INTERACTIVE RENDER SETUP'),
      boxRow(startLine),
      boxDivider(),
      row(
        1,
        'Composition  :',
        `${ansi.white}${project.title}${ansi.reset} ${ansi.dimText}(${project.width}x${project.height} · ${project.fps}fps · ${durationSec}s)${ansi.reset}`,
        projects.length > 1 ? '◀ ▶' : '',
      ),
      row(
        2,
        'GPU Mode     :',
        `${options.gpuMode === 'gpu-max' ? ansi.emerald : options.gpuMode === 'cpu-safe' ? ansi.amber : ansi.cyan}${options.gpuMode.toUpperCase()}${ansi.reset}`,
        '◀ ▶',
      ),
      row(
        3,
        'Quality      :',
        `${ansi.violet}${options.qualityPreset.toUpperCase()}${ansi.reset} ${ansi.dimText}(${plan.config.videoBitrate ?? 'CRF auto'} · JPEG ${plan.jpegQuality}%)${ansi.reset}`,
        '◀ ▶',
      ),
      row(
        4,
        'WebGL Backend:',
        `${ansi.cyan}${options.glRenderer}${ansi.reset} ${ansi.dimText}→ aktif: ${plan.config.gl}${ansi.reset}`,
        '◀ ▶',
      ),
      row(
        5,
        'Video Encoder:',
        `${ansi.cyan}${options.encoderHint}${ansi.reset} ${ansi.dimText}→ aktif: ${plan.config.encoder}${ansi.reset}`,
        '◀ ▶',
      ),
      row(
        6,
        'Concurrency  :',
        `${ansi.white}${String(options.concurrency)}${ansi.reset} ${ansi.dimText}→ ${plan.config.concurrency} worker tabs${ansi.reset}`,
        '◀ ▶',
      ),
      boxDivider(),
      boxRow(
        `${ansi.muted}Output File  :${ansi.reset} ${ansi.white}out/${project.outputFileName}${ansi.reset}   ${ansi.muted}Audio:${ansi.reset} ${ansi.white}${project.defaultAudioSrc}${ansi.reset}`,
      ),
      boxRow(
        `${ansi.dimText}Navigasi: [↑/↓] Pilih baris   [←/→/Space] Ubah nilai   [Enter] Render   [Q] Batal${ansi.reset}`,
      ),
      boxBottom(),
    ];

    if (prevLineCount > 0) {
      process.stdout.write(ansi.up(prevLineCount));
    }
    process.stdout.write(lines.map((l) => `${ansi.clearLine}${l}`).join('\n') + '\n');
    return lines.length;
  };

  process.stdout.write(ansi.hideCursor);
  let lineCount = renderMenu(0);

  return new Promise<InteractiveSelection>((resolve) => {
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    readline.emitKeypressEvents(stdin);
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();

    const cleanup = () => {
      stdin.removeListener('keypress', onKeypress);
      if (stdin.isTTY) stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
      process.stdout.write(ansi.showCursor);
    };

    const cycleRow = (delta: number) => {
      switch (activeRow) {
        case 1:
          projectIdx = (projectIdx + delta + projects.length) % projects.length;
          break;
        case 2:
          options.gpuMode = nextInCycle(GPU_MODE_CYCLE, options.gpuMode, delta);
          break;
        case 3:
          options.qualityPreset = nextInCycle(
            ALLOWED_QUALITY_PRESETS,
            options.qualityPreset,
            delta,
          );
          break;
        case 4:
          options.glRenderer = nextInCycle(glCycle, options.glRenderer, delta);
          break;
        case 5:
          options.encoderHint = nextInCycle(ENCODER_CYCLE, options.encoderHint, delta);
          break;
        case 6:
          options.concurrency = nextInCycle(CONCURRENCY_CYCLE, options.concurrency, delta);
          break;
      }
    };

    const onKeypress = (_str: string, key: readline.Key) => {
      if (!key) return;
      if ((key.ctrl && key.name === 'c') || key.name === 'q' || key.name === 'escape') {
        cleanup();
        process.stdout.write('\n');
        resolve({project: projects[projectIdx], options, cancelled: true});
        return;
      }
      if (key.name === 'return' || key.name === 's') {
        if (activeRow !== 0 && key.name === 'return') {
          // Pressing Enter on any row also starts render immediately for convenience
        }
        cleanup();
        process.stdout.write('\n');
        resolve({project: projects[projectIdx], options, cancelled: false});
        return;
      }
      if (key.name === 'up' || key.name === 'k') {
        activeRow = (activeRow - 1 + totalRows) % totalRows;
        lineCount = renderMenu(lineCount);
        return;
      }
      if (key.name === 'down' || key.name === 'j' || key.name === 'tab') {
        activeRow = (activeRow + 1) % totalRows;
        lineCount = renderMenu(lineCount);
        return;
      }
      if (key.name === 'right' || key.name === 'l' || key.name === 'space') {
        if (activeRow === 0 && key.name === 'space') {
          cleanup();
          process.stdout.write('\n');
          resolve({project: projects[projectIdx], options, cancelled: false});
          return;
        }
        cycleRow(1);
        lineCount = renderMenu(lineCount);
        return;
      }
      if (key.name === 'left' || key.name === 'h') {
        cycleRow(-1);
        lineCount = renderMenu(lineCount);
        return;
      }
      if (key.sequence && /^[1-6]$/.test(key.sequence)) {
        activeRow = Number(key.sequence);
        cycleRow(1);
        lineCount = renderMenu(lineCount);
      }
    };

    stdin.on('keypress', onKeypress);
  });
}

export class CliSpinner {
  private timer: NodeJS.Timeout | null = null;
  private frameIdx = 0;
  private label: string;
  private startedAt = Date.now();

  constructor(label: string) {
    this.label = label;
  }

  start(): void {
    process.stdout.write(ansi.hideCursor);
    this.render();
    this.timer = setInterval(() => {
      this.frameIdx = (this.frameIdx + 1) % SPINNER_FRAMES.length;
      this.render();
    }, 80);
  }

  update(label: string): void {
    this.label = label;
    this.render();
  }

  private render(): void {
    const icon = `${ansi.violetStrong}${SPINNER_FRAMES[this.frameIdx]}${ansi.reset}`;
    const elapsed = ((Date.now() - this.startedAt) / 1000).toFixed(1);
    process.stdout.write(
      `\r${ansi.clearLine}  ${icon} ${ansi.white}${this.label}${ansi.reset} ${ansi.dimText}(${elapsed}s)${ansi.reset}`,
    );
  }

  succeed(finalLabel?: string): void {
    this.stop();
    const elapsed = ((Date.now() - this.startedAt) / 1000).toFixed(1);
    process.stdout.write(
      `\r${ansi.clearLine}  ${ansi.emerald}✔${ansi.reset} ${ansi.white}${finalLabel ?? this.label}${ansi.reset} ${ansi.dimText}(${elapsed}s)${ansi.reset}\n`,
    );
  }

  fail(finalLabel?: string): void {
    this.stop();
    process.stdout.write(
      `\r${ansi.clearLine}  ${ansi.rose}✖${ansi.reset} ${ansi.rose}${finalLabel ?? this.label}${ansi.reset}\n`,
    );
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    process.stdout.write(ansi.showCursor);
  }
}

export class CliProgressBar {
  private drawn = false;
  private startedAt = Date.now();
  private readonly barWidth = 34;

  start(): void {
    process.stdout.write(ansi.hideCursor);
    this.update(0, 0, 1, 0, null);
  }

  update(
    pct: number,
    renderedFrames: number,
    totalFrames: number,
    encodedFrames: number,
    config: ActiveRenderConfig | null,
  ): void {
    const clampedPct = Math.max(0, Math.min(100, pct));
    const filled = Math.round((clampedPct / 100) * this.barWidth);
    const empty = this.barWidth - filled;

    const elapsedSec = Math.max(0.1, (Date.now() - this.startedAt) / 1000);
    const speedFps = renderedFrames / elapsedSec;
    const remainingFrames = Math.max(0, totalFrames - renderedFrames);
    const etaSec = speedFps > 0.1 ? remainingFrames / speedFps : 0;

    const barFilled = `${ansi.violetStrong}${'█'.repeat(filled)}${ansi.reset}`;
    const barEmpty = `${ansi.dimText}${'░'.repeat(empty)}${ansi.reset}`;
    const pctColor = clampedPct === 100 ? ansi.emerald : ansi.cyan;
    const badge = config
      ? `${ansi.dimText}[${config.gl} · ${config.encoder} · ${config.concurrency}w]${ansi.reset}`
      : '';

    const line1 = `  ${ansi.violetStrong}▶${ansi.reset} Rendering  ${barFilled}${barEmpty} ${pctColor}${ansi.bold}${String(clampedPct).padStart(3)}%${ansi.reset}  ${badge}`;
    const line2 = `    ${ansi.muted}Frames:${ansi.reset} ${ansi.white}${renderedFrames}/${totalFrames}${ansi.reset} ${ansi.dimText}(enc ${encodedFrames})${ansi.reset}  ${ansi.dimText}│${ansi.reset}  ${ansi.muted}Speed:${ansi.reset} ${ansi.cyan}${speedFps.toFixed(1)} fps${ansi.reset}  ${ansi.dimText}│${ansi.reset}  ${ansi.muted}Elapsed:${ansi.reset} ${ansi.white}${formatSeconds(elapsedSec)}${ansi.reset}  ${ansi.dimText}│${ansi.reset}  ${ansi.muted}ETA:${ansi.reset} ${ansi.amber}${clampedPct >= 100 ? '00:00' : formatSeconds(etaSec)}${ansi.reset}`;

    if (this.drawn) {
      process.stdout.write(ansi.up(2));
    }
    process.stdout.write(`${ansi.clearLine}${line1}\n${ansi.clearLine}${line2}\n`);
    this.drawn = true;
  }

  finish(): void {
    process.stdout.write(ansi.showCursor);
  }
}

export function printCompletionSummary(params: {
  outputLocation: string;
  sizeMb: string;
  totalSec: string;
  avgFps: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  config: ActiveRenderConfig;
  probeInfo?: {codec?: string; audioCodec?: string | null} | null;
}): void {
  const codecStr = params.probeInfo?.codec
    ? `${params.probeInfo.codec}${params.probeInfo.audioCodec ? ` + ${params.probeInfo.audioCodec}` : ''}`
    : params.config.encoder;

  const rows = [
    '',
    boxTop('RENDER COMPLETE ✔'),
    boxRow(
      `${ansi.emerald}${ansi.bold}Video berhasil dirender dan diverifikasi!${ansi.reset}`,
    ),
    boxDivider(),
    boxRow(`${ansi.muted}Output File  :${ansi.reset} ${ansi.white}${params.outputLocation}${ansi.reset}`),
    boxRow(
      `${ansi.muted}Size / Time  :${ansi.reset} ${ansi.cyan}${params.sizeMb} MB${ansi.reset}  ${ansi.dimText}·${ansi.reset}  ${ansi.emerald}${params.totalSec}s${ansi.reset} ${ansi.dimText}(avg ${params.avgFps} fps)${ansi.reset}`,
    ),
    boxRow(
      `${ansi.muted}Format       :${ansi.reset} ${ansi.white}${params.width}×${params.height} @ ${params.fps}fps${ansi.reset} ${ansi.dimText}(${params.durationInFrames} frames)${ansi.reset}`,
    ),
    boxRow(
      `${ansi.muted}Codec / GPU  :${ansi.reset} ${ansi.violet}${codecStr}${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.cyan}gl=${params.config.gl}${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.white}${params.config.concurrency} workers${ansi.reset}`,
    ),
    boxBottom(),
    '',
  ];
  process.stdout.write(rows.join('\n') + '\n');
}

export function openOutputFolder(dirPath: string): void {
  const target = path.resolve(dirPath);
  if (process.platform === 'win32') {
    execFile('explorer', [target], () => {});
  } else if (process.platform === 'darwin') {
    execFile('open', [target], () => {});
  } else {
    execFile('xdg-open', [target], () => {});
  }
}

export async function promptPostRenderAction(outDir: string): Promise<'again' | 'exit'> {
  process.stdout.write(
    `  ${ansi.violet}[O]${ansi.reset} Buka folder output   ${ansi.cyan}[R]${ansi.reset} Render ulang / ubah preset   ${ansi.emerald}[Enter / Q]${ansi.reset} Keluar\n\n`,
  );

  return new Promise<'again' | 'exit'>((resolve) => {
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    readline.emitKeypressEvents(stdin);
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();

    const cleanup = () => {
      stdin.removeListener('keypress', onKeypress);
      if (stdin.isTTY) stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    };

    const onKeypress = (_str: string, key: readline.Key) => {
      if (!key) return;
      if (key.name === 'o') {
        openOutputFolder(outDir);
        process.stdout.write(`  ${ansi.emerald}✔${ansi.reset} Membuka folder: ${outDir}\n`);
        return;
      }
      if (key.name === 'r') {
        cleanup();
        resolve('again');
        return;
      }
      if (
        key.name === 'return' ||
        key.name === 'q' ||
        key.name === 'escape' ||
        (key.ctrl && key.name === 'c')
      ) {
        cleanup();
        resolve('exit');
      }
    };

    stdin.on('keypress', onKeypress);
  });
}
