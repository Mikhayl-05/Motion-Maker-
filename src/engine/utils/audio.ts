import {interpolate, staticFile} from 'remotion';

/**
 * Resolves either a local /public relative path (via Remotion staticFile)
 * or an explicit URL / data URI / root-relative asset path.
 */
export function resolveRemotionAudioSrc(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return staticFile(trimmed);
}

/**
 * Deterministic frame-accurate volume envelope shared identically between
 * live Remotion Player preview and server-side H.264 MP4 rendering.
 */
export function computeAudioEnvelope(
  frame: number,
  durationInFrames: number,
  baseVolume: number,
  fadeInFrames: number,
  fadeOutFrames: number,
): number {
  const safeBase = Math.max(0, Math.min(1, baseVolume));
  const safeFadeIn = Math.max(0, fadeInFrames);
  const safeFadeOut = Math.max(0, fadeOutFrames);

  const fadeIn =
    safeFadeIn > 0
      ? interpolate(frame, [0, safeFadeIn], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;

  const fadeOut =
    safeFadeOut > 0
      ? interpolate(
          frame,
          [Math.max(0, durationInFrames - safeFadeOut), Math.max(1, durationInFrames)],
          [1, 0],
          {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          },
        )
      : 1;

  return safeBase * Math.min(fadeIn, fadeOut);
}
