/**
 * Step 1 — Scene Parser
 *
 * Converts raw screenplay text into a structured shot list JSON via gpt-4o-mini.
 * Returns a typed ParsedScene or throws a descriptive error after one retry.
 */
import { cleanJSON } from '../puterClient';
import { generateText } from '../providerFallback';

// ─── Output types ─────────────────────────────────────────────────────────────

export interface ParsedShot {
  id: string;
  shotNumber: number;
  shotType: 'WIDE' | 'MID' | 'CU' | 'ECU' | 'OTS' | 'INSERT' | 'TWO-SHOT' | 'POV';
  lens: string;
  aperture: string;
  cameraNote: string;
  dialogue: string | null;
  durationSeconds: number;
  pacingScore: number;
  pacingReason: string;
}

export interface ParsedScene {
  scene: {
    slugline: string;
    mood: string;
    estimatedRuntimeSeconds: number;
  };
  shots: ParsedShot[];
}

// ─── Prompt ───────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a script supervisor and 1st AD breaking a filmed scene into camera coverage. Given raw screenplay text, decompose it into a realistic shot list.

Rules:
- Use ONLY these shot types: WIDE, MID, CU, ECU, OTS, INSERT, TWO-SHOT, POV
- Vary shot types realistically — real coverage alternates; never all-WIDE or all-CU
- Estimate durationSeconds per shot: dialogue-heavy shots run longer (4–10s), inserts/reactions run short (2–4s), establishing wides run 5–8s
- Assign pacingScore 0.0–1.0: 0.0 = lingering/slow visual beat, 1.0 = dense/rapid dialogue. Always include a one-line pacingReason.
- Produce 4–12 shots total, never more
- Slugline should be extracted from the script; if absent, infer from context
- mood should be 2–4 descriptive adjectives (e.g. "tense, cold, isolating")
- Output ONLY valid JSON matching the exact schema below — no markdown fences, no preamble, no commentary:

{"scene":{"slugline":"","mood":"","estimatedRuntimeSeconds":0},"shots":[{"id":"shot-01","shotNumber":1,"shotType":"WIDE","lens":"35mm","aperture":"T2.8","cameraNote":"","dialogue":null,"durationSeconds":7,"pacingScore":0.2,"pacingReason":""}]}`;

// ─── Parser ───────────────────────────────────────────────────────────────────

export async function parseSceneToShots(scriptText: string): Promise<ParsedScene> {
  const fullPrompt = `${SYSTEM_PROMPT}\n\nSCRIPT:\n${scriptText}`;

  // First attempt
  let raw: string;
  try {
    const { text } = await generateText(fullPrompt);
    raw = text;
  } catch (e) {
    throw new Error(`Scene parser API call failed: ${(e as Error).message}`);
  }

  // Try to parse
  try {
    return validateParsedScene(JSON.parse(cleanJSON(raw)));
  } catch (_firstErr) {
    if (import.meta.env.DEV) {
      console.warn('[sceneParser] First parse failed, raw output:', raw);
    }
  }

  // One retry with a stricter reminder
  let rawRetry: string;
  try {
    const { text } = await generateText(
      `${SYSTEM_PROMPT}\n\nSCRIPT:\n${scriptText}\n\nReturn ONLY the raw JSON object, nothing else. No markdown fences.`
    );
    rawRetry = text;
  } catch (e) {
    throw new Error(`Scene parser retry API call failed: ${(e as Error).message}`);
  }

  try {
    return validateParsedScene(JSON.parse(cleanJSON(rawRetry)));
  } catch (e) {
    if (import.meta.env.DEV) {
      console.error('[sceneParser] Retry parse failed, raw output:', rawRetry);
    }
    throw new Error(`Failed to parse shot list JSON after retry: ${(e as Error).message}`);
  }
}

// ─── Validation ───────────────────────────────────────────────────────────────

function validateParsedScene(data: unknown): ParsedScene {
  if (!data || typeof data !== 'object') throw new Error('Response is not an object');
  const d = data as Record<string, unknown>;

  if (!d.scene || typeof d.scene !== 'object') throw new Error('Missing scene field');
  if (!Array.isArray(d.shots) || d.shots.length === 0) throw new Error('Missing or empty shots array');

  const scene = d.scene as Record<string, unknown>;
  if (typeof scene.slugline !== 'string') throw new Error('scene.slugline missing');
  if (typeof scene.mood !== 'string') throw new Error('scene.mood missing');
  if (typeof scene.estimatedRuntimeSeconds !== 'number') {
    (scene as Record<string, unknown>).estimatedRuntimeSeconds = 0;
  }

  // Sanitise shot array
  const shots: ParsedShot[] = (d.shots as unknown[]).map((s, i) => {
    const shot = s as Record<string, unknown>;
    const VALID_TYPES = ['WIDE', 'MID', 'CU', 'ECU', 'OTS', 'INSERT', 'TWO-SHOT', 'POV'] as const;
    const rawType = String(shot.shotType ?? shot.shot_type ?? 'WIDE').toUpperCase();
    const shotType = (VALID_TYPES.includes(rawType as typeof VALID_TYPES[number])
      ? rawType
      : 'WIDE') as ParsedShot['shotType'];

    return {
      id: String(shot.id ?? `shot-${String(i + 1).padStart(2, '0')}`),
      shotNumber: typeof shot.shotNumber === 'number' ? shot.shotNumber : i + 1,
      shotType,
      lens: String(shot.lens ?? '35mm'),
      aperture: String(shot.aperture ?? 'T2.8'),
      cameraNote: String(shot.cameraNote ?? shot.camera_note ?? ''),
      dialogue: shot.dialogue ? String(shot.dialogue) : null,
      durationSeconds: typeof shot.durationSeconds === 'number' ? shot.durationSeconds : 5,
      pacingScore: typeof shot.pacingScore === 'number'
        ? Math.max(0, Math.min(1, shot.pacingScore))
        : 0.5,
      pacingReason: String(shot.pacingReason ?? shot.pacing_reason ?? ''),
    };
  });

  return {
    scene: {
      slugline: String(scene.slugline),
      mood: String(scene.mood),
      estimatedRuntimeSeconds: Number(scene.estimatedRuntimeSeconds) || shots.reduce((s, sh) => s + sh.durationSeconds, 0),
    },
    shots,
  };
}
