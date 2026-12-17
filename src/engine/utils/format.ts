export function formatTimecode(frame: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps));
  const safeFrame = Math.max(0, Math.floor(frame));
  const sec = Math.floor(safeFrame / safeFps);
  const remFrames = safeFrame % safeFps;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(remSec).padStart(2, '0')}:${String(remFrames).padStart(2, '0')}`;
}

export function formatDurationSeconds(frames: number, fps: number): string {
  if (fps <= 0) return '0.0s';
  const seconds = frames / fps;
  return `${seconds.toFixed(seconds % 1 === 0 ? 0 : 1)}s`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
