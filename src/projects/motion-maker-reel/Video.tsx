import React, {useCallback, useMemo} from 'react';
import {AbsoluteFill, Audio, Sequence, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import type {VideoCompositionProps} from '../../engine/types';
import {computeAudioEnvelope, resolveRemotionAudioSrc} from '../../engine/utils/audio';
import {StudioStage3D} from './components/StudioStage3D';
import {ParticleField} from './components/ParticleField';
import {
  KineticSystemsScene,
  OpeningApertureScene,
  SpatialArchitectureScene,
  StudioSignatureScene,
} from './components/Scenes';
import {MOTION_MAKER_REEL_META} from './meta';

export const MotionMakerReelVideo: React.FC<VideoCompositionProps> = ({
  audioSrc = MOTION_MAKER_REEL_META.defaultAudioSrc,
  audioVolume = MOTION_MAKER_REEL_META.defaultAudioVolume,
  enableAudio = true,
  fadeInFrames = MOTION_MAKER_REEL_META.defaultFadeInFrames,
  fadeOutFrames = MOTION_MAKER_REEL_META.defaultFadeOutFrames,
}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();

  const sculptureOpacity = interpolate(
    frame,
    [0, 18, 105, 225, 250, 345, 370, 450],
    [0.25, 0.72, 0.95, 0.95, 0.48, 0.48, 0.72, 0.65],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  const glowX = 50 + Math.sin(frame * 0.025) * 12;
  const glowY = 48 + Math.cos(frame * 0.02) * 8;

  const resolvedAudioSrc = useMemo(
    () => (audioSrc ? resolveRemotionAudioSrc(audioSrc) : ''),
    [audioSrc],
  );

  const volumeEnvelope = useCallback(
    (f: number) =>
      computeAudioEnvelope(f, durationInFrames, audioVolume, fadeInFrames, fadeOutFrames),
    [durationInFrames, audioVolume, fadeInFrames, fadeOutFrames],
  );

  return (
    <AbsoluteFill style={{backgroundColor: '#080808', overflow: 'hidden'}}>
      {/* Atmospheric Obsidian Lighting Backdrop */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle 900px at ${glowX}% ${glowY}%, rgba(139, 92, 246, 0.22) 0%, rgba(30, 27, 46, 0.24) 38%, rgba(8, 8, 8, 1) 78%)`,
        }}
      />

      {/* Deterministic 3D Sculpture Stage */}
      <StudioStage3D opacity={sculptureOpacity} />

      {/* Deterministic HTML5 Canvas Particle Field */}
      <ParticleField
        count={84}
        seed={2048}
        opacity={frame >= 225 && frame < 345 ? 0.48 : 0.8}
        speedMultiplier={frame >= 225 && frame < 345 ? 1.5 : 1}
      />

      {/* Contrast Vignette */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse 85% 85% at 50% 50%, rgba(8,8,8,0) 50%, rgba(8,8,8,0.78) 100%)',
        }}
      />

      {/* Sequenced Storyboard Scenes */}
      <Sequence from={0} durationInFrames={105} name="Opening Aperture">
        <OpeningApertureScene />
      </Sequence>

      <Sequence from={105} durationInFrames={120} name="Spatial Architecture">
        <SpatialArchitectureScene />
      </Sequence>

      <Sequence from={225} durationInFrames={120} name="Kinetic Systems">
        <KineticSystemsScene />
      </Sequence>

      <Sequence from={345} durationInFrames={105} name="Studio Signature">
        <StudioSignatureScene />
      </Sequence>

      {enableAudio && resolvedAudioSrc && (
        <Audio src={resolvedAudioSrc} volume={volumeEnvelope} />
      )}
    </AbsoluteFill>
  );
};
