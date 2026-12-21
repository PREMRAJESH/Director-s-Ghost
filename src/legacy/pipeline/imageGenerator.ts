/**
 * Step 2 — Image Generator
 *
 * Generates one storyboard image per shot using puter.ai.txt2img (gpt-image-1).
 * All shots are launched in parallel via Promise.allSettled so a single failure
 * never blanks the whole storyboard.
 *
 * Returns an array of { shotId, imageUrl, failed } — failed shots carry
 * imageUrl: null so the UI can show a per-card "Regenerate" button.
 *
 * Images come back as HTMLImageElement; we extract .src (a data: URL or blob URL)
 * which is a regular string the rest of the app already uses via shot.imageUrl.
 */
import { generateImage } from '../providerFallback';
import type { ParsedScene, ParsedShot } from './sceneParser';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ImageResult {
  shotId: string;
  imageUrl: string | null;
  failed: boolean;
}

// ─── Style anchor ─────────────────────────────────────────────────────────────

function buildStyleAnchor(scene: ParsedScene['scene']): string {
  // Built once per scene, appended to every shot prompt.
  // This is the single most important thing for keeping 8 independent
  // generations feeling like they belong to the same film.
  return (
    `cinematic film still from a ${scene.mood} scene, ${scene.slugline}, ` +
    `shot on 35mm film, anamorphic lens characteristics, consistent color grade, ` +
    `naturalistic lighting matching "${scene.mood}", photographic realism, ` +
    `no text, no watermark, no illustration or cartoon style`
  );
}

function buildShotPrompt(shot: ParsedShot, styleAnchor: string): string {
  // Keep cameraNote trimmed to ~120 chars so total prompt stays well under limits.
  const note = shot.cameraNote.substring(0, 120);
  const dialoguePart = shot.dialogue
    ? `, during the line: "${shot.dialogue.substring(0, 60)}"`
    : '';
  return (
    `${styleAnchor}. ${shot.shotType} shot: ` +
    `${note}${dialoguePart}, ${shot.lens} lens.`
  );
}

// ─── Single-shot call with provider fallback ──────────────────────────────────

async function generateOneImage(prompt: string, shotId: string): Promise<string> {
  try {
    const { imageUrl } = await generateImage(prompt);
    return imageUrl;
  } catch (e) {
    if (import.meta.env.DEV) {
      console.warn(`[imageGenerator] shot ${shotId} failed:`, e);
    }
    throw e;
  }
}

// ─── Generator ────────────────────────────────────────────────────────────────

export async function generateStoryboardImages(
  sceneData: ParsedScene,
  onProgress?: (completed: number, total: number) => void
): Promise<ImageResult[]> {
  const styleAnchor = buildStyleAnchor(sceneData.scene);
  const total = sceneData.shots.length;
  let completed = 0;

  const results = await Promise.allSettled(
    sceneData.shots.map(async (shot) => {
      const prompt = buildShotPrompt(shot, styleAnchor);

      if (import.meta.env.DEV) {
        console.log(`[imageGenerator] shot ${shot.id} prompt:`, prompt);
      }

      const imageUrl = await generateOneImage(prompt, shot.id);
      completed++;
      onProgress?.(completed, total);
      return { shotId: shot.id, imageUrl, failed: false };
    })
  );

  return results.map((r, i) => {
    if (r.status === 'fulfilled') return r.value;
    const shotId = sceneData.shots[i].id;
    if (import.meta.env.DEV) {
      console.warn(`[imageGenerator] shot ${shotId} failed after retry:`, r.reason);
    }
    completed++;
    onProgress?.(completed, total);
    return { shotId, imageUrl: null, failed: true };
  });
}

/**
 * Regenerate a single shot's image. Used by the per-card retry button.
 */
export async function regenerateShotImage(
  shot: ParsedShot,
  sceneContext: ParsedScene['scene']
): Promise<ImageResult> {
  const styleAnchor = buildStyleAnchor(sceneContext);
  const prompt = buildShotPrompt(shot, styleAnchor);

  try {
    const imageUrl = await generateOneImage(prompt, shot.id);
    return { shotId: shot.id, imageUrl, failed: false };
  } catch (e) {
    if (import.meta.env.DEV) {
      console.error(`[imageGenerator] regenerate failed for ${shot.id}:`, e);
    }
    return { shotId: shot.id, imageUrl: null, failed: true };
  }
}
