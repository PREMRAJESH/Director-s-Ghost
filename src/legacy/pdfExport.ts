import { jsPDF } from 'jspdf';
import type { Scene } from '../data/mockScene';

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem}s` : `${s}s`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

export async function exportShotListPdf(scene: Scene): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 15;

  // ── Header ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Shot List', margin, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(scene.title, margin, 27);
  doc.text(`${scene.shots.length} shots · ${formatTime(scene.totalDuration)}`, margin, 32);
  doc.text(`Location: ${scene.location} · Time: ${scene.timeOfDay}`, margin, 37);

  // ── Table header ──
  const headers = ['#', 'Type', 'Lens', 'Dur.', 'Camera Note', 'Dialogue'];
  const startY = 44;
  const rowH = 7;
  const colWidths = [8, 16, 20, 10, 70, 56];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  let x = margin;
  headers.forEach((h, i) => {
    doc.text(h, x + 1, startY + 4);
    x += colWidths[i];
  });

  // line under header
  doc.setLineWidth(0.5);
  doc.line(margin, startY + 5, pageW - margin, startY + 5);

  // ── Table rows ──
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  let y = startY + 10;

  for (const shot of scene.shots) {
    if (y > 280) {
      doc.addPage();
      y = margin + 5;
    }

    const row = [
      String(shot.number),
      shot.type,
      shot.lens,
      `${shot.duration}s`,
      shot.cameraNote,
      shot.dialogue || '—',
    ];

    x = margin;
    // Calculate max height needed for this row (camera note may wrap)
    const lineH = 3.5;
    const maxLines = Math.max(
      1,
      ...row.map((text, i) => {
        const w = colWidths[i] - 2;
        const lines = doc.splitTextToSize(text, w);
        return lines.length;
      })
    );
    const rowHeight = Math.max(rowH, maxLines * lineH + 1);

    // Check if we need a new page
    if (y + rowHeight > 285) {
      doc.addPage();
      y = margin + 5;
    }

    row.forEach((text, i) => {
      const lines = doc.splitTextToSize(text, colWidths[i] - 2);
      doc.text(lines, x + 1, y + 3);
      x += colWidths[i];
    });

    y += rowHeight;
    doc.setDrawColor(220);
    doc.setLineWidth(0.1);
    doc.line(margin, y, pageW - margin, y);
  }

  doc.save(`${scene.title.replace(/[^a-zA-Z0-9]/g, '_')}_shot_list.pdf`);
}

export async function exportStoryboardPdf(scene: Scene): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = 297;
  const margin = 12;
  const imgW = pageW - margin * 2;
  const imgH = 120;

  for (let i = 0; i < scene.shots.length; i++) {
    const shot = scene.shots[i];

    if (i > 0) doc.addPage();

    // ── Header bar ──
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(scene.title, margin, margin + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `Shot ${shot.number} · ${shot.type} · ${shot.lens} · ${shot.duration}s`,
      margin,
      margin + 13
    );

    // ── Image ──
    try {
      const img = await loadImage(shot.imageUrl);
      const aspect = img.naturalWidth / img.naturalHeight;
      let drawW = imgW;
      let drawH = imgW / aspect;
      if (drawH > imgH) {
        drawH = imgH;
        drawW = imgH * aspect;
      }
      const imgX = margin + (imgW - drawW) / 2;
      const imgY = margin + 20;

      doc.addImage(img, 'JPEG', imgX, imgY, drawW, drawH, undefined, 'FAST');
    } catch {
      // Draw placeholder rectangle if image fails
      doc.setFillColor(20, 20, 30);
      doc.rect(margin, margin + 20, imgW, imgH, 'F');
      doc.setFontSize(10);
      doc.setTextColor(150, 150, 160);
      doc.text('Image unavailable', pageW / 2, margin + 20 + imgH / 2, { align: 'center' });
      doc.setTextColor(0, 0, 0);
    }

    // ── Info fields below image ──
    const infoY = margin + 20 + imgH + 6;
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('Camera Note:', margin, infoY);
    doc.setFont('helvetica', 'normal');
    const noteLines = doc.splitTextToSize(shot.cameraNote, imgW - 40);
    doc.text(noteLines, margin + 22, infoY);

    let nextY = infoY + Math.max(noteLines.length * 3.5 + 2, 7);
    if (shot.dialogue) {
      doc.setFont('helvetica', 'bold');
      doc.text('Dialogue:', margin, nextY);
      doc.setFont('helvetica', 'normal');
      doc.text(shot.dialogue, margin + 18, nextY);
      nextY += 6;
    }

    // ── Pacing indicator ──
    doc.setFont('helvetica', 'bold');
    doc.text('Pacing:', margin, nextY);
    doc.setFont('helvetica', 'normal');
    const score = shot.pacingScore ?? 0.5;
    const barW = 40;
    const barH = 3;
    doc.setDrawColor(100, 100, 100);
    doc.roundedRect(margin + 14, nextY - 2, barW, barH, 1, 1, 'S');
    doc.setFillColor(
      Math.round(255 * score),
      Math.round(255 * (1 - score)),
      80
    );
    doc.roundedRect(margin + 14, nextY - 2, barW * score, barH, 1, 1, 'F');
    doc.setTextColor(100, 100, 100);
    doc.text(`${Math.round(score * 100)}%`, margin + 14 + barW + 3, nextY);
    doc.setTextColor(0, 0, 0);
  }

  doc.save(`${scene.title.replace(/[^a-zA-Z0-9]/g, '_')}_storyboard.pdf`);
}
