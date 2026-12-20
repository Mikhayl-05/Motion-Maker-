import React, {useState} from 'react';
import {ChevronDown, ChevronUp, Cpu, Download, Film, RefreshCw, Square, Zap} from 'lucide-react';
import type {
  EncoderHintOption,
  GlRendererOption,
  GpuRenderMode,
  HardwareAccelOption,
  QualityPresetOption,
  RenderOptions,
  SystemCapabilities,
  VideoProjectDefinition,
  VideoStatusResponse,
} from '../types';
import {formatBytes} from '../utils/format';

interface RenderExportPanelProps {
  project: VideoProjectDefinition;
  status: VideoStatusResponse | null;
  capabilities: SystemCapabilities | null;
  renderOptions: RenderOptions;
  onRenderOptionsChange: (next: RenderOptions) => void;
  onTriggerRender: () => void;
  onCancelRender: () => void;
  onPreviewMp4: () => void;
}

const MODE_LABELS: Record<GpuRenderMode, {label: string; desc: string}> = {
  auto: {label: 'Auto', desc: 'Pilih GPU terbaik otomatis, fallback ke CPU jika tidak ada GPU'},
  'gpu-max': {label: 'GPU Max', desc: 'Paksa backend GPU + hardware encoder + concurrency maksimal'},
  'cpu-safe': {label: 'CPU Safe', desc: 'Mode software SwANGLE + libx264 (paling stabil tanpa GPU)'},
};

export const RenderExportPanel: React.FC<RenderExportPanelProps> = ({
  project,
  status,
  capabilities,
  renderOptions,
  onRenderOptionsChange,
  onTriggerRender,
  onCancelRender,
  onPreviewMp4,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const mp4Ready = Boolean(status?.exists && status.sizeBytes > 10000);
  const probe = status?.probe;
  const rendering = Boolean(status?.render.inProgress);
  const gpu = capabilities?.gpu;
  const activeCfg = status?.render.activeConfig;

  const updateOption = <K extends keyof RenderOptions>(key: K, value: RenderOptions[K]) => {
    onRenderOptionsChange({
      ...renderOptions,
      [key]: value,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2
            className="text-sm font-semibold text-white"
            style={{fontFamily: "'Outfit', sans-serif"}}
          >
            Render & MP4 Export
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            {mp4Ready
              ? 'Verified H.264 master ready'
              : rendering
                ? 'Rendering in progress'
                : 'Ready to render'}
          </p>
        </div>

        <span className="text-[11px] font-mono text-[#71717A]">{project.id}</span>
      </div>

      {/* Output Spec Summary */}
      <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs bg-[#161616] border border-[#242424] rounded-md p-3.5">
        <div>
          <dt className="text-[#71717A]">Output File</dt>
          <dd className="font-mono text-white mt-0.5 truncate">{project.outputFileName}</dd>
        </div>
        <div>
          <dt className="text-[#71717A]">File Size</dt>
          <dd className="font-mono tabular-nums text-white mt-0.5">
            {status ? formatBytes(status.sizeBytes) : 'Checking...'}
          </dd>
        </div>
        <div>
          <dt className="text-[#71717A]">Resolution & Rate</dt>
          <dd className="font-mono tabular-nums text-white mt-0.5">
            {probe
              ? `${probe.width}×${probe.height} @ ${probe.fps} fps`
              : `${project.width}×${project.height} @ ${project.fps} fps`}
          </dd>
        </div>
        <div>
          <dt className="text-[#71717A]">Codec & Audio</dt>
          <dd className="font-mono text-white mt-0.5">
            {probe
              ? `${probe.codec.toUpperCase()} / ${(probe.audioCodec ?? 'none').toUpperCase()}`
              : 'H264 / AAC'}
          </dd>
        </div>
      </dl>

      {/* Hardware & GPU Acceleration Panel */}
      <section className="flex flex-col gap-3 bg-[#161616] border border-[#242424] rounded-md p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {gpu?.gpuAvailable ? (
              <Zap className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
            ) : (
              <Cpu className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {gpu
                  ? gpu.gpuAvailable
                    ? gpu.gpuName ?? 'Hardware GPU Detected'
                    : 'CPU Software Fallback'
                  : 'Detecting hardware...'}
              </div>
              {gpu && (
                <div className="text-[10px] font-mono text-[#71717A] mt-0.5">
                  {gpu.cpuCount} threads · {gpu.totalMemoryGb} GB RAM
                  {gpu.vram ? ` · ${gpu.vram} VRAM` : ''}
                  {gpu.vulkanAvailable ? ' · Vulkan' : ''}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="text-[10px] font-medium text-[#A1A1AA] hover:text-white underline underline-offset-2 shrink-0 cursor-pointer"
          >
            {showGuide ? 'Tutup Guide' : 'Setup GPU'}
          </button>
        </div>

        {gpu && !gpu.gpuAvailable && (
          <p className="text-[11px] leading-relaxed text-[#A1A1AA] bg-[#111111] border border-[#242424] rounded px-2.5 py-2">
            Server ini berjalan tanpa GPU fisik, jadi mode <strong className="text-white">Auto</strong> memakai{' '}
            <code className="font-mono text-[#C4B5FD]">swangle</code>. Untuk render GPU maksimal, jalankan proyek ini di PC/server dengan GPU (NVIDIA, AMD/Intel, atau Apple Silicon).
          </p>
        )}

        {/* Acceleration Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#101010] border border-[#242424] rounded-md">
          {(['auto', 'gpu-max', 'cpu-safe'] as GpuRenderMode[]).map((mode) => {
            const active = renderOptions.gpuMode === mode;
            return (
              <button
                key={mode}
                type="button"
                disabled={rendering}
                onClick={() => updateOption('gpuMode', mode)}
                className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-[#8B5CF6] text-white'
                    : 'text-[#A1A1AA] hover:text-white hover:bg-[#1A1A1A]'
                }`}
              >
                {MODE_LABELS[mode].label}
              </button>
            );
          })}
        </div>

        <p className="text-[10px] text-[#71717A] -mt-1">
          {MODE_LABELS[renderOptions.gpuMode].desc}
        </p>

        {/* Recommended summary line */}
        {gpu && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-mono text-[#A1A1AA]">
            <span>GL: {renderOptions.glRenderer === 'auto' ? gpu.recommendedGl : renderOptions.glRenderer}</span>
            <span aria-hidden="true">·</span>
            <span>Enc: {renderOptions.encoderHint === 'auto' ? gpu.recommendedEncoder : renderOptions.encoderHint}</span>
            <span aria-hidden="true">·</span>
            <span>
              Workers:{' '}
              {renderOptions.concurrency === 'auto'
                ? gpu.recommendedConcurrency
                : renderOptions.concurrency}
            </span>
          </div>
        )}

        {/* Advanced GPU Controls */}
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex items-center justify-between text-[11px] font-medium text-[#A1A1AA] hover:text-white pt-1 border-t border-[#242424] cursor-pointer"
        >
          <span>Advanced GPU & Encoder Settings</span>
          {showAdvanced ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>

        {showAdvanced && (
          <div className="grid grid-cols-2 gap-3 pt-1 text-[11px]">
            <label className="flex flex-col gap-1">
              <span className="text-[#71717A]">WebGL Backend</span>
              <select
                value={renderOptions.glRenderer}
                disabled={rendering}
                onChange={(e) => updateOption('glRenderer', e.target.value as GlRendererOption)}
                className="bg-[#111111] border border-[#262626] rounded px-2 py-1.5 text-white font-mono text-[11px] focus:outline-none focus:border-[#8B5CF6]"
              >
                <option value="auto">auto (recommended)</option>
                <option value="vulkan">vulkan (NVIDIA/AMD/Intel)</option>
                <option value="angle-egl">angle-egl (Headless Linux)</option>
                <option value="egl">egl (Linux GPU)</option>
                <option value="angle">angle (Windows/macOS)</option>
                <option value="swangle">swangle (CPU fallback)</option>
                <option value="swiftshader">swiftshader (CPU legacy)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#71717A]">HW Encoder Mode</span>
              <select
                value={renderOptions.hardwareAcceleration}
                disabled={rendering}
                onChange={(e) =>
                  updateOption('hardwareAcceleration', e.target.value as HardwareAccelOption)
                }
                className="bg-[#111111] border border-[#262626] rounded px-2 py-1.5 text-white font-mono text-[11px] focus:outline-none focus:border-[#8B5CF6]"
              >
                <option value="auto">auto</option>
                <option value="if-possible">if-possible</option>
                <option value="required">required (strict GPU)</option>
                <option value="disable">disable (CPU libx264)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#71717A]">Video Encoder</span>
              <select
                value={renderOptions.encoderHint}
                disabled={rendering}
                onChange={(e) => updateOption('encoderHint', e.target.value as EncoderHintOption)}
                className="bg-[#111111] border border-[#262626] rounded px-2 py-1.5 text-white font-mono text-[11px] focus:outline-none focus:border-[#8B5CF6]"
              >
                <option value="auto">auto</option>
                <option value="nvenc">NVENC (NVIDIA)</option>
                <option value="vaapi">VAAPI (Linux AMD/Intel)</option>
                <option value="libx264">libx264 (CPU)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#71717A]">Bitrate / Quality</span>
              <select
                value={renderOptions.qualityPreset}
                disabled={rendering}
                onChange={(e) =>
                  updateOption('qualityPreset', e.target.value as QualityPresetOption)
                }
                className="bg-[#111111] border border-[#262626] rounded px-2 py-1.5 text-white font-mono text-[11px] focus:outline-none focus:border-[#8B5CF6]"
              >
                <option value="default">Default (auto)</option>
                <option value="draft">Draft (6 Mbps)</option>
                <option value="high">High (16 Mbps)</option>
                <option value="ultra">Ultra (30 Mbps)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 col-span-2">
              <div className="flex justify-between">
                <span className="text-[#71717A]">Concurrency (Tab Chromium)</span>
                <span className="font-mono text-white">
                  {renderOptions.concurrency === 'auto'
                    ? `auto (${gpu?.recommendedConcurrency ?? 2})`
                    : renderOptions.concurrency}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={16}
                  step={1}
                  disabled={rendering}
                  value={renderOptions.concurrency === 'auto' ? 0 : renderOptions.concurrency}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateOption('concurrency', v === 0 ? 'auto' : v);
                  }}
                  className="flex-1 accent-[#8B5CF6] cursor-pointer"
                />
                <span className="text-[10px] text-[#71717A] w-10 text-right font-mono">
                  {renderOptions.concurrency === 'auto' ? 'Auto' : 'Manual'}
                </span>
              </div>
            </label>
          </div>
        )}

        {/* Quick Setup Guide */}
        {showGuide && (
          <div className="border-t border-[#242424] pt-2.5 flex flex-col gap-2 text-[11px] text-[#A1A1AA] leading-relaxed">
            <div className="font-semibold text-white">Ringkasan Setup GPU Lokal</div>
            <ol className="list-decimal list-inside space-y-1">
              <li>
                Clone repo & install: <code className="font-mono text-[#C4B5FD]">npm install</code>
              </li>
              <li>
                Pastikan driver GPU + <code className="font-mono text-[#C4B5FD]">ffmpeg</code> terpasang (
                <code className="font-mono text-[#C4B5FD]">nvidia-smi</code> untuk NVIDIA).
              </li>
              <li>
                Jalankan server: <code className="font-mono text-[#C4B5FD]">npm run dev</code> lalu buka{' '}
                <code className="font-mono text-[#C4B5FD]">localhost:3000</code>.
              </li>
              <li>
                Pilih mode <strong className="text-white">GPU Max</strong> atau render via CLI:
              </li>
            </ol>
            <pre className="bg-[#0A0A0A] border border-[#202020] rounded p-2 text-[10px] font-mono text-[#E4E4E7] overflow-x-auto">
{`MOTION_MAKER_GPU_MODE=gpu-max \\
MOTION_MAKER_GL=vulkan \\
MOTION_MAKER_HW_ACCEL=required \\
npm run render:video`}
            </pre>
            <div className="text-[10px] text-[#71717A]">
              Panduan lengkap NVIDIA, AMD/Intel VAAPI, macOS Apple Silicon, dan Docker tersedia di{' '}
              <code className="font-mono text-[#A1A1AA]">GPU_RENDER_GUIDE.md</code>.
            </div>
          </div>
        )}
      </section>

      {capabilities && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#71717A]">
          <span>Node {capabilities.nodeVersion}</span>
          <span aria-hidden="true">·</span>
          <span>FFmpeg {capabilities.ffmpegAvailable ? 'available' : 'missing'}</span>
          <span aria-hidden="true">·</span>
          <span>FFprobe {capabilities.ffprobeAvailable ? 'available' : 'missing'}</span>
        </div>
      )}

      {rendering && status?.render && (
        <div className="flex flex-col gap-2 bg-[#161616] border border-[#242424] rounded-md p-3">
          <div className="flex justify-between text-xs font-mono tabular-nums text-[#E4E4E7]">
            <span>{status.render.message}</span>
            <span>{status.render.progress}%</span>
          </div>
          <div className="h-1.5 bg-[#242424] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#8B5CF6] transition-all duration-300"
              style={{width: `${status.render.progress}%`}}
            />
          </div>
          {status.render.totalFrames > 0 && (
            <div className="text-[11px] font-mono tabular-nums text-[#71717A]">
              Frames: {status.render.renderedFrames}/{status.render.totalFrames} · Encoded:{' '}
              {status.render.encodedFrames}/{status.render.totalFrames}
              {status.render.renderFps > 0 ? ` · ${status.render.renderFps.toFixed(1)} fps` : ''}
              {status.render.elapsedSec > 0 ? ` · ${status.render.elapsedSec.toFixed(1)}s` : ''}
            </div>
          )}
          {activeCfg && (
            <div className="text-[10px] font-mono text-[#A1A1AA]">
              Active: {activeCfg.gl} · {activeCfg.encoder} · {activeCfg.concurrency} workers
              {activeCfg.videoBitrate ? ` · ${activeCfg.videoBitrate}` : ''}
            </div>
          )}
        </div>
      )}

      {status?.render.error && (
        <p className="text-xs text-red-400 bg-red-950/30 border border-red-900/50 rounded-md p-2.5">
          {status.render.error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {!rendering ? (
          <button
            type="button"
            onClick={onTriggerRender}
            disabled={capabilities ? !capabilities.renderSupported : false}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{mp4Ready ? 'Re-render MP4' : 'Render MP4'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancelRender}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#303030] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Cancel Render</span>
          </button>
        )}

        {mp4Ready && (
          <>
            <button
              type="button"
              onClick={onPreviewMp4}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#262626] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Preview MP4</span>
            </button>

            <a
              href={`/api/video/download?output=${encodeURIComponent(project.outputFileName)}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#262626] text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          </>
        )}
      </div>

      {status?.render.logs && status.render.logs.length > 0 && (
        <div className="border-t border-[#242424] pt-3">
          <div className="text-[11px] font-medium text-[#71717A] mb-1.5">Render Output</div>
          <pre className="max-h-36 overflow-y-auto bg-[#0A0A0A] border border-[#202020] rounded p-2.5 text-[10px] font-mono text-[#A1A1AA] whitespace-pre-wrap">
            {status.render.logs.slice(-10).join('\n')}
          </pre>
        </div>
      )}
    </div>
  );
};
