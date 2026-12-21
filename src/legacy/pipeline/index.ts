/**
 * Pipeline orchestrator
 *
 * Runs the 4-step pipeline in order:
 *   [1] Scene Parser  → ParsedScene
 *   [2] Image Gen     → ImageResult[] (parallel, allSettled)
 *   [3] Pacing        → ShotPacing[]  (synchronous, derived from [1])
 *   [4] Mood Board    → MoodBoard     (runs after [2])
 *
 * Callers supply an `onProgress` callback that receives:
 *   { step, stepLabel, pct }
 * where `pct` is overall 0–100.
 *
 * If [1] fails, the whole pipeline throws (no point continuing without shots).
 * If [2] partially fails, the Scene is built with null-image shots (failed flag).
 * If [4] fails, the Scene is built with a fallback mood board.
 */
import { parseSceneToShots } from './sceneParser';
import { generateStoryboardImages } from './imageGenerator';
import { analyzePacing } from './pacingAnalyzer';
import { extractMoodBoard } from './moodExtractor';
import type { ParsedScene } from './sceneParser';
import type { ImageResult } from './imageGenerator';
import type { Scene, Shot } from '../../data/mockScene';

// ─── Progress shape ───────────────────────────────────────────────────────────

export type PipelineStep = 'parse' | 'images' | 'pacing' | 'mood' | 'done';

export interface PipelineProgress {
  step: PipelineStep;
  stepLabel: string;
  pct: number; // 0–100
}

export type ProgressCallback = (p: PipelineProgress) => void;

// ─── Fallback placeholder image (dark frame, used on generation failure) ──────

const PLACEHOLDER_IMAGE = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='450' viewBox='0 0 800 450'%3E%3Crect width='800' height='450' fill='%230A0A0C'/%3E%3Crect x='24' y='0' width='752' height='450' fill='%23111116'/%3E%3Ctext x='400' y='225' text-anchor='middle' fill='%235C5A66' font-size='13' font-family='monospace'%3EIMAGE UNAVAILABLE%3C/text%3E%3C/svg%3E`;

// ─── Scene builder — maps pipeline types → app's Scene type ──────────────────

function buildScene(
  parsed: ParsedScene,
  imageResults: ImageResult[],
  moodBoard: Awaited<ReturnType<typeof extractMoodBoard>>
): Scene {
  const imageMap = new Map<string, string>();
  for (const r of imageResults) {
    imageMap.set(r.shotId, r.imageUrl ?? PLACEHOLDER_IMAGE);
  }

  const pacingData = analyzePacing(parsed.shots);
  const pacingMap = new Map(pacingData.map(p => [p.shotId, p.score]));

  const shots: Shot[] = parsed.shots.map((s) => {
    // Map MID → MS (the UI uses MS, the LLM may return MID)
    const typeMap: Record<string, string> = { 'MID': 'MS' };
    const shotType = (typeMap[s.shotType] ?? s.shotType) as Shot['type'];

    return {
      id: s.id,
      number: s.shotNumber,
      type: shotType,
      lens: `${s.lens} ${s.aperture}`.trim(),
      movement: 'STATIC' as Shot['movement'], // parser doesn't emit movement; default safe value
      duration: s.durationSeconds,
      imageUrl: imageMap.get(s.id) ?? PLACEHOLDER_IMAGE,
      cameraNote: s.cameraNote,
      dialogue: s.dialogue ?? '',
      aiGenerated: { cameraNote: true, dialogue: s.dialogue != null, type: true },
      pacingScore: pacingMap.get(s.id) ?? s.pacingScore,
      colorPalette: moodBoard.palette.slice(0, 5).map(p => p.hex),
      moodTags: s.pacingReason ? [s.pacingReason] : [],
    };
  });

  // Derive title from slugline
  const title = parsed.scene.slugline || 'UNTITLED SCENE';
  const totalDuration = shots.reduce((s, sh) => s + sh.duration, 0);

  // Split slugline into location/timeOfDay if it has a dash
  const slugParts = title.split(/\s*[—–-]\s*/);
  const location = slugParts[0] ?? title;
  const timeOfDay = slugParts[1] ?? 'Unspecified';

  return {
    title,
    totalDuration,
    location,
    timeOfDay,
    logline: `${parsed.scene.mood} — ${title}`,
    shots,
    moodBoard,
  };
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export async function runPipeline(
  scriptText: string,
  onProgress?: ProgressCallback
): Promise<Scene> {
  const report = (step: PipelineStep, label: string, pct: number) =>
    onProgress?.({ step, stepLabel: label, pct });

  // ── Step 1: Parse ────────────────────────────────────────────────────────
  report('parse', 'Blocking the scene…', 5);
  let parsed: ParsedScene;
  try {
    parsed = await parseSceneToShots(scriptText);
  } catch (e) {
    throw new Error(`Scene analysis failed: ${(e as Error).message}`);
  }
  report('parse', 'Shot list ready', 20);

  // ── Step 2: Image generation ─────────────────────────────────────────────
  report('images', 'Lighting each shot…', 22);
  let imageResults: ImageResult[];
  try {
    imageResults = await generateStoryboardImages(parsed, (completed, total) => {
      const base = 22;
      const span = 58; // images span pct 22 → 80
      const pct = base + Math.round((completed / total) * span);
      report('images', `Framing shot ${completed} of ${total}…`, pct);
    });
  } catch (e) {
    // Shouldn't happen (allSettled), but handle it
    if (import.meta.env.DEV) console.error('[pipeline] image gen threw:', e);
    imageResults = parsed.shots.map(s => ({ shotId: s.id, imageUrl: null, failed: true }));
    report('images', 'Some frames unavailable', 80);
  }
  report('images', 'Storyboard assembled', 80);

  // ── Step 3: Pacing (synchronous) ─────────────────────────────────────────
  report('pacing', 'Reading the rhythm…', 82);
  // analyzePacing is called inside buildScene; nothing async here.

  // ── Step 4: Mood board ───────────────────────────────────────────────────
  report('mood', 'Reading the room…', 84);
  let moodBoard: Awaited<ReturnType<typeof extractMoodBoard>>;
  try {
    moodBoard = await extractMoodBoard(parsed, imageResults);
  } catch (e) {
    if (import.meta.env.DEV) console.warn('[pipeline] mood board failed:', e);
    // Graceful fallback — minimal mood board, never crash
    moodBoard = {
      palette: [
        { hex: '#E8A33D', label: 'Director\'s Gold' },
        { hex: '#1A1410', label: 'Deep Shadow' },
        { hex: '#8B6040', label: 'Warm Timber' },
        { hex: '#4A4860', label: 'Dusk Violet' },
        { hex: '#C4A882', label: 'Faded Blueprint' },
        { hex: '#2C1F14', label: 'Charred Black' },
      ],
      references: imageResults
        .filter(r => !r.failed && r.imageUrl)
        .slice(0, 7)
        .map((r, i) => ({
          id: `ref-${String(i + 1).padStart(3, '0')}`,
          url: r.imageUrl!,
          caption: `Shot ${i + 1} frame`,
        })),
      tone: `${parsed.scene.mood} — ${parsed.scene.slugline}`,
      lightingRef: 'Naturalistic, motivated sources. Embrace the shadows.',
    };
  }
  report('mood', 'Mood board ready', 96);

  // ── Assemble Scene ───────────────────────────────────────────────────────
  const scene = buildScene(parsed, imageResults, moodBoard);
  report('done', 'Ready', 100);

  if (import.meta.env.DEV) {
    console.log('[pipeline] Complete. Scene:', scene);
  }

  return scene;
}
