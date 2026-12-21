import mammoth from 'mammoth';
import { parseTxtScript } from './txtParser';
import { ScriptImportError, type ParsedScriptResult } from './types';

interface NodeBufferConstructor {
  from: (data: Uint8Array) => unknown;
}

export async function parseDocxScript(
  arrayBuffer: ArrayBuffer,
  fallbackTitle = 'Word Document Import'
): Promise<ParsedScriptResult> {
  const bytes = new Uint8Array(arrayBuffer);
  // DOCX files are ZIP archives starting with PK (0x50 0x4B)
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new ScriptImportError(
      'WRONG_FORMAT',
      'Invalid Word (.docx) file: missing ZIP archive signature.'
    );
  }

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
