/**
 * Step 3 — Pacing Analyzer
 *
 * No API call needed — derived entirely from the pacingScore values already
 * returned by the Scene Parser.
 *
 * If the LLM returns scores clustered tightly (e.g. all between 0.35–0.55),
 * we min-max rescale them so the heatmap has visible contrast instead of all
 * bars looking the same height.
 *
 * Threshold: if the range (max - min) < 0.3 we rescale. This is intentionally
 * conservative — only kick in when the data is genuinely flat.
 */
import type { ParsedShot } from './sceneParser';

const RESCALE_THRESHOLD = 0.3;

export interface ShotPacing {
  shotId: string;
  score: number;      // 0–1, normalized
  reason: string;
}

export function analyzePacing(shots: ParsedShot[]): ShotPacing[] {
  if (shots.length === 0) return [];

  const scores = shots.map(s => s.pacingScore);
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const range = max - min;

  const needsRescale = range < RESCALE_THRESHOLD && range > 0;

  return shots.map(s => ({
    shotId: s.id,
    score: needsRescale
      ? (s.pacingScore - min) / range          // min-max to [0, 1]
      : Math.max(0, Math.min(1, s.pacingScore)), // just clamp
    reason: s.pacingReason,
  }));
}
