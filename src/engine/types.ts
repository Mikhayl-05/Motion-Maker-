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
}
