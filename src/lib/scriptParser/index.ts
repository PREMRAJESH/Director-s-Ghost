import { parseFountainScript } from './fountainParser';
import { parseFdxScript } from './fdxParser';
import { parseTxtScript } from './txtParser';
import { parsePdfScript } from './pdfParser';
import { parseDocxScript } from './docxParser';
import {
  MAX_SCRIPT_ELEMENTS,
  MAX_SCRIPT_FILE_BYTES,
  ScriptImportError,
  type ParsedScriptResult,
  type ScriptImportFormat,
} from './types';

export * from './types';
export {
  splitLinesWithOffsets,
  parseSluglineParts,
  parseCharacterCue,
  reserializeElementsToOriginalPositions,
} from './lineUtils';
export { parseFountainScript } from './fountainParser';
export { parseFdxScript } from './fdxParser';
export { parseTxtScript } from './txtParser';
export { parsePdfScript } from './pdfParser';
export { parseDocxScript } from './docxParser';

export interface ScriptFileLike {
  name: string;
  size: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

const EXTENSION_FORMAT_MAP: Record<string, ScriptImportFormat> = {
  fountain: 'fountain',
  spmd: 'fountain',
  fdx: 'fdx',
  txt: 'txt',
  text: 'txt',
  pdf: 'pdf',
  docx: 'docx',
};

export function inferFormatFromFileName(fileName: string): ScriptImportFormat | null {
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx === -1) return null;
  const ext = fileName.slice(dotIdx + 1).toLowerCase().trim();
  return EXTENSION_FORMAT_MAP[ext] ?? null;
}

function stripExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx > 0 ? fileName.slice(0, idx) : fileName;
}

export function parseScriptText(
  rawText: string,
  format: 'fountain' | 'fdx' | 'txt',
  fallbackTitle = 'Imported Screenplay'
): ParsedScriptResult {
  const byteLength = new TextEncoder().encode(rawText).byteLength;
  if (byteLength > MAX_SCRIPT_FILE_BYTES) {
    const mb = (byteLength / (1024 * 1024)).toFixed(2);
    throw new ScriptImportError(
      'OVERSIZED_FILE',
      `Screenplay text exceeds the 5.0 MB limit (${mb} MB). Split into acts or reduce file size.`
    );
  }

  if (rawText.trim().length === 0) {
    throw new ScriptImportError(
      'EMPTY_FILE',
      'Script input is empty. Paste screenplay lines or select a non-empty file.'
    );
  }

  const result =
    format === 'fdx'
      ? parseFdxScript(rawText, fallbackTitle)
      : format === 'txt'
        ? parseTxtScript(rawText, fallbackTitle, 'txt')
        : parseFountainScript(rawText, fallbackTitle);

  if (result.elements.length > MAX_SCRIPT_ELEMENTS) {
    throw new ScriptImportError(
      'OVERSIZED_FILE',
      `Screenplay contains ${result.elements.length} elements, exceeding the ${MAX_SCRIPT_ELEMENTS} element limit.`
    );
  }
  return result;
}

export async function parseScriptFile(
  file: ScriptFileLike,
  formatOverride?: ScriptImportFormat
): Promise<ParsedScriptResult> {
  if (file.size === 0) {
    throw new ScriptImportError(
      'EMPTY_FILE',
      `"${file.name}" is empty (0 bytes). Choose a screenplay file with content.`
    );
  }

  if (file.size > MAX_SCRIPT_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(2);
    throw new ScriptImportError(
      'OVERSIZED_FILE',
      `"${file.name}" is ${mb} MB, which exceeds the 5.0 MB screenplay import limit.`
    );
  }

  const inferred = inferFormatFromFileName(file.name);
  const format = inferred ?? formatOverride;
  if (!format) {
    throw new ScriptImportError(
      'WRONG_FORMAT',
      `Unsupported file format for "${file.name}". Supported formats: .fountain, .fdx, .txt, .pdf, .docx.`
    );
  }

  if (inferred && formatOverride && inferred !== formatOverride) {
    throw new ScriptImportError(
      'WRONG_FORMAT',
      `File extension of "${file.name}" (.${inferred}) does not match selected parser (${formatOverride.toUpperCase()}).`
    );
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch (err) {
    throw new ScriptImportError(
      'UNREADABLE_FILE',
      `Failed to read "${file.name}": ${err instanceof Error ? err.message : 'file read error'}.`
    );
  }

  if (buffer.byteLength === 0) {
    throw new ScriptImportError(
      'EMPTY_FILE',
      `"${file.name}" contains 0 readable bytes.`
    );
  }

  if (buffer.byteLength > MAX_SCRIPT_FILE_BYTES) {
    const mb = (buffer.byteLength / (1024 * 1024)).toFixed(2);
    throw new ScriptImportError(
      'OVERSIZED_FILE',
      `"${file.name}" is ${mb} MB, which exceeds the 5.0 MB screenplay import limit.`
    );
  }

  const fallbackTitle = stripExtension(file.name) || 'Imported Screenplay';

  if (format === 'pdf') {
    const res = await parsePdfScript(buffer, fallbackTitle);
    if (res.elements.length > MAX_SCRIPT_ELEMENTS) {
      throw new ScriptImportError(
        'OVERSIZED_FILE',
        `PDF contains ${res.elements.length} elements, exceeding the ${MAX_SCRIPT_ELEMENTS} element limit.`
      );
    }
    return res;
  }
  if (format === 'docx') {
    const res = await parseDocxScript(buffer, fallbackTitle);
    if (res.elements.length > MAX_SCRIPT_ELEMENTS) {
      throw new ScriptImportError(
        'OVERSIZED_FILE',
        `DOCX contains ${res.elements.length} elements, exceeding the ${MAX_SCRIPT_ELEMENTS} element limit.`
      );
    }
    return res;
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  } catch {
    throw new ScriptImportError(
      'UNREADABLE_FILE',
      `Unable to decode "${file.name}" as UTF-8 text.`
    );
  }

  // Strip UTF-8 BOM only if needed? Keep rawText byte-for-byte if no BOM, or check binary null bytes
  if (text.includes('\u0000')) {
    throw new ScriptImportError(
      'WRONG_FORMAT',
      `"${file.name}" appears to contain binary data rather than a ${format.toUpperCase()} screenplay.`
    );
  }

  return parseScriptText(text, format, fallbackTitle);
}
