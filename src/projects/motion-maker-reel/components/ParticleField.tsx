import React, {useEffect, useMemo, useRef} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {createSeededRandom, seededRange} from '../../../utils/random';

interface ParticleSpec {
  x0: number;
  y0: number;
  z: number;
  radius: number;
  vx: number;
  vy: number;
  phase: number;
  twinkleSpeed: number;
  color: string;
}

const COLORS = ['#ffffff', '#e4e4e7', '#c4b5fd', '#8b5cf6'];

export const ParticleField: React.FC<{
  count?: number;
  seed?: number;
  opacity?: number;
  speedMultiplier?: number;
}> = ({count = 80, seed = 2048, opacity = 0.78, speedMultiplier = 1}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const particles = useMemo<ParticleSpec[]>(() => {
    const rand = createSeededRandom(seed);
    return Array.from({length: count}, (_, i) => {
      const z = seededRange(rand, 0.25, 1.0);
      return {
        x0: rand() * width,
        y0: rand() * height,
        z,
        radius: seededRange(rand, 1.0, 2.8) * z,
        vx: seededRange(rand, -0.45, 0.45) * z,
        vy: seededRange(rand, -0.55, -0.15) * z,
        phase: rand() * Math.PI * 2,
        twinkleSpeed: seededRange(rand, 0.04, 0.1),
        color: COLORS[i % COLORS.length],
      };
    });
  }, [count, seed, width, height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    if (opacity <= 0.001) return;

    const t = frame * speedMultiplier;
    const coords: Array<{x: number; y: number; z: number; alpha: number}> = [];

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      let x = (p.x0 + p.vx * t + Math.sin(t * 0.025 + p.phase) * 20 * p.z) % width;
      let y = (p.y0 + p.vy * t + Math.cos(t * 0.02 + p.phase) * 12 * p.z) % height;
      if (x < 0) x += width;
      if (y < 0) y += height;

      const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(frame * p.twinkleSpeed + p.phase));
      const alpha = opacity * twinkle * (0.3 + 0.7 * p.z);
      coords.push({x, y, z: p.z, alpha});

      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineWidth = 0.8;
    for (let i = 0; i < coords.length; i++) {
      const a = coords[i];
      if (a.z < 0.65) continue;
      for (let j = i + 1; j < coords.length; j++) {
        const b = coords[j];
        if (b.z < 0.65) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < 180 * 180) {
          const factor = 1 - Math.sqrt(distSq) / 180;
          ctx.globalAlpha = Math.min(a.alpha, b.alpha) * factor * 0.18;
          ctx.strokeStyle = '#a78bfa';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    ctx.globalAlpha = 1;
  }, [frame, particles, width, height, opacity, speedMultiplier]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
};
