import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';

const SceneFade: React.FC<{
  children: React.ReactNode;
  fadeIn?: number;
  fadeOut?: number;
}> = ({children, fadeIn = 12, fadeOut = 12}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();

  const enter =
    fadeIn > 0
      ? interpolate(frame, [0, fadeIn], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
      : 1;
  const exit =
    fadeOut > 0
      ? interpolate(frame, [durationInFrames - fadeOut, durationInFrames], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;

  return <AbsoluteFill style={{opacity: Math.min(enter, exit)}}>{children}</AbsoluteFill>;
};

const KineticText: React.FC<{
  text: string;
  delay?: number;
  fontSize?: number;
  fontWeight?: number;
  color?: string;
  letterSpacing?: string;
}> = ({
  text,
  delay = 0,
  fontSize = 84,
  fontWeight = 700,
  color = '#ffffff',
  letterSpacing = '-0.03em',
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const progress = spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: {damping: 22, mass: 0.9, stiffness: 115},
  });
  const y = interpolate(progress, [0, 1], [56, 0]);
  const opacity = interpolate(frame - delay, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div style={{overflow: 'hidden', padding: '4px 0'}}>
      <div
        style={{
          fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
          fontSize,
          fontWeight,
          color,
          letterSpacing,
          lineHeight: 1.04,
          transform: `translate3d(0, ${y}px, 0)`,
          opacity,
          textShadow: '0 14px 40px rgba(0, 0, 0, 0.8)',
        }}
      >
        {text}
      </div>
    </div>
  );
};

export const OpeningApertureScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();

  const lineDraw = interpolate(frame, [4, 48], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const ruleWidth = interpolate(frame, [18, 52], [0, 320], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <SceneFade fadeIn={10} fadeOut={14}>
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}
        >
          <rect
            x="96"
            y="84"
            width={width - 192}
            height={height - 168}
            fill="none"
            stroke="#8b5cf6"
            strokeOpacity="0.32"
            strokeWidth="1.5"
            strokeDasharray="6000"
            strokeDashoffset={6000 * lineDraw}
          />
          <circle
            cx={width / 2}
            cy={height / 2}
            r="340"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.16"
            strokeWidth="1"
            strokeDasharray="8 16"
            transform={`rotate(${frame * 0.25} ${width / 2} ${height / 2})`}
          />
        </svg>

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 20,
              letterSpacing: '0.28em',
              color: '#a1a1aa',
              marginBottom: 24,
              opacity: interpolate(frame, [6, 20], [0, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              }),
            }}
          >
            CODE-DRIVEN MOTION ENGINE
          </div>
          <KineticText text="DIRECTED BY PROMPT." delay={12} fontSize={108} fontWeight={700} />
          <KineticText
            text="BUILT FROM ZERO."
            delay={22}
            fontSize={108}
            fontWeight={800}
            color="#c4b5fd"
          />
          <div
            style={{
              marginTop: 32,
              width: ruleWidth,
              height: 2,
              background: 'linear-gradient(90deg, transparent, #8b5cf6, transparent)',
            }}
          />
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

export const SpatialArchitectureScene: React.FC = () => {
  const frame = useCurrentFrame();

  const labelOpacity = interpolate(frame, [10, 26], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <SceneFade fadeIn={12} fadeOut={14}>
      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'flex-start', padding: '0 120px 110px'}}>
        <div style={{opacity: labelOpacity}}>
          <div
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 18,
              letterSpacing: '0.2em',
              color: '#8b5cf6',
              marginBottom: 14,
            }}
          >
            02 · SPATIAL ARCHITECTURE
          </div>
          <KineticText text="REAL-TIME 3D STAGE" delay={8} fontSize={64} fontWeight={700} />
          <KineticText
            text="DETERMINISTIC CAMERA & LIGHTING"
            delay={16}
            fontSize={34}
            fontWeight={500}
            color="#a1a1aa"
            letterSpacing="0.04em"
          />
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

const KINETIC_BEATS = [
  {word: 'CONCEPT.', sub: 'ART DIRECTION & STORYBOARD', start: 0, end: 40},
  {word: 'MOTION.', sub: '2D · 3D · CANVAS · SHADERS', start: 40, end: 80},
  {word: 'MASTER.', sub: 'FRAME-ACCURATE H.264 MP4', start: 80, end: 120},
];

export const KineticSystemsScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const active =
    KINETIC_BEATS.find((b) => frame >= b.start && frame < b.end) ??
    KINETIC_BEATS[KINETIC_BEATS.length - 1];
  const localFrame = frame - active.start;
  const dur = active.end - active.start;

  const s = spring({frame: localFrame, fps, config: {damping: 18, stiffness: 140}});
  const opacity = Math.min(
    interpolate(localFrame, [0, 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
    interpolate(localFrame, [dur - 8, dur], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  return (
    <SceneFade fadeIn={10} fadeOut={12}>
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            opacity,
            transform: `translate3d(0, ${interpolate(s, [0, 1], [48, 0])}px, 0) scale(${interpolate(s, [0, 1], [0.94, 1])})`,
          }}
        >
          <div
            style={{
              fontFamily: "'Outfit', sans-serif",
              fontSize: 144,
              fontWeight: 800,
              letterSpacing: '-0.04em',
              color: '#ffffff',
              lineHeight: 0.95,
              textShadow: '0 20px 60px rgba(0, 0, 0, 0.9)',
            }}
          >
            {active.word}
          </div>
          <div
            style={{
              marginTop: 22,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 22,
              letterSpacing: '0.26em',
              color: '#c4b5fd',
            }}
          >
            {active.sub}
          </div>
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};

export const StudioSignatureScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const enter = spring({frame, fps, config: {damping: 22, stiffness: 85}});
  const ruleW = interpolate(enter, [0, 1], [0, 180]);

  return (
    <SceneFade fadeIn={14} fadeOut={0}>
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            transform: `scale(${interpolate(enter, [0, 1], [0.92, 1])})`,
          }}
        >
          <div
            style={{
              fontFamily: "'Outfit', sans-serif",
              fontSize: 118,
              fontWeight: 700,
              letterSpacing: '-0.03em',
              color: '#ffffff',
              textShadow: '0 16px 50px rgba(0, 0, 0, 0.85)',
            }}
          >
            Motion Maker
          </div>

          <div
            style={{
              marginTop: 24,
              display: 'flex',
              alignItems: 'center',
              gap: 24,
            }}
          >
            <div
              style={{
                width: ruleW,
                height: 1.5,
                background: 'linear-gradient(90deg, transparent, #8b5cf6)',
              }}
            />
            <span
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 20,
                letterSpacing: '0.32em',
                color: '#a1a1aa',
                whiteSpace: 'nowrap',
              }}
            >
              AI VIDEO PRODUCTION STUDIO
            </span>
            <div
              style={{
                width: ruleW,
                height: 1.5,
                background: 'linear-gradient(270deg, transparent, #8b5cf6)',
              }}
            />
          </div>
        </div>
      </AbsoluteFill>
    </SceneFade>
  );
};
