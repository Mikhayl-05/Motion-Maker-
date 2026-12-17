import type {VideoProjectMeta} from '../../engine/types';

export const MOTION_MAKER_REEL_META: VideoProjectMeta = {
  id: 'MotionMakerReel',
  title: 'Motion Maker Studio Reel',
  description:
    '16:9 dark cinematic reference production combining procedural Three.js geometry, HTML5 Canvas particle fields, vector kinetic typography, and synthesized DSP audio.',
  aspectRatio: '16:9',
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 450,
  outputFileName: 'MotionMaker_Reel_16x9.mp4',
  defaultAudioSrc: 'audio/motion_maker_reel.wav',
  defaultAudioVolume: 0.9,
  defaultFadeInFrames: 12,
  defaultFadeOutFrames: 30,
  scenes: [
    {
      id: 'opening-aperture',
      title: 'Opening Aperture',
      description: 'Atmospheric obsidian light sweep and precision aperture framing.',
      fromFrame: 0,
      durationInFrames: 105,
    },
    {
      id: 'spatial-architecture',
      title: 'Spatial Architecture',
      description: 'Procedural 3D obsidian monolith, gimbal rings, and camera choreography.',
      fromFrame: 105,
      durationInFrames: 120,
    },
    {
      id: 'kinetic-systems',
      title: 'Kinetic Systems',
      description: 'Three-beat kinetic typography synced with geometric vector mechanics.',
      fromFrame: 225,
      durationInFrames: 120,
    },
    {
      id: 'studio-signature',
      title: 'Studio Signature',
      description: 'Motion Maker final wordmark lockup and acoustic tail resolution.',
      fromFrame: 345,
      durationInFrames: 105,
    },
  ],
};
