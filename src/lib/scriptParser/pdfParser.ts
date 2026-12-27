import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { parseTxtScript } from './txtParser';
import {
  MAX_SCRIPT_PAGES,
  ScriptImportError,
  type ParsedScriptResult,
} from './types';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

interface PositionedSpan {
  str: string;
  x: number;
  y: number;
  width: number;
}

interface VisualLine {
  y: number;
  minX: number;
  text: string;
}

function isTextItem(item: unknown): item is { str: string; transform: number[]; width?: number } {
  return (
    typeof item === 'object' &&
    item !== null &&
    'str' in item &&
    'transform' in item &&
    Array.isArray((item as { transform: unknown }).transform)
  );
}

function isLikelyPageHeaderNumber(text: string, minX: number, baseLeft: number): boolean {
  if (/^\d{1,3}\.?$/.test(text.trim()) && minX - baseLeft > 260) {
    return true;
  }
  return false;
}

export async function parsePdfScript(
  arrayBuffer: ArrayBuffer,
  fallbackTitle = 'PDF Script Import'
): Promise<ParsedScriptResult> {
  const bytes = new Uint8Array(arrayBuffer);
  // Check %PDF- magic header within first 1024 bytes
  const headerSlice = new TextDecoder('ascii').decode(bytes.slice(0, Math.min(1024, bytes.length)));
  if (!headerSlice.includes('%PDF-')) {
    throw new ScriptImportError(
      'WRONG_FORMAT',
      'Invalid PDF file: missing %PDF- header signature.'
    );
  }

  let pdf: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
  try {
    const docOptions = {
      data: bytes,
      useSystemFonts: true,
      isEvalSupported: false,
      verbosity: 0,
    } as Parameters<typeof pdfjsLib.getDocument>[0];
    const loadingTask = pdfjsLib.getDocument(docOptions);
    pdf = await loadingTask.promise;
  } catch (err) {
    throw new ScriptImportError(
      'UNREADABLE_FILE',
      `Unable to read PDF document: ${err instanceof Error ? err.message : 'corrupted PDF structure'}.`
    );
  }

  const allPagesLines: VisualLine[][] = [];
  let totalVisibleChars = 0;

  try {
    if (pdf.numPages > MAX_SCRIPT_PAGES) {
      throw new ScriptImportError(
        'OVERSIZED_FILE',
        `PDF contains ${pdf.numPages} pages, exceeding the ${MAX_SCRIPT_PAGES}-page screenplay import limit.`
      );
    }

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();

      const spans: PositionedSpan[] = [];
      for (const item of content.items) {
        if (!isTextItem(item)) continue;
        if (!item.str || item.str.trim().length === 0) continue;
        const x = Number(item.transform[4] ?? 0);
        const y = Number(item.transform[5] ?? 0);
        const width = Number(item.width ?? item.str.length * 5.5);
        spans.push({ str: item.str, x, y, width });
        totalVisibleChars += item.str.replace(/\s+/g, '').length;
      }

      // Group spans into visual lines by baseline Y (descending = top to bottom)
      spans.sort((a, b) => {
        if (Math.abs(a.y - b.y) > 3.5) return b.y - a.y;
        return a.x - b.x;
      });

      const lines: VisualLine[] = [];
      let currentGroup: PositionedSpan[] = [];
      let currentY = 0;

      const flushGroup = () => {
        if (currentGroup.length === 0) return;
        currentGroup.sort((a, b) => a.x - b.x);
        let joined = '';
        let prevEnd = currentGroup[0]!.x;
        for (let idx = 0; idx < currentGroup.length; idx += 1) {
          const sp = currentGroup[idx]!;
          if (idx > 0) {
            const gap = sp.x - prevEnd;
            if (gap > 2.0 && !joined.endsWith(' ') && !sp.str.startsWith(' ')) {
              joined += ' ';
            }
          }
          joined += sp.str;
          prevEnd = sp.x + sp.width;
        }
        const trimmed = joined.trim();
        if (trimmed.length > 0) {
          lines.push({
            y: currentY,
            minX: currentGroup[0]!.x,
            text: trimmed,
          });
        }
        currentGroup = [];
      };

      for (const sp of spans) {
        if (currentGroup.length === 0) {
          currentGroup = [sp];
          currentY = sp.y;
        } else if (Math.abs(sp.y - currentY) <= 3.5) {
          currentGroup.push(sp);
        } else {
          flushGroup();
          currentGroup = [sp];
          currentY = sp.y;
        }
      }
      flushGroup();

      allPagesLines.push(lines);
    }
  } finally {
    const destroyable = pdf as { destroy?: () => Promise<void> };
    if (typeof destroyable.destroy === 'function') {
      await destroyable.destroy().catch(() => {});
    }
  }

  if (totalVisibleChars < 15) {
    throw new ScriptImportError(
      'SCANNED_PDF',
      'Scanned or image-only PDF detected: no selectable text layer was found. Export a text-layer PDF, Fountain, or FDX script instead.'
    );
  }

  // Estimate left screenplay margin from non-centered lines
  const xSamples = allPagesLines
    .flat()
    .map((l) => l.minX)
    .sort((a, b) => a - b);
  const baseLeftMargin =
    xSamples.length > 0 ? xSamples[Math.floor(xSamples.length * 0.1)]! : 72;

  const reconstructedLines: string[] = [];

  for (let pIdx = 0; pIdx < allPagesLines.length; pIdx += 1) {
    const pageLines = allPagesLines[pIdx]!;
    if (pIdx > 0 && reconstructedLines.length > 0 && reconstructedLines[reconstructedLines.length - 1] !== '') {
      reconstructedLines.push('');
    }

    let prevY: number | null = null;
    for (const ln of pageLines) {
      if (isLikelyPageHeaderNumber(ln.text, ln.minX, baseLeftMargin)) {
        continue;
      }
      if (prevY !== null && prevY - ln.y > 16) {
        if (reconstructedLines[reconstructedLines.length - 1] !== '') {
          reconstructedLines.push('');
        }
      }

      const deltaX = ln.minX - baseLeftMargin;
      let prefix = '';
      if (deltaX >= 115) {
        prefix = '                    '; // 20 spaces -> centered character / transition
      } else if (deltaX >= 75) {
        prefix = '          '; // 10 spaces -> parenthetical
      } else if (deltaX >= 36) {
        prefix = '    '; // 4 spaces -> dialogue
      }

      reconstructedLines.push(`${prefix}${ln.text}`);
      prevY = ln.y;
    }
  }

  const rawText = reconstructedLines.join('\n');
  return parseTxtScript(rawText, fallbackTitle, 'pdf');
}
