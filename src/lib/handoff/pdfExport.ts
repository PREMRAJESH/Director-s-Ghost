import { jsPDF } from 'jspdf';
import type { Project, Shot, ShotType } from '../../types/studio';
import { getManifestSlot } from '../assetManifest';
import { getAssetBlob } from '../blobStore';
import { secondsToTimecode } from '../timecode';
import {
  buildCrewOneSheetModels,
  buildShotExportRows,
  type ShotExportRow,
} from './exportModel';

export type PdfPaperFormat = 'a4' | 'letter';
export type PdfOrientation = 'landscape' | 'portrait';
export type StoryboardPreset = 2 | 4 | 6;
export type ShotListGrouping = 'by_scene' | 'by_location';

export interface StoryboardPdfOptions {
  framesPerPage: StoryboardPreset;
  paper: PdfPaperFormat;
  orientation: PdfOrientation;
  includeCoverPage: boolean;
  watermarkDemo: boolean;
  onProgress?: (pct: number) => void;
  isCancelled?: () => boolean;
}

export interface ShotListPdfOptions {
  paper: PdfPaperFormat;
  orientation: PdfOrientation;
  grouping: ShotListGrouping;
  watermarkDemo: boolean;
  onProgress?: (pct: number) => void;
  isCancelled?: () => boolean;
}

export interface CrewOneSheetPdfOptions {
  paper: PdfPaperFormat;
  watermarkDemo: boolean;
  onProgress?: (pct: number) => void;
  isCancelled?: () => boolean;
}

export interface PdfScriptDiagnostic {
  hasUnsupported: boolean;
  scripts: string[];
  affectedLabels: string[];
  warningMessage: string | null;
}

const WINANSI_EXTRA_CODES = new Set<number>([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160,
  0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
  0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

function classifyNonWinAnsiChar(code: number): string | null {
  if (code <= 0x00ff || WINANSI_EXTRA_CODES.has(code)) return null;
  if (code >= 0x0900 && code <= 0x097f) return 'Devanagari';
  if (code >= 0x0a80 && code <= 0x0aff) return 'Gujarati';
  if ((code >= 0x0600 && code <= 0x06ff) || (code >= 0x0750 && code <= 0x077f)) return 'Arabic';
  if (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3040 && code <= 0x30ff) ||
    (code >= 0xac00 && code <= 0xd7af)
  ) {
    return 'CJK';
  }
  return 'Other Non-Latin';
}

export function detectUnsupportedPdfScripts(
  project: Project,
  shots: Shot[]
): PdfScriptDiagnostic {
  const rows = buildShotExportRows(project, shots);
  const scripts = new Set<string>();
  const affected = new Set<string>();

  const inspect = (label: string, text: string | undefined) => {
    if (!text) return;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const script = classifyNonWinAnsiChar(code);
      if (script) {
        scripts.add(script);
        affected.add(label);
      }
    }
  };

  inspect('Project Title/Logline', `${project.title} ${project.logline}`);
  for (const sc of project.scenes) {
    inspect(`Scene ${sc.sceneNumber}`, `${sc.slugline} ${sc.summary}`);
  }
  for (const r of rows) {
    inspect(
      `Shot ${r.shotCode}`,
      `${r.locationName} ${r.characters.join(' ')} ${r.props.join(' ')} ${r.dialogue} ${r.cameraNote} ${r.notes}`
    );
  }

  const scriptList = Array.from(scripts);
  const affectedLabels = Array.from(affected);
  if (scriptList.length === 0) {
    return {
      hasUnsupported: false,
      scripts: [],
      affectedLabels: [],
      warningMessage: null,
    };
  }

  return {
    hasUnsupported: true,
    scripts: scriptList,
    affectedLabels,
    warningMessage: `Standard PDF fonts do not support ${scriptList.join(', ')} characters (${affectedLabels.slice(0, 4).join(', ')}). Export CSV/XLSX or use Crew One-Sheet Print for full UTF-8 script rendering.`,
  };
}

export const MAX_PDF_FIELD_LEN = 480;

/**
 * Strips unsafe ASCII control characters, normalizes line breaks, and caps text
 * length before rendering inside jsPDF documents.
 */
export function sanitizePdfText(value: string | null | undefined, maxLen = MAX_PDF_FIELD_LEN): string {
  if (!value) return '';
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13) {
      out += ' ';
    } else if (code >= 32 && code !== 127) {
      out += value[i];
    }
  }
  const collapsed = out.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, Math.max(0, maxLen - 1))}…`;
}

function drawDemoWatermark(doc: jsPDF, pageW: number, pageH: number): void {
  doc.saveGraphicsState();
  doc.setTextColor(210, 150, 60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(46);
  // Subtle diagonal header/corner watermark (no opacity API needed for broad jsPDF safety)
  doc.text('DEMO', pageW * 0.5, pageH * 0.55, {
    align: 'center',
    angle: 32,
  });
  doc.restoreGraphicsState();
}

function drawPageFooter(
  doc: jsPDF,
  pageW: number,
  pageH: number,
  projectTitle: string,
  boardRevision: number,
  pageIndex: number,
  totalPages: number
): void {
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 130);
  doc.text(`${sanitizePdfText(projectTitle, 72)} · REV ${boardRevision}`, 12, pageH - 8);
  doc.text(`Page ${pageIndex} of ${totalPages}`, pageW - 12, pageH - 8, { align: 'right' });
}

function drawProceduralCanvasShot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shotType: ShotType,
  shotCode: string,
  lens: string
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#161b24');
  grad.addColorStop(0.55, '#1e1c1a');
  grad.addColorStop(1, '#0c0d10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.58, h * 0.42, 8, w * 0.58, h * 0.42, w * 0.45);
  glow.addColorStop(0, 'rgba(232,163,61,0.38)');
  glow.addColorStop(1, 'rgba(232,163,61,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#0c0d10';
  if (shotType === 'WIDE' || shotType === 'TWO-SHOT') {
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
    ctx.beginPath();
    ctx.arc(w * 0.38, h * 0.48, h * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w * 0.33, h * 0.56, w * 0.1, h * 0.28);
  } else if (shotType === 'CU' || shotType === 'ECU') {
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.46, w * 0.15, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (shotType === 'INSERT') {
    ctx.strokeStyle = 'rgba(232,163,61,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.32, h * 0.3, w * 0.36, h * 0.36);
  } else {
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.4, h * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w * 0.4, h * 0.52, w * 0.2, h * 0.36);
  }

  ctx.fillStyle = '#e8a33d';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`${shotCode} · ${shotType} · ${lens}`, 12, 24);
}

async function resolveFrameImageDataUrl(
  project: Project,
  row: ShotExportRow
): Promise<string | null> {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (row.frameFailed) {
    ctx.fillStyle = '#1c1314';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#e06c66';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = '#e06c66';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`${row.shotCode} · FRAME FAILED`, 36, 130);
    ctx.fillStyle = '#d4d4dc';
    ctx.font = '13px sans-serif';
    ctx.fillText('Regenerate frame in Board before shoot.', 36, 160);
    return canvas.toDataURL('image/jpeg', 0.85);
  }

  const asset = project.assets.find((a) => a.id === row.activeAssetId);
  const slot = row.activeAssetId ? getManifestSlot(row.activeAssetId) : undefined;
  let imageUrl: string | undefined;
  let revokeAfter = false;

  if (asset?.blobKey) {
    const blob = await getAssetBlob(asset.blobKey);
    if (blob) {
      imageUrl = URL.createObjectURL(blob);
      revokeAfter = true;
    }
  }
  if (!imageUrl) {
    if (asset?.dataUrl) imageUrl = asset.dataUrl;
    else if (asset && !asset.isPlaceholder && asset.publicPath) imageUrl = asset.publicPath;
    else if (slot?.filled && slot.publicPath) imageUrl = slot.publicPath;
  }

  if (imageUrl && typeof Image !== 'undefined') {
    const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = imageUrl!;
    });
    if (revokeAfter) URL.revokeObjectURL(imageUrl);
    if (loaded) {
      ctx.fillStyle = '#0c0d10';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / loaded.naturalWidth, canvas.height / loaded.naturalHeight);
      const dw = loaded.naturalWidth * scale;
      const dh = loaded.naturalHeight * scale;
      ctx.drawImage(loaded, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
      return canvas.toDataURL('image/jpeg', 0.85);
    }
  }

  // Deterministic Darkroom composition matching CinemaFrame SVG slate
  drawProceduralCanvasShot(ctx, canvas.width, canvas.height, row.type, row.shotCode, row.lens);
  return canvas.toDataURL('image/jpeg', 0.85);
}

function drawPdfFrameBox(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  row: ShotExportRow,
  imgDataUrl: string | null
): void {
  if (imgDataUrl) {
    doc.addImage(imgDataUrl, 'JPEG', x, y, w, h);
    doc.setDrawColor(60, 60, 70);
    doc.rect(x, y, w, h);
    return;
  }

  // Headless / vector fallback when canvas is unavailable (e.g., jsdom tests)
  if (row.frameFailed) {
    doc.setFillColor(38, 22, 24);
    doc.setDrawColor(224, 108, 102);
    doc.rect(x, y, w, h, 'FD');
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(224, 108, 102);
    doc.text(`${row.shotCode} · FRAME FAILED`, x + w / 2, y + h / 2, { align: 'center' });
  } else {
    doc.setFillColor(24, 26, 32);
    doc.setDrawColor(72, 72, 84);
    doc.rect(x, y, w, h, 'FD');
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(232, 163, 61);
    doc.text(`${row.shotCode} · ${row.type} · ${row.lens}`, x + 4, y + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(180, 180, 190);
    doc.text('CINEMA SLATE', x + 4, y + h - 4);
  }
}

export async function generateStoryboardPdf(
  project: Project,
  shots: Shot[],
  opts: StoryboardPdfOptions
): Promise<Uint8Array> {
  const rows = buildShotExportRows(project, shots);
  const doc = new jsPDF({
    orientation: opts.orientation,
    unit: 'mm',
    format: opts.paper,
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const framesPerPage = opts.framesPerPage;
  const gridPages = Math.max(1, Math.ceil(rows.length / framesPerPage));
  const totalPages = (opts.includeCoverPage ? 1 : 0) + gridPages;
  let currentPage = 1;

  if (opts.includeCoverPage) {
    if (opts.watermarkDemo) drawDemoWatermark(doc, pageW, pageH);

    doc.setFillColor(24, 24, 28);
    doc.rect(0, 0, pageW, 38, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(232, 163, 61);
    doc.text('STORYBOARD CONTACT PACKAGE', 14, 14);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(245, 245, 248);
    doc.text(sanitizePdfText(project.title, 80), 14, 26);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(60, 60, 70);
    const scriptVer =
      project.script.versions.find((v) => v.id === project.script.currentVersionId)?.label ?? 'v1';
    const exportDate = new Date().toISOString().slice(0, 10);
    doc.text(
      `Board Revision ${project.boardRevision}   ·   Script ${sanitizePdfText(scriptVer, 24)}   ·   ${project.aspectRatio}   ·   Exported ${exportDate}`,
      14,
      48
    );

    if (project.logline) {
      const logLines = doc.splitTextToSize(sanitizePdfText(project.logline, 400), pageW - 28) as string[];
      doc.text(logLines, 14, 56);
    }

    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(30, 30, 36);
    doc.text('SCENE INDEX', 14, 74);

    let sy = 81;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    for (const sc of project.scenes) {
      if (sy > pageH - 20) break;
      const scRows = rows.filter((r) => r.sceneId === sc.id);
      const sec = scRows.reduce((s, r) => s + r.durationSec, 0);
      doc.text(
        `Sc ${sc.sceneNumber}: ${sc.slugline} — ${scRows.length} shots (${secondsToTimecode(sec, 24)})`,
        16,
        sy
      );
      sy += 6;
    }

    drawPageFooter(doc, pageW, pageH, project.title, project.boardRevision, currentPage, totalPages);
    currentPage++;
    doc.addPage();
  }

  const cols =
    framesPerPage === 2
      ? opts.orientation === 'landscape'
        ? 2
        : 1
      : framesPerPage === 4
        ? 2
        : opts.orientation === 'landscape'
          ? 3
          : 2;
  const gridRows = Math.ceil(framesPerPage / cols);
  const marginX = 12;
  const headerY = 14;
  const gapX = 6;
  const gapY = 6;
  const availW = pageW - marginX * 2 - gapX * (cols - 1);
  const availH = pageH - headerY - 16 - gapY * (gridRows - 1);
  const cellW = availW / cols;
  const cellH = availH / gridRows;
  const imgH = Math.min(cellH * 0.62, cellW * (9 / 16));

  for (let pIdx = 0; pIdx < gridPages; pIdx++) {
    if (pIdx > 0) doc.addPage();
    if (opts.watermarkDemo) drawDemoWatermark(doc, pageW, pageH);

    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(40, 40, 46);
    doc.text(`${sanitizePdfText(project.title, 60).toUpperCase()} — STORYBOARD SHEETS`, marginX, 9);

    const slice = rows.slice(pIdx * framesPerPage, (pIdx + 1) * framesPerPage);

    for (let i = 0; i < slice.length; i++) {
      if (opts.isCancelled?.()) {
        throw new Error('Storyboard PDF export cancelled.');
      }

      const row = slice[i]!;
      const col = i % cols;
      const rIdx = Math.floor(i / cols);
      const x = marginX + col * (cellW + gapX);
      const y = headerY + rIdx * (cellH + gapY);

      const imgData = await resolveFrameImageDataUrl(project, row);
      drawPdfFrameBox(doc, x, y, cellW, imgH, row, imgData);

      doc.setFont('courier', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(25, 25, 30);
      doc.text(
        `${row.shotCode} · ${row.type} · ${row.lens} · ${row.movement} · ${row.durationSec}s`,
        x,
        y + imgH + 4.5
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(70, 70, 80);
      const captionText = sanitizePdfText(
        row.dialogue ? `"${row.dialogue}" — ${row.cameraNote}` : row.cameraNote || row.notes,
        280
      );
      const captionLines = doc.splitTextToSize(captionText, cellW) as string[];
      doc.text(captionLines.slice(0, 3), x, y + imgH + 9);

      const processed = pIdx * framesPerPage + i + 1;
      opts.onProgress?.(Math.min(96, Math.round((processed / Math.max(1, rows.length)) * 100)));

      // Yield briefly every 6 frames on very large exports so UI cancel remains responsive
      if (processed % 6 === 0 && typeof window !== 'undefined') {
        await new Promise((res) => window.setTimeout(res, 0));
      }
    }

    drawPageFooter(doc, pageW, pageH, project.title, project.boardRevision, currentPage, totalPages);
    currentPage++;
  }

  opts.onProgress?.(100);
  const ab = doc.output('arraybuffer');
  return new Uint8Array(ab);
}

export async function generateShotListPdf(
  project: Project,
  shots: Shot[],
  opts: ShotListPdfOptions
): Promise<Uint8Array> {
  const rows = buildShotExportRows(project, shots);
  const doc = new jsPDF({
    orientation: opts.orientation,
    unit: 'mm',
    format: opts.paper,
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableW = pageW - marginX * 2;

  const colDefs: Array<{ label: string; frac: number }> = [
    { label: 'SHOT', frac: 0.06 },
    { label: 'SC', frac: 0.04 },
    { label: 'TYPE', frac: 0.08 },
    { label: 'LENS', frac: 0.07 },
    { label: 'MOVE', frac: 0.09 },
    { label: 'LOCATION', frac: 0.14 },
    { label: 'CHARACTERS', frac: 0.14 },
    { label: 'PROPS', frac: 0.11 },
    { label: 'EST', frac: 0.08 },
    { label: 'NOTES', frac: 0.19 },
  ];

  const drawTableHeader = (y: number) => {
    doc.setFillColor(28, 28, 34);
    doc.rect(marginX, y, usableW, 6.5, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(242, 180, 84);
    let cx = marginX + 1.5;
    for (const c of colDefs) {
      doc.text(c.label, cx, y + 4.4);
      cx += usableW * c.frac;
    }
    return y + 7.5;
  };

  // Sort / group rows
  const grouped = new Map<string, ShotExportRow[]>();
  for (const r of rows) {
    const key =
      opts.grouping === 'by_location'
        ? `LOCATION: ${r.locationName}`
        : `SCENE ${r.sceneNumber}: ${r.sceneHeading}`;
    const list = grouped.get(key) ?? [];
    list.push(r);
    grouped.set(key, list);
  }

  let y = 16;
  let pageNum = 1;
  if (opts.watermarkDemo) drawDemoWatermark(doc, pageW, pageH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(24, 24, 28);
  doc.text(`${project.title} — Production Shot List`, marginX, 11);
  y = drawTableHeader(y);

  let rowCounter = 0;
  for (const [groupLabel, groupRows] of grouped) {
    if (opts.isCancelled?.()) throw new Error('Shot List PDF export cancelled.');

    if (y > pageH - 22) {
      doc.addPage();
      pageNum++;
      if (opts.watermarkDemo) drawDemoWatermark(doc, pageW, pageH);
      y = drawTableHeader(12);
    }

    doc.setFillColor(235, 236, 240);
    doc.rect(marginX, y, usableW, 5.5, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(35, 35, 42);
    doc.text(sanitizePdfText(groupLabel, 90), marginX + 1.5, y + 3.8);
    y += 6.2;

    for (const r of groupRows) {
      const notesLines = doc.splitTextToSize(r.notes || r.cameraNote, usableW * 0.185) as string[];
      const rowH = Math.max(5.5, Math.min(14, notesLines.slice(0, 3).length * 3.6 + 2));

      if (y + rowH > pageH - 14) {
        doc.addPage();
        pageNum++;
        if (opts.watermarkDemo) drawDemoWatermark(doc, pageW, pageH);
        y = drawTableHeader(12);
      }

      doc.setDrawColor(218, 220, 226);
      doc.line(marginX, y + rowH, marginX + usableW, y + rowH);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(30, 30, 36);

      const values = [
        sanitizePdfText(r.shotCode, 16),
        sanitizePdfText(r.sceneNumber, 8),
        sanitizePdfText(r.type, 12),
        sanitizePdfText(r.lens, 12),
        sanitizePdfText(r.movement, 16),
        sanitizePdfText(r.locationName, 22),
        sanitizePdfText(r.characters.join(', '), 24),
        sanitizePdfText(r.props.join(', '), 18),
        `${r.durationSec}s`,
        sanitizePdfText(notesLines.slice(0, 2).join(' '), 90),
      ];

      let cx = marginX + 1.5;
      values.forEach((val, idx) => {
        doc.text(String(val), cx, y + 3.8);
        cx += usableW * colDefs[idx]!.frac;
      });

      y += rowH;
      rowCounter++;
      opts.onProgress?.(Math.min(95, Math.round((rowCounter / Math.max(1, rows.length)) * 100)));
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawPageFooter(doc, pageW, pageH, project.title, project.boardRevision, p, totalPages);
  }
  void pageNum;
  opts.onProgress?.(100);
  return new Uint8Array(doc.output('arraybuffer'));
}

export async function generateCrewOneSheetPdf(
  project: Project,
  shots: Shot[],
  opts: CrewOneSheetPdfOptions
): Promise<Uint8Array> {
  const models = buildCrewOneSheetModels(project, shots);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: opts.paper,
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const totalPages = Math.max(1, models.length);

  for (let sIdx = 0; sIdx < models.length; sIdx++) {
    if (opts.isCancelled?.()) throw new Error('Crew One-Sheet PDF export cancelled.');
    if (sIdx > 0) doc.addPage();
    if (opts.watermarkDemo) drawDemoWatermark(doc, pageW, pageH);

    const sc = models[sIdx]!;
    doc.setFillColor(24, 24, 28);
    doc.rect(marginX, 10, pageW - marginX * 2, 18, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(232, 163, 61);
    doc.text(`CREW ONE-SHEET · SCENE ${sc.sceneNumber}`, marginX + 4, 16);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(245, 245, 248);
    doc.text(sanitizePdfText(sc.slugline, 80), marginX + 4, 24);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(35, 35, 42);
    doc.text(
      `SHOTS: ${sc.shotCount}   ·   EST. RUNTIME: ${sc.estRuntimeSec}s (${sc.estRuntimeTc})`,
      marginX,
      35
    );

    let y = 42;
    const infoBlocks: Array<[string, string]> = [
      ['CAST', sc.castNames.join(', ') || 'None assigned'],
      ['LOCATIONS', sc.locationNames.join(', ') || 'Unassigned'],
      ['PROPS', sc.propNames.join(', ') || 'None tagged'],
    ];

    doc.setFontSize(8.5);
    for (const [label, val] of infoBlocks) {
      doc.setFont('courier', 'bold');
      doc.setTextColor(80, 80, 90);
      doc.text(`${label}:`, marginX, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(25, 25, 30);
      doc.text(val.slice(0, 95), marginX + 26, y);
      y += 5.5;
    }

    // Key shots strip (up to 4 across)
    y += 3;
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(35, 35, 42);
    doc.text('KEY SHOTS STRIP', marginX, y);
    y += 4;

    const stripShots = sc.keyShots.slice(0, 4);
    const cardW = (pageW - marginX * 2 - 9) / 4;
    const cardH = cardW * (9 / 16);
    for (let k = 0; k < stripShots.length; k++) {
      const ks = stripShots[k]!;
      const kx = marginX + k * (cardW + 3);
      const imgData = await resolveFrameImageDataUrl(project, ks);
      drawPdfFrameBox(doc, kx, y, cardW, cardH, ks, imgData);
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 30, 36);
      doc.text(`${ks.shotCode} ${ks.type}`, kx, y + cardH + 4);
    }

    y += cardH + 12;
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.text('CONTINUITY NOTES', marginX, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    if (sc.continuityNotes.length === 0) {
      doc.text('No continuity warnings recorded.', marginX, y);
      y += 5;
    } else {
      for (const note of sc.continuityNotes.slice(0, 7)) {
        const lines = doc.splitTextToSize(`• ${sanitizePdfText(note, 220)}`, pageW - marginX * 2) as string[];
        doc.text(lines, marginX, y);
        y += lines.length * 4 + 1;
      }
    }

    y += 4;
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.text(`OPEN REVIEW FLAGS (${sc.openReviewFlags.length})`, marginX, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    if (sc.openReviewFlags.length === 0) {
      doc.text('All shots cleared of director review flags.', marginX, y);
    } else {
      for (const fl of sc.openReviewFlags.slice(0, 6)) {
        doc.text(`• ${sanitizePdfText(fl.shotCode, 16)}: ${sanitizePdfText(fl.reason, 110)}`, marginX, y);
        y += 4.5;
      }
    }

    drawPageFooter(doc, pageW, pageH, project.title, project.boardRevision, sIdx + 1, totalPages);
    opts.onProgress?.(Math.round(((sIdx + 1) / totalPages) * 100));
  }

  opts.onProgress?.(100);
  return new Uint8Array(doc.output('arraybuffer'));
}
