export const MAX_REF_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_REF_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export interface ReferenceFileMeta {
  name: string;
  type: string;
  size: number;
}

export function validateReferenceImageFile(
  file: ReferenceFileMeta
): { valid: true } | { valid: false; error: string } {
  const normalizedType = file.type.trim().toLowerCase();
  if (!ALLOWED_REF_IMAGE_TYPES.includes(normalizedType as (typeof ALLOWED_REF_IMAGE_TYPES)[number])) {
    return {
      valid: false,
      error: `Unsupported image type "${file.type || 'unknown'}" for ${file.name}. Use PNG, JPEG, or WebP.`,
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: `File "${file.name}" is empty (0 bytes).`,
    };
  }
  if (file.size > MAX_REF_IMAGE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `File "${file.name}" is ${mb} MB, exceeding the 10.0 MB upload limit.`,
    };
  }
  return { valid: true };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function describeSwatchColor(r: number, g: number, b: number): string {
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max === 0 ? 0 : (max - min) / max;

  if (lum < 0.16) return 'Deep Shadow';
  if (lum > 0.86 && sat < 0.2) return 'Highlight Mist';
  if (sat < 0.16) return lum < 0.45 ? 'Charcoal Slate' : 'Fog Neutral';
  if (r >= g && r >= b) {
    return g > 130 ? 'Warm Amber' : 'Rust Ember';
  }
  if (b >= r && b >= g) {
    return g > 125 ? 'Coastal Teal' : 'Night Cobalt';
  }
  return 'Moss Grade';
}

export function extractDominantPaletteFromImageData(
  rgbaData: ArrayLike<number>,
  count = 6
): Array<{ hex: string; label: string }> {
  const buckets = new Map<
    string,
    { rSum: number; gSum: number; bSum: number; hits: number }
  >();

  // Quantize RGB into 32-step buckets (8x8x8 palette cube) for fast deterministic clustering
  for (let i = 0; i + 3 < rgbaData.length; i += 4) {
    const a = rgbaData[i + 3] ?? 255;
    if (a < 24) continue;
    const r = rgbaData[i] ?? 0;
    const g = rgbaData[i + 1] ?? 0;
    const b = rgbaData[i + 2] ?? 0;
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.hits += 1;
    } else {
      buckets.set(key, { rSum: r, gSum: g, bSum: b, hits: 1 });
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => b.hits - a.hits);
  const results: Array<{ hex: string; label: string }> = [];
  const usedLabels = new Map<string, number>();

  for (const bucket of sorted) {
    const r = Math.round(bucket.rSum / bucket.hits);
    const g = Math.round(bucket.gSum / bucket.hits);
    const b = Math.round(bucket.bSum / bucket.hits);
    const hex = rgbToHex(r, g, b);

    // Skip near-duplicate hex colors
    const tooClose = results.some((existing) => {
      const er = Number.parseInt(existing.hex.slice(1, 3), 16);
      const eg = Number.parseInt(existing.hex.slice(3, 5), 16);
      const eb = Number.parseInt(existing.hex.slice(5, 7), 16);
      return Math.abs(er - r) + Math.abs(eg - g) + Math.abs(eb - b) < 42;
    });
    if (tooClose) continue;

    const baseLabel = describeSwatchColor(r, g, b);
    const seq = (usedLabels.get(baseLabel) ?? 0) + 1;
    usedLabels.set(baseLabel, seq);
    results.push({
      hex,
      label: seq === 1 ? baseLabel : `${baseLabel} ${seq}`,
    });

    if (results.length >= count) break;
  }

  return results;
}

export async function downscaleAndExtractImage(
  file: File,
  maxDim = 1280
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  palette: Array<{ hex: string; label: string }>;
}> {
  const validation = validateReferenceImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error(`Unable to decode "${file.name}" — the image may be corrupt.`));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (srcW <= 0 || srcH <= 0) {
      throw new Error(`Image "${file.name}" reported invalid 0px dimensions.`);
    }

    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }
    ctx.drawImage(img, 0, 0, dstW, dstH);

    // Sample downscaled canvas for color extraction
    const sampleW = Math.min(96, dstW);
    const sampleH = Math.max(1, Math.round((dstH / dstW) * sampleW));
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sampleW;
    sampleCanvas.height = sampleH;
    const sampleCtx = sampleCanvas.getContext('2d');
    let palette: Array<{ hex: string; label: string }> = [];
    if (sampleCtx) {
      sampleCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
      const imageData = sampleCtx.getImageData(0, 0, sampleW, sampleH);
      palette = extractDominantPaletteFromImageData(imageData.data, 6);
    }

    const targetMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (out) => {
          if (!out) reject(new Error('Failed to encode downscaled reference image.'));
          else resolve(out);
        },
        targetMime,
        0.88
      );
    });

    return { blob, width: dstW, height: dstH, palette };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
