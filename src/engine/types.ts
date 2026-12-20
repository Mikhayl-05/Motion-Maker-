import type React from 'react';

export interface VideoCompositionProps {
  audioSrc: string;
  audioVolume: number;
  enableAudio: boolean;
  fadeInFrames: number;
  fadeOutFrames: number;
  [key: string]: unknown;
}

export interface SceneDefinition {
  id: string;
  title: string;
  description: string;
  fromFrame: number;
  durationInFrames: number;
  accentColor?: string;
}

export interface VideoProjectMeta {
  id: string;
  title: string;
  description: string;
  aspectRatio: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  outputFileName: string;
  defaultAudioSrc: string;
  defaultAudioVolume: number;
  defaultFadeInFrames: number;
  defaultFadeOutFrames: number;
  scenes: SceneDefinition[];
}

export interface VideoProjectDefinition extends VideoProjectMeta {
  component: React.ComponentType<VideoCompositionProps>;
}

export interface ProbeInfo {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  codec: string;
  audioCodec: string | null;
  container: string;
  nbFrames: number;
}

export type GpuRenderMode = 'auto' | 'gpu-max' | 'cpu-safe';

export type GlRendererOption =
  | 'auto'
  | 'vulkan'
  | 'angle-egl'
  | 'egl'
  | 'angle'
  | 'swangle'
  | 'swiftshader';

export type HardwareAccelOption = 'auto' | 'if-possible' | 'required' | 'disable';

export type QualityPresetOption = 'default' | 'draft' | 'high' | 'ultra';

export type EncoderHintOption = 'auto' | 'nvenc' | 'vaapi' | 'libx264';

export interface RenderOptions {
  gpuMode: GpuRenderMode;
  glRenderer: GlRendererOption;
  hardwareAcceleration: HardwareAccelOption;
  encoderHint: EncoderHintOption;
  concurrency: 'auto' | number;
  qualityPreset: QualityPresetOption;
}

export interface ActiveRenderConfig {
  gpuMode: GpuRenderMode;
  gl: Exclude<GlRendererOption, 'auto'>;
  hardwareAcceleration: Exclude<HardwareAccelOption, 'auto'>;
  encoder: string;
  concurrency: number;
  qualityPreset: QualityPresetOption;
  videoBitrate: string | null;
  jpegQuality: number;
}

export interface GpuProfile {
  vendor: 'nvidia' | 'amd' | 'intel' | 'apple' | 'software' | 'unknown';
  gpuAvailable: boolean;
  gpuName: string | null;
  driverVersion: string | null;
  vram: string | null;
  driDevices: string[];
  vulkanAvailable: boolean;
  hwEncoders: string[];
  cpuCount: number;
  totalMemoryGb: number;
  platform: string;
  arch: string;
  recommendedGl: Exclude<GlRendererOption, 'auto'>;
  recommendedHardwareAcceleration: Exclude<HardwareAccelOption, 'auto'>;
  recommendedEncoder: string;
  recommendedConcurrency: number;
}

export interface RenderStatus {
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

export interface VideoStatusResponse {
  exists: boolean;
  outputFileName: string;
  outputPath: string;
  sizeBytes: number;
  updatedAt: string | null;
  probe: ProbeInfo | null;
  render: RenderStatus;
}

export interface AudioTrackItem {
  name: string;
  relativePath: string;
  sizeBytes: number;
  updatedAt: string;
}

export interface AssetItem {
  name: string;
  relativePath: string;
  kind: 'image' | 'video' | 'font' | '3d' | 'other';
  sizeBytes: number;
  updatedAt: string;
}

export interface SystemCapabilities {
  nodeVersion: string;
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  remotionBrowserReady: boolean;
  renderSupported: boolean;
  gpu: GpuProfile;
}
