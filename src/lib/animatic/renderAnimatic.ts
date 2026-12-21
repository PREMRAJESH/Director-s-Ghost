import type { AnimaticCut, Project, Shot } from '../../types/studio';
import { getAssetBlob } from '../blobStore';
import { secondsToTimecode } from '../timecode';
import { getCutDuration } from './cutOperations';

export function canRenderWebmInBrowser(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof MediaRecorder === 'undefined') return false;
  const canvas = document.createElement('canvas');
  return typeof canvas.captureStream === 'function';
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function resolveShotBitmap(project: Project, shot: Shot | undefined): Promise<HTMLImageElement | null> {
  if (!shot) return null;
  const activeVer = shot.frame.versions.find((v) => v.id === shot.frame.activeVersionId);
  const asset = activeVer ? project.assets.find((a) => a.id === activeVer.assetId) : undefined;
  if (!asset) return null;

  if (asset.blobKey) {
    const blob = await getAssetBlob(asset.blobKey);
    if (blob) {
      const objUrl = URL.createObjectURL(blob);
      const img = await loadImageElement(objUrl);
      URL.revokeObjectURL(objUrl);
      if (img) return img;
    }
  }

  const localSrc = asset.dataUrl ?? asset.publicPath;
  if (localSrc) {
    return await loadImageElement(localSrc);
  }

  return null;
}

function drawShotBoardFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  project: Project,
  shot: Shot | undefined,
  clipLabel: string,
  bitmap: HTMLImageElement | null,
  timeSec: number,
  burnInOverlay: boolean
): void {
  // Base background matte
  ctx.fillStyle = '#0c0d10';
  ctx.fillRect(0, 0, width, height);

  if (bitmap) {
    const scale = Math.min(width / bitmap.naturalWidth, height / bitmap.naturalHeight);
    const dw = bitmap.naturalWidth * scale;
    const dh = bitmap.naturalHeight * scale;
    ctx.drawImage(bitmap, (width - dw) / 2, (height - dh) / 2, dw, dh);
  } else {
    // Cinematic procedural fallback gradient matching Darkroom Pro
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#101824');
    grad.addColorStop(0.55, '#1d2734');
    grad.addColorStop(1, '#0d0e12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(width * 0.5, height * 0.44, 24, width * 0.5, height * 0.44, width * 0.42);
    glow.addColorStop(0, 'rgba(232, 163, 61, 0.25)');
    glow.addColorStop(1, 'rgba(232, 163, 61, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#e8a33d';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(shot ? `${shot.shotCode} · ${shot.type} · ${shot.lens}` : clipLabel, 56, 86);

    ctx.fillStyle = '#d4d4dc';
    ctx.font = '20px sans-serif';
    const note = (shot?.scriptPassage ?? clipLabel).slice(0, 82);
    ctx.fillText(note, 56, height - 90);
  }

  // Aspect ratio letterbox bars if 2.39:1 or 1.85:1
  if (project.aspectRatio === '2.39:1') {
    const targetH = width / 2.39;
    const barH = Math.max(0, (height - targetH) / 2);
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  } else if (project.aspectRatio === '1.85:1') {
    const targetH = width / 1.85;
    const barH = Math.max(0, (height - targetH) / 2);
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  if (burnInOverlay) {
    // Top-left shot pill + top-right timecode
    ctx.fillStyle = 'rgba(12, 13, 16, 0.78)';
    ctx.fillRect(24, 20, 290, 34);
    ctx.fillRect(width - 208, 20, 184, 34);

    ctx.fillStyle = '#f2f2f5';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(shot ? `${shot.shotCode} · ${shot.type} · ${shot.lens}` : clipLabel, 36, 42);

    ctx.fillStyle = '#e8a33d';
    ctx.fillText(secondsToTimecode(timeSec, 24), width - 196, 42);

    if (shot?.dialogue) {
      ctx.fillStyle = 'rgba(12, 13, 16, 0.82)';
      ctx.fillRect(140, height - 66, width - 280, 40);
      ctx.fillStyle = '#f7f7f9';
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shot.dialogue.slice(0, 74), width / 2, height - 40);
      ctx.textAlign = 'left';
    }
  }
}

export interface RenderAnimaticOptions {
  project: Project;
  cut: AnimaticCut;
  burnInOverlay: boolean;
  onProgress: (pct: number) => void;
  isCancelled: () => boolean;
}

export async function renderAnimaticToWebm(
  opts: RenderAnimaticOptions
): Promise<{ blob: Blob; fileName: string }> {
  if (!canRenderWebmInBrowser()) {
    throw new Error('Browser MediaRecorder/Canvas captureStream is unavailable; use CMX 3600 EDL export.');
  }

  const { project, cut, burnInOverlay, onProgress, isCancelled } = opts;
  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  const vTrack = cut.tracks.find((t) => t.kind === 'video');
  const clips = vTrack?.clips ?? [];
  const totalSec = Math.max(0.5, getCutDuration(cut));

  // Pre-cache bitmaps for all clips in the cut
  const bitmapByShotId = new Map<string, HTMLImageElement | null>();
  for (const clip of clips) {
    if (clip.shotId && !bitmapByShotId.has(clip.shotId)) {
      const shot = project.shots.find((s) => s.id === clip.shotId);
      bitmapByShotId.set(clip.shotId, await resolveShotBitmap(project, shot));
    }
  }

  const stream = canvas.captureStream(24);
  const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType: preferredMime,
    videoBitsPerSecond: 2_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: preferredMime }));
    };
    recorder.onerror = () => {
      reject(new Error('MediaRecorder encoding failed.'));
    };
  });

  recorder.start(250);

  // Step through timeline at 12fps real-time or compressed fast step
  const stepMs = 80;
  const stepSec = stepMs / 1000;
  let t = 0;

  while (t < totalSec) {
    if (isCancelled()) {
      recorder.stop();
      throw new Error('Render cancelled.');
    }

    const activeClip =
      clips.find((c) => t >= c.startSec && t < c.startSec + c.durationSec) ?? clips[clips.length - 1];
    const shot = activeClip?.shotId
      ? project.shots.find((s) => s.id === activeClip.shotId)
      : undefined;
    const bmp = activeClip?.shotId ? bitmapByShotId.get(activeClip.shotId) ?? null : null;

    drawShotBoardFrame(
      ctx,
      width,
      height,
      project,
      shot,
      activeClip?.label ?? cut.name,
      bmp,
      t,
      burnInOverlay
    );

    onProgress(Math.min(98, Math.round((t / totalSec) * 100)));
    await new Promise((r) => window.setTimeout(r, stepMs));
    t += stepSec;
  }

  recorder.stop();
  const blob = await stopPromise;
  onProgress(100);

  const safeTitle = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const safeCut = cut.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    blob,
    fileName: `${safeTitle}-${safeCut}.webm`,
  };
}
