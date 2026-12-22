import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {DEFAULT_PROJECT_ID, VIDEO_PROJECTS, getVideoProjectById} from '../src/projects';
import {MOTION_MAKER_REEL_AUDIO_SPEC, synthesizeWavFromSpec} from './generate-audio';
import {
  buildVaapiFfmpegArgs,
  detectSystemGpuProfile,
  normalizeRenderOptions,
  resolveRenderPlan,
} from './gpu-profile';
import {
  CliProgressBar,
  CliSpinner,
  ansi,
  printCompletionSummary,
  printGpuProfileCard,
  printStudioBanner,
  promptPostRenderAction,
  runInteractiveSetup,
} from './cli-ui';

async function main() {
  const rootDir = process.cwd();
  const isTty = Boolean(process.stdout.isTTY);
  const isInteractive =
    isTty &&
    Boolean(process.stdin.isTTY) &&
    (process.env.MOTION_MAKER_INTERACTIVE === '1' || process.argv.includes('--interactive'));

  process.on('SIGINT', () => {
    if (isTty) {
      process.stdout.write(`${ansi.showCursor}\n`);
    }
    process.exit(130);
  });

  const initialCompositionId = process.env.MOTION_MAKER_COMPOSITION_ID || DEFAULT_PROJECT_ID;
  let project = getVideoProjectById(initialCompositionId);

  const gpuProfile = await detectSystemGpuProfile();
  let renderOptions = normalizeRenderOptions({
    gpuMode: process.env.MOTION_MAKER_GPU_MODE,
    glRenderer: process.env.MOTION_MAKER_GL,
    hardwareAcceleration: process.env.MOTION_MAKER_HW_ACCEL,
    encoderHint: process.env.MOTION_MAKER_ENCODER,
    concurrency: process.env.MOTION_MAKER_CONCURRENCY,
    qualityPreset: process.env.MOTION_MAKER_QUALITY,
  });

  let cachedBundleLocation: string | null = null;

  while (true) {
    if (isTty) {
      if (isInteractive) {
        process.stdout.write(ansi.clearScreen);
      }
      printStudioBanner();
      printGpuProfileCard(gpuProfile);
    }

    if (isInteractive) {
      const selection = await runInteractiveSetup(
        VIDEO_PROJECTS,
        project,
        renderOptions,
        gpuProfile,
      );
      if (selection.cancelled) {
        process.stdout.write(`  ${ansi.muted}Render dibatalkan oleh user.${ansi.reset}\n\n`);
        return;
      }
      project = selection.project;
      renderOptions = selection.options;
    }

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

    const plan = resolveRenderPlan(renderOptions, gpuProfile);

    if (!isTty) {
      console.log(
        `GPU Profile: ${gpuProfile.gpuAvailable ? gpuProfile.gpuName : 'Software (no GPU detected)'} | CPUs: ${gpuProfile.cpuCount} | RAM: ${gpuProfile.totalMemoryGb} GB | Vulkan: ${gpuProfile.vulkanAvailable ? 'yes' : 'no'} | HW Encoders: ${gpuProfile.hwEncoders.length > 0 ? gpuProfile.hwEncoders.join(', ') : 'none'}`,
      );
      console.log(`Render plan: ${JSON.stringify(plan.config)}`);
    } else {
      process.stdout.write(
        `  ${ansi.violetStrong}●${ansi.reset} ${ansi.white}Active Plan:${ansi.reset} ${ansi.cyan}gl=${plan.config.gl}${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.violet}encoder=${plan.config.encoder}${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.white}hwAccel=${plan.config.hardwareAcceleration}${ansi.reset} ${ansi.dimText}·${ansi.reset} ${ansi.white}workers=${plan.config.concurrency}${ansi.reset}\n\n`,
      );
    }

    // Ensure default reel soundtrack exists if selected
    if (audioSrc === 'audio/motion_maker_reel.wav') {
      const defaultAudioPath = path.resolve(rootDir, 'public', audioSrc);
      if (!fs.existsSync(defaultAudioPath)) {
        if (isTty) {
          const audioSpinner = new CliSpinner('Menyiapkan audio studio (DSP WAV synthesis)...');
          audioSpinner.start();
          synthesizeWavFromSpec(defaultAudioPath, MOTION_MAKER_REEL_AUDIO_SPEC);
          audioSpinner.succeed('Audio studio siap (motion_maker_reel.wav)');
        } else {
          console.log('Synthesizing default studio audio...');
          synthesizeWavFromSpec(defaultAudioPath, MOTION_MAKER_REEL_AUDIO_SPEC);
        }
      }
    }

    if (!cachedBundleLocation) {
      const entryPoint = path.resolve(rootDir, 'src/remotion-entry.ts');
      if (isTty) {
        const bundleSpinner = new CliSpinner('Bundling Remotion & Three.js composition...');
        bundleSpinner.start();
        try {
          cachedBundleLocation = await bundle({
            entryPoint,
            publicDir: path.resolve(rootDir, 'public'),
          });
          bundleSpinner.succeed('Remotion bundle siap');
        } catch (err) {
          bundleSpinner.fail('Gagal mem-bundle project Remotion');
          throw err;
        }
      } else {
        console.log('Bundling Remotion composition...');
        cachedBundleLocation = await bundle({
          entryPoint,
          publicDir: path.resolve(rootDir, 'public'),
        });
      }
    }

    const inputProps = {
      audioSrc,
      audioVolume,
      enableAudio,
      fadeInFrames,
      fadeOutFrames,
    };

    const chromiumOptions = {
      gl: plan.config.gl,
      enableMultiProcessOnLinux: plan.enableMultiProcessOnLinux,
      flags: plan.chromiumFlags,
    };

    let composition;
    if (isTty) {
      const selectSpinner = new CliSpinner(
        `Membuka Chromium WebGL (${plan.config.gl}) & memilih "${project.id}"...`,
      );
      selectSpinner.start();
      try {
        composition = await selectComposition({
          serveUrl: cachedBundleLocation,
          id: project.id,
          inputProps,
          chromiumOptions,
        });
        selectSpinner.succeed(
          `Composition siap: ${composition.width}×${composition.height} @ ${composition.fps}fps (${composition.durationInFrames} frames)`,
        );
      } catch (err) {
        selectSpinner.fail('Gagal menginisialisasi Chromium / WebGL');
        throw err;
      }
      process.stdout.write('\n');
    } else {
      console.log(`Selecting composition "${project.id}" (gl=${plan.config.gl})...`);
      composition = await selectComposition({
        serveUrl: cachedBundleLocation,
        id: project.id,
        inputProps,
        chromiumOptions,
      });
      console.log(
        `Rendering ${composition.width}x${composition.height} @ ${composition.fps}fps (${composition.durationInFrames} frames) | gl=${plan.config.gl} | hwAccel=${plan.config.hardwareAcceleration} | encoder=${plan.config.encoder} | concurrency=${plan.config.concurrency} -> ${outputLocation}`,
      );
    }

    const startedMs = Date.now();
    let lastLoggedPct = -2;
    const progressBar = isTty ? new CliProgressBar() : null;
    progressBar?.start();

    try {
      await renderMedia({
        composition,
        serveUrl: cachedBundleLocation,
        inputProps,
        codec: 'h264',
        outputLocation,
        imageFormat: 'jpeg',
        jpegQuality: plan.jpegQuality,
        pixelFormat: 'yuv420p',
        concurrency: plan.config.concurrency,
        hardwareAcceleration: plan.config.hardwareAcceleration,
        videoBitrate: plan.config.videoBitrate ?? undefined,
        x264Preset: plan.x264Preset ?? undefined,
        timeoutInMilliseconds: 240000,
        chromiumOptions,
        ffmpegOverride:
          plan.useVaapiOverride && plan.vaapiDevice
            ? ({args}) =>
                buildVaapiFfmpegArgs(args, plan.vaapiDevice as string, plan.config.videoBitrate)
            : undefined,
        onProgress: ({progress, renderedFrames, encodedFrames}) => {
          const pct = Math.floor(progress * 100);
          if (progressBar) {
            progressBar.update(
              pct,
              renderedFrames,
              composition.durationInFrames,
              encodedFrames,
              plan.config,
            );
          } else if (pct >= lastLoggedPct + 2 || pct === 100) {
            lastLoggedPct = pct;
            const elapsedSec = Math.max(0.1, (Date.now() - startedMs) / 1000);
            const renderFps = (renderedFrames / elapsedSec).toFixed(1);
            console.log(
              `Render progress: ${pct}% (rendered ${renderedFrames}/${composition.durationInFrames}, encoded ${encodedFrames}/${composition.durationInFrames}, speed ${renderFps} fps, elapsed ${elapsedSec.toFixed(1)}s)`,
            );
          }
        },
      });
    } finally {
      progressBar?.finish();
    }

    const totalSecNum = Math.max(0.1, (Date.now() - startedMs) / 1000);
    const totalSec = totalSecNum.toFixed(1);
    const avgFps = (composition.durationInFrames / totalSecNum).toFixed(1);
    const stats = fs.statSync(outputLocation);
    const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);

    if (!isTty) {
      console.log(
        `Rendered MP4 saved: ${outputLocation} (${sizeMb} MB in ${totalSec}s)`,
      );
    }

    let probeInfo: {codec?: string; audioCodec?: string | null} | null = null;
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
      if (!isTty) {
        console.log('ffprobe verification:\n', ffprobeOut);
      } else {
        const parsed = JSON.parse(ffprobeOut) as {
          streams?: Array<{codec_type?: string; codec_name?: string}>;
        };
        const vStream = parsed.streams?.find((s) => s.codec_type === 'video');
        const aStream = parsed.streams?.find((s) => s.codec_type === 'audio');
        probeInfo = {
          codec: vStream?.codec_name,
          audioCodec: aStream?.codec_name ?? null,
        };
      }
    } catch {
      if (!isTty) {
        console.warn('ffprobe verification skipped (ffprobe unavailable)');
      }
    }

    if (isTty) {
      printCompletionSummary({
        outputLocation,
        sizeMb,
        totalSec,
        avgFps,
        width: composition.width,
        height: composition.height,
        fps: composition.fps,
        durationInFrames: composition.durationInFrames,
        config: plan.config,
        probeInfo,
      });
    }

    if (!isInteractive) {
      break;
    }

    const nextAction = await promptPostRenderAction(path.dirname(outputLocation));
    if (nextAction === 'exit') {
      break;
    }
  }
}

main().catch((err) => {
  if (process.stdout.isTTY) {
    process.stdout.write(`${ansi.showCursor}\n`);
  }
  console.error('Remotion render failed:', err);
  process.exit(1);
});
