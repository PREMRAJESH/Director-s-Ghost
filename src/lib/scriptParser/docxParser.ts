import mammoth from 'mammoth';
import { unzipSync } from 'fflate';
import { parseTxtScript } from './txtParser';
import { ScriptImportError, type ParsedScriptResult } from './types';

export const MAX_DOCX_ENTRIES = 500;
export const MAX_DOCX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024; // 20 MB total extracted ceiling
export const MAX_DOCX_SINGLE_ENTRY_BYTES = 10 * 1024 * 1024; // 10 MB per entry ceiling
export const MAX_DOCX_COMPRESSION_RATIO = 100;

interface NodeBufferConstructor {
  from: (data: Uint8Array) => unknown;
}

export function isUnsafeZipEntryPath(entryName: string): boolean {
  if (!entryName || entryName.includes('\u0000')) return true;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return true;
  if (/^[a-zA-Z]:/.test(entryName)) return true;
  const segments = entryName.split(/[\\/]/);
  return segments.some((seg) => seg === '..');
}

export function validateDocxArchiveSafety(bytes: Uint8Array): void {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new ScriptImportError(
      'WRONG_FORMAT',
      'Invalid Word (.docx) file: missing ZIP archive signature.'
    );
  }

  let entryCount = 0;
  let declaredTotalBytes = 0;

  try {
    unzipSync(bytes, {
      filter: (file) => {
        entryCount += 1;
        if (entryCount > MAX_DOCX_ENTRIES) {
          throw new ScriptImportError(
            'OVERSIZED_FILE',
            `DOCX archive exceeds the maximum entry count (${MAX_DOCX_ENTRIES}).`
          );
        }
        if (isUnsafeZipEntryPath(file.name)) {
          throw new ScriptImportError(
            'WRONG_FORMAT',
            `DOCX archive contains an unsafe file path: "${file.name.slice(0, 64)}".`
          );
        }
        const origSize = Number(file.originalSize ?? 0);
        const compSize = Number(file.size ?? 0);
        if (origSize > MAX_DOCX_SINGLE_ENTRY_BYTES) {
          throw new ScriptImportError(
            'OVERSIZED_FILE',
            'DOCX archive contains an entry exceeding the 10 MB decompressed limit.'
          );
        }
        declaredTotalBytes += origSize;
        if (declaredTotalBytes > MAX_DOCX_UNCOMPRESSED_BYTES) {
          throw new ScriptImportError(
            'OVERSIZED_FILE',
            'DOCX archive exceeds the 20 MB total decompressed size limit (possible zip bomb).'
          );
        }
        if (compSize > 0 && origSize / compSize > MAX_DOCX_COMPRESSION_RATIO) {
          throw new ScriptImportError(
            'OVERSIZED_FILE',
            'DOCX archive rejected due to excessive compression ratio (possible zip bomb).'
          );
        }
        // Only perform metadata inspection in the pre-flight pass — do not materialize buffers.
        return false;
      },
    });
  } catch (err) {
    if (err instanceof ScriptImportError) throw err;
    throw new ScriptImportError(
      'UNREADABLE_FILE',
      `Unable to validate DOCX ZIP structure: ${err instanceof Error ? err.message : 'corrupted archive'}.`
    );
  }
}

export async function parseDocxScript(
  arrayBuffer: ArrayBuffer,
  fallbackTitle = 'Word Document Import'
): Promise<ParsedScriptResult> {
  const bytes = new Uint8Array(arrayBuffer);
  validateDocxArchiveSafety(bytes);

  let extractedText = '';
  try {
    const nodeBuffer = (
      globalThis as unknown as { Buffer?: NodeBufferConstructor }
    ).Buffer;
    const isNode = typeof window === 'undefined' && nodeBuffer !== undefined;
    const input = isNode
      ? ({ buffer: nodeBuffer.from(bytes) } as Parameters<typeof mammoth.extractRawText>[0])
      : { arrayBuffer };
    const result = await mammoth.extractRawText(input);
    extractedText = result.value ?? '';
  } catch (err) {
    throw new ScriptImportError(
      'UNREADABLE_FILE',
      `Unable to extract text from DOCX file: ${err instanceof Error ? err.message : 'corrupted archive'}.`
    );
  }

  if (extractedText.trim().length === 0) {
    throw new ScriptImportError(
      'EMPTY_FILE',
      'DOCX document contains no readable script text.'
    );
  }

  // Mammoth joins Word paragraphs with \n\n; collapsing single paragraph separators to \n
  // preserves intentional empty paragraphs as blank lines for screenplay dialogue grouping.
  const normalizedText = extractedText
    .replace(/\r\n/g, '\n')
    .replace(/\n\n/g, '\n');

  return parseTxtScript(normalizedText, fallbackTitle, 'docx');
}

