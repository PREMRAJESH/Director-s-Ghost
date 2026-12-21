/**
 * Step 4 — Mood Board Extractor
 *
 * Two sub-steps:
 *   A) Client-side dominant-color extraction from shot images using ColorThief.
 *      We run it on 2–3 representative shots (establishing wide + first CU found)
 *      to keep it fast, not all 8.
 *
 *   B) A short LLM call to generate 5 evocative 2–4 word lighting/texture tags.
 *      Temperature 0.7 — this step benefits from creative phrasing.
 *
 * Returns a complete MoodBoard object matching the Scene interface.
 */
import { cleanJSON } from '../puterClient';
import { generateText } from '../providerFallback';
import type { ParsedScene } from './sceneParser';
import type { ImageResult } from './imageGenerator';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MoodBoard {
  palette: { hex: string; label: string }[];
  references: { id: string; url: string; caption: string }[];
  tone: string;
  lightingRef: string;
}

// ─── Color extraction ─────────────────────────────────────────────────────────

/**
 * Extract dominant colors from an img element via canvas.
 * Returns an array of hex strings (up to `count`).
 * Falls back to an empty array on any error (cross-origin, security, etc.).
 */
function extractColorsFromImage(imgUrl: string, count = 6): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        // Downsample for speed — we only need dominant colors
        const SIZE = 80;
        canvas.width = SIZE;
        canvas.height = Math.round(SIZE * (img.naturalHeight / img.naturalWidth));
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve([]); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

        // Simple color quantisation: bucket RGB into 64-color space (4-bit per channel)
        const buckets = new Map<number, number>();
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue; // skip transparent
          const r = data[i] >> 4;
          const g = data[i + 1] >> 4;
          const b = data[i + 2] >> 4;
          const key = (r << 8) | (g << 4) | b;
          buckets.set(key, (buckets.get(key) ?? 0) + 1);
        }

        // Sort by frequency, take top `count`, expand back to 8-bit hex
        const sorted = Array.from(buckets.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, count);

        const hexColors = sorted.map(([key]) => {
          const r = ((key >> 8) & 0xf) * 17;
          const g = ((key >> 4) & 0xf) * 17;
          const b = (key & 0xf) * 17;
          return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
        });

        resolve(hexColors);
      } catch {
        resolve([]);
      }
    };

    img.onerror = () => resolve([]);
    img.src = imgUrl;
  });
}

// ─── Mood tags LLM call ───────────────────────────────────────────────────────

async function generateMoodTags(scene: ParsedScene['scene']): Promise<string[]> {
  const prompt =
    `Given this scene mood: "${scene.mood}" and setting: "${scene.slugline}", ` +
    `generate 5 short (2-4 word) evocative lighting/texture tags a cinematographer ` +
    `would use, e.g. "Sodium-lamp key light", "Rain-streaked glass". ` +
    `Output ONLY a JSON array of strings, nothing else. No markdown fences.`;

  try {
    const { text: raw } = await generateText(prompt);
    const tags = JSON.parse(cleanJSON(raw));
    if (Array.isArray(tags) && tags.every(t => typeof t === 'string')) {
      return tags.slice(0, 5);
    }
    return [];
  } catch (e) {
    if (import.meta.env.DEV) {
      console.warn('[moodExtractor] mood tags failed:', e);
    }
    // Non-fatal — return empty; caller will use fallback labels
    return [];
  }
}

// ─── Palette label heuristics ─────────────────────────────────────────────────

/** Very lightweight luminance-based label — no LLM needed. */
function labelForHex(hex: string, index: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  if (lum < 30) return 'Deep Shadow';
  if (lum < 80) return index === 0 ? 'Key Dark' : 'Mid Shadow';
  if (lum > 200) return 'Highlight';

  // Hue-based label
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 20) return 'Neutral Tone';
  if (r === max && r > b * 1.3) return g > 100 ? 'Warm Amber' : 'Saturated Red';
  if (g === max) return 'Muted Green';
  if (b === max) return b > r * 1.4 ? 'Cool Blue' : 'Desaturated Violet';
  return `Tone ${index + 1}`;
}

// ─── Orchestrator ─────────────────────────────────────────────────────────────

export async function extractMoodBoard(
  sceneData: ParsedScene,
  imageResults: ImageResult[]
): Promise<MoodBoard> {
  // Pick representative shots: first available, first CU/ECU, last available
  const available = imageResults.filter(r => !r.failed && r.imageUrl);

  const representativeUrls: string[] = [];
  const first = available[0];
  if (first) representativeUrls.push(first.imageUrl!);

  const cuShot = available.find(r => {
    const shot = sceneData.shots.find(s => s.id === r.shotId);
    return shot && (shot.shotType === 'CU' || shot.shotType === 'ECU');
  });
  if (cuShot && cuShot !== first) representativeUrls.push(cuShot.imageUrl!);

  const last = available[available.length - 1];
  if (last && last !== first && last !== cuShot) representativeUrls.push(last.imageUrl!);

  // Extract palette from representative images in parallel
  const colorArrays = await Promise.all(
    representativeUrls.slice(0, 3).map(url => extractColorsFromImage(url, 6))
  );

  // Merge color arrays and deduplicate, keeping most frequent first
  const merged: string[] = [];
  for (const arr of colorArrays) {
    for (const hex of arr) {
      if (!merged.includes(hex)) merged.push(hex);
      if (merged.length >= 6) break;
    }
    if (merged.length >= 6) break;
  }

  // Fallback palette if extraction failed (cross-origin data: URLs, etc.)
  const FALLBACK_PALETTE = ['#1A1410', '#E8A33D', '#4A4860', '#8B6040', '#C4A882', '#2C1F14'];
  const finalHexes = merged.length >= 3 ? merged.slice(0, 6) : FALLBACK_PALETTE;

  const palette = finalHexes.map((hex, i) => ({
    hex,
    label: labelForHex(hex, i),
  }));

  // Generate mood tags (non-fatal if fails)
  const tags = await generateMoodTags(sceneData.scene);

  // Build reference frames from the generated images
  const references = available.slice(0, 7).map((r, i) => {
    const shot = sceneData.shots.find(s => s.id === r.shotId);
    const tagLabel = tags[i] ?? `${shot?.shotType ?? 'FRAME'} · Shot ${i + 1}`;
    return {
      id: `ref-${String(i + 1).padStart(3, '0')}`,
      url: r.imageUrl!,
      caption: tagLabel,
    };
  });

  // Derive tone and lightingRef from scene mood
  const tone = `${sceneData.scene.mood} — ${sceneData.scene.slugline}. Influenced by the visual language of naturalistic noir cinematography.`;
  const lightingRef = `Key: motivated naturalistic source matching "${sceneData.scene.mood}". Fill: minimal. Embrace the shadows.`;

  return { palette, references, tone, lightingRef };
}
