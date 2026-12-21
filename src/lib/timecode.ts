import type { Shot } from '../types/studio';

export function secondsToTimecode(totalSeconds: number, fps = 24): string {
  const safe = Math.max(0, totalSeconds);
  const totalFrames = Math.round(safe * fps);
  const frames = totalFrames % fps;
  const totalWholeSeconds = Math.floor(totalFrames / fps);
  const seconds = totalWholeSeconds % 60;
  const totalMinutes = Math.floor(totalWholeSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}:${pad(frames)}`;
}

export interface ShotTimingEntry {
  shotId: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export function buildShotTimingMap(shots: Shot[]): {
  entries: ShotTimingEntry[];
  byShotId: Map<string, ShotTimingEntry>;
  totalSec: number;
} {
  let cursor = 0;
  const entries: ShotTimingEntry[] = [];
  const byShotId = new Map<string, ShotTimingEntry>();

  for (const shot of shots) {
    const startSec = cursor;
    const durationSec = Math.max(0.5, shot.duration);
    const endSec = startSec + durationSec;
    const entry = { shotId: shot.id, startSec, endSec, durationSec };
    entries.push(entry);
    byShotId.set(shot.id, entry);
    cursor = endSec;
  }

  return { entries, byShotId, totalSec: cursor };
}

export function findShotAtTime(entries: ShotTimingEntry[], timeSec: number): ShotTimingEntry | null {
  if (entries.length === 0) return null;
  const clamped = Math.max(0, timeSec);
  for (const entry of entries) {
    if (clamped < entry.endSec) return entry;
  }
  return entries[entries.length - 1] ?? null;
}
