import puter, { extractChatText } from './puterClient';

export class AllProvidersFailedError extends Error {
  kind: 'text' | 'image';
  constructor(kind: 'text' | 'image') {
    super(`All configured providers failed for ${kind} generation`);
    this.kind = kind;
    this.name = 'AllProvidersFailedError';
  }
}

export interface FallbackRequestOptions {
  localOnly?: boolean;
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_RETRIES = 2;

function createTimedAbortSignal(
  timeoutMs: number,
  outerSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Provider request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  const onOuterAbort = () => {
    controller.abort(outerSignal?.reason ?? new Error('Request aborted by caller'));
  };
  if (outerSignal) {
    if (outerSignal.aborted) onOuterAbort();
    else outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    },
  };
}

async function fetchWithRetryBackoff(
  url: string,
  init: RequestInit,
  opts: FallbackRequestOptions
): Promise<Response> {
  const retries = Math.max(0, Math.min(3, opts.maxRetries ?? DEFAULT_MAX_RETRIES));
  const timeoutMs = Math.max(500, Math.min(30_000, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS));
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (opts.signal?.aborted) {
      throw new Error('Request aborted by caller');
    }
    const { signal, cleanup } = createTimedAbortSignal(timeoutMs, opts.signal);
    try {
      const res = await fetch(url, { ...init, signal });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        return res;
      }
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    } finally {
      cleanup();
    }

    if (attempt < retries) {
      const delayMs = Math.min(4_000, 350 * 2 ** attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Provider request failed');
}

/**
 * Direct browser calls to third-party AI providers are disabled.
 * Any real inference must run through a hardened server-side /api/* proxy.
 */
async function tryHuggingFaceText(_prompt: string, _systemPrompt?: string): Promise<string> {
  throw new Error('Direct browser HuggingFace calls are disabled. Use server-side /api/* proxy.');
}

function parseScriptToLocalJson(prompt: string): string {
  const scriptMatch = prompt.match(/SCRIPT:\s*([\s\S]*)$/);
  const scriptText = (scriptMatch ? scriptMatch[1] : prompt)
    .replace(/\nReturn ONLY the raw JSON object[\s\S]*$/i, '')
    .trim();

  const lines = scriptText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const slugRegex = /^(INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)\s+.+/i;
  const slugline = lines.find(l => slugRegex.test(l)) ?? 'INT. SCENE — NIGHT';

  const bodyLines = lines.filter(l => l !== slugline);
  const shots: Array<{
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
  }> = [];

  const isCharCue = (l: string) =>
    /^[A-Z][A-Z0-9\s.'-]{1,28}(\s*\([^)]+\))?$/.test(l) &&
    !slugRegex.test(l) &&
    !/^(CUT TO:|FADE IN:|FADE OUT\.?|DISSOLVE TO:)/.test(l);

  let i = 0;
  const parsedBeats: Array<{ note: string; dialogue: string | null; isDialogue: boolean }> = [];
  while (i < bodyLines.length) {
    const line = bodyLines[i];
    if (isCharCue(line) && i + 1 < bodyLines.length) {
      const speaker = line.replace(/\s*\([^)]+\)\s*$/, '');
      let nextIdx = i + 1;
      let parenthetical = '';
      if (/^\([^)]+\)$/.test(bodyLines[nextIdx]) && nextIdx + 1 < bodyLines.length) {
        parenthetical = `${bodyLines[nextIdx]} `;
        nextIdx++;
      }
      const speech = bodyLines[nextIdx];
      parsedBeats.push({
        note: `Hold on ${speaker} during delivery. Keep eyeline clear and frame with motivated practical shadow.`,
        dialogue: `${speaker}: ${parenthetical}${speech}`,
        isDialogue: true,
      });
      i = nextIdx + 1;
    } else {
      parsedBeats.push({
        note: line,
        dialogue: null,
        isDialogue: false,
      });
      i++;
    }
  }

  const beats = parsedBeats.length > 0
    ? parsedBeats
    : [{ note: `Establish ${slugline}. Hold on room atmosphere before movement.`, dialogue: null, isDialogue: false }];

  const shotTypes: Array<'WIDE' | 'MID' | 'CU' | 'ECU' | 'OTS' | 'INSERT' | 'TWO-SHOT'> = [
    'WIDE', 'MID', 'CU', 'OTS', 'ECU', 'TWO-SHOT', 'INSERT',
  ];
  const lenses: Record<string, [string, string]> = {
    WIDE: ['24mm', 'T2.8'],
    MID: ['50mm', 'T2.0'],
    CU: ['85mm', 'T1.4'],
    ECU: ['100mm', 'T2.0'],
    OTS: ['35mm', 'T2.8'],
    INSERT: ['85mm', 'T2.8'],
    'TWO-SHOT': ['35mm', 'T2.0'],
  };

  beats.slice(0, 12).forEach((beat, idx) => {
    const type = idx === 0
      ? 'WIDE'
      : beat.isDialogue
        ? (idx % 2 === 0 ? 'CU' : 'OTS')
        : /hand|matchbook|ring|note|door|key|glass|watch|photo/i.test(beat.note)
          ? 'INSERT'
          : shotTypes[(idx + 1) % shotTypes.length];
    const [lens, aperture] = lenses[type] ?? ['35mm', 'T2.8'];
    const durationSeconds = beat.isDialogue ? 6 : type === 'WIDE' ? 7 : type === 'INSERT' ? 3 : 5;
    const pacingScore = beat.isDialogue ? 0.68 : type === 'WIDE' ? 0.2 : type === 'INSERT' ? 0.55 : 0.38;

    shots.push({
      id: `shot-${String(idx + 1).padStart(2, '0')}`,
      shotNumber: idx + 1,
      shotType: type,
      lens,
      aperture,
      cameraNote: beat.note,
      dialogue: beat.dialogue,
      durationSeconds,
      pacingScore,
      pacingReason: beat.isDialogue ? 'Dialogue beat drives editorial cadence' : 'Visual beat establishes atmosphere',
    });
  });

  // Ensure at least 4 shots if script was a single short sentence
  while (shots.length < 4) {
    const n = shots.length + 1;
    const type = shotTypes[n % shotTypes.length];
    const [lens, aperture] = lenses[type] ?? ['50mm', 'T2.0'];
    shots.push({
      id: `shot-${String(n).padStart(2, '0')}`,
      shotNumber: n,
      shotType: type,
      lens,
      aperture,
      cameraNote: `Coverage beat ${n} for ${slugline}.`,
      dialogue: null,
      durationSeconds: 5,
      pacingScore: 0.35,
      pacingReason: 'Coverage continuity beat',
    });
  }

  const estimatedRuntimeSeconds = shots.reduce((acc, s) => acc + s.durationSeconds, 0);
  return JSON.stringify({
    scene: {
      slugline,
      mood: 'tense, atmospheric, dramatic',
      estimatedRuntimeSeconds,
    },
    shots,
  });
}

function renderLocalStoryboardFrame(prompt: string): string {
  if (typeof document === 'undefined') {
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  }
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 450;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return '';
  }

  // Deterministic hash from prompt
  let hash = 2166136261;
  for (let i = 0; i < prompt.length; i++) {
    hash ^= prompt.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hueA = Math.abs(hash) % 45 + 18; // warm amber / rust / dusk range
  const hueB = (hueA + 195) % 360;

  // Sky / backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 800, 450);
  bg.addColorStop(0, `hsl(${hueB}, 22%, 9%)`);
  bg.addColorStop(0.55, `hsl(${hueA}, 32%, 14%)`);
  bg.addColorStop(1, '#08080a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 800, 450);

  // Motivated amber key glow
  const glowX = 240 + (Math.abs(hash >> 4) % 320);
  const glowY = 140 + (Math.abs(hash >> 8) % 140);
  const rad = ctx.createRadialGradient(glowX, glowY, 10, glowX, glowY, 310);
  rad.addColorStop(0, 'rgba(232, 163, 61, 0.34)');
  rad.addColorStop(0.45, 'rgba(180, 106, 42, 0.14)');
  rad.addColorStop(1, 'rgba(8, 8, 10, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 800, 450);

  // Framing silhouettes depending on shot type
  const upper = prompt.toUpperCase();
  ctx.fillStyle = 'rgba(10, 10, 14, 0.86)';
  if (upper.includes('ECU')) {
    ctx.beginPath();
    ctx.ellipse(400, 235, 190, 95, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(232, 163, 61, 0.32)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(400, 235, 48, 0, Math.PI * 2);
    ctx.fill();
  } else if (upper.includes('CU ') || upper.includes('CU SHOT')) {
    ctx.beginPath();
    ctx.arc(400, 185, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(260, 265, 280, 185);
  } else if (upper.includes('TWO-SHOT')) {
    ctx.beginPath();
    ctx.arc(270, 195, 48, 0, Math.PI * 2);
    ctx.arc(530, 195, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(190, 248, 160, 202);
    ctx.fillRect(450, 248, 160, 202);
  } else if (upper.includes('OTS')) {
    ctx.fillRect(0, 140, 220, 310);
    ctx.beginPath();
    ctx.arc(520, 200, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(435, 258, 170, 192);
  } else if (upper.includes('INSERT')) {
    ctx.strokeStyle = 'rgba(232, 163, 61, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(300, 155, 200, 130);
    ctx.fillRect(316, 172, 168, 96);
  } else {
    // WIDE / MID horizon + figure
    ctx.fillRect(0, 320, 800, 130);
    ctx.beginPath();
    ctx.arc(400, 210, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(365, 246, 70, 120);
  }

  // Subtle rule-of-thirds guides
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(266.6, 0); ctx.lineTo(266.6, 450);
  ctx.moveTo(533.3, 0); ctx.lineTo(533.3, 450);
  ctx.moveTo(0, 150); ctx.lineTo(800, 150);
  ctx.moveTo(0, 300); ctx.lineTo(800, 300);
  ctx.stroke();

  // Letterbox vignette
  const vig = ctx.createRadialGradient(400, 225, 160, 400, 225, 480);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 800, 450);

  return canvas.toDataURL('image/png');
}

export async function generateText(
  prompt: string,
  systemPrompt?: string,
  _options: Record<string, unknown> = {},
  requestOpts: FallbackRequestOptions = {}
): Promise<{ text: string; provider: 'gemini' | 'local'; warning?: string }> {
  const fullContent = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;
  const localOnly = requestOpts.localOnly !== false;

  if (!localOnly) {
    // Only route through a hardened server-side proxy — never send keys or call third parties directly from the browser.
    try {
      const res = await fetchWithRetryBackoff(
        '/api/gemini-fallback',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'text', prompt, systemPrompt }),
        },
        requestOpts
      );
      if (res.ok) {
        const data = (await res.json()) as { text?: string };
        if (data.text) {
          return { text: data.text, provider: 'gemini' };
        }
      }
    } catch {
      // Fall through to deterministic local fallback
    }
  }

  // Deterministic local fallback (works offline and without API keys)
  void tryHuggingFaceText;
  if (prompt.includes('Output ONLY a JSON array of strings')) {
    return {
      text: JSON.stringify([
        'Sodium-amber practical light',
        'Salt-frosted window shadow',
        'Dying dusk silhouette',
        'Weathered timber texture',
        'Deep chiaroscuro contrast',
      ]),
      provider: 'local',
    };
  }

  return {
    text: parseScriptToLocalJson(fullContent),
    provider: 'local',
  };
}

/**
 * Direct browser HuggingFace calls are disabled.
 */
async function tryHuggingFaceImage(_prompt: string): Promise<string> {
  throw new Error('Direct browser HuggingFace image calls are disabled. Use server-side /api/* proxy.');
}

export async function generateImage(
  prompt: string,
  requestOpts: FallbackRequestOptions = {}
): Promise<{ imageUrl: string; provider: 'gemini' | 'local'; warning?: string }> {
  const localOnly = requestOpts.localOnly !== false;
  void puter;
  void extractChatText;
  void tryHuggingFaceImage;

  if (!localOnly) {
    try {
      const res = await fetchWithRetryBackoff(
        '/api/gemini-fallback',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'image', prompt }),
        },
        requestOpts
      );
      if (res.ok) {
        const data = (await res.json()) as { imageBase64?: string };
        if (data.imageBase64) {
          return { imageUrl: `data:image/png;base64,${data.imageBase64}`, provider: 'gemini' };
        }
      }
    } catch {
      // Fall through to local canvas frame
    }
  }

  // Local canvas-rendered storyboard frame (no network or API key required)
  return {
    imageUrl: renderLocalStoryboardFrame(prompt),
    provider: 'local',
  };
}


