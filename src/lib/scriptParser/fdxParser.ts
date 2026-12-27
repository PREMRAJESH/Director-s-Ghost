import {
  buildStructureAndWarnings,
  parseCharacterCue,
  parseSluglineParts,
} from './lineUtils';
import {
  MAX_SCRIPT_ELEMENTS,
  ScriptImportError,
  type ParsedScriptElement,
  type ParsedScriptResult,
} from './types';

function safeCodePoint(num: number): string {
  if (!Number.isInteger(num) || num < 0x09 || num > 0x10ffff) return '';
  if (num >= 0xd800 && num <= 0xdfff) return ''; // Reject UTF-16 surrogates
  if (num < 0x20 && num !== 0x09 && num !== 0x0a && num !== 0x0d) return '';
  return String.fromCodePoint(num);
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]{1,8});/g, (_, hex: string) =>
      safeCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d{1,10});/g, (_, dec: string) =>
      safeCodePoint(parseInt(dec, 10))
    )
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function getAttr(attrString: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = re.exec(attrString);
  if (!match) return undefined;
  return decodeXmlEntities(match[1] ?? match[2] ?? '');
}

interface ExtractedParagraph {
  typeAttr: string;
  numberAttr?: string;
  text: string;
  dualDialogue: boolean;
}

function extractParagraphsFromFdxXml(xml: string): ExtractedParagraph[] {
  const trimmed = xml.trim();
  if (!trimmed.startsWith('<')) {
    throw new ScriptImportError(
      'MALFORMED_FDX',
      'Invalid Final Draft (.fdx) file: content is not valid XML.'
    );
  }

  if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(trimmed)) {
    throw new ScriptImportError(
      'MALFORMED_FDX',
      'Rejected unsafe Final Draft (.fdx) XML: DTD and external entity declarations are not permitted.'
    );
  }

  const fdStart = /<FinalDraft\b[^>]*>/i.exec(trimmed);
  const fdEnd = /<\/FinalDraft\s*>/i.exec(trimmed);
  if (!fdStart || !fdEnd || fdEnd.index < fdStart.index) {
    throw new ScriptImportError(
      'MALFORMED_FDX',
      'Malformed Final Draft (.fdx) XML: missing or unclosed <FinalDraft> root element.'
    );
  }

  const contentMatch = /<Content\b[^>]*>([\s\S]*?)<\/Content\s*>/i.exec(trimmed);
  if (!contentMatch) {
    throw new ScriptImportError(
      'MALFORMED_FDX',
      'Malformed Final Draft (.fdx) XML: missing <Content> block.'
    );
  }

  const contentInner = contentMatch[1]!;

  // Ensure Paragraph tags are balanced (catches truncated/unclosed XML)
  const openCount = (contentInner.match(/<Paragraph\b(?![^>]*\/>)/gi) ?? []).length;
  const closeCount = (contentInner.match(/<\/Paragraph\s*>/gi) ?? []).length;
  if (openCount !== closeCount) {
    throw new ScriptImportError(
      'MALFORMED_FDX',
      `Malformed Final Draft (.fdx) XML: mismatched <Paragraph> tags (${openCount} opened, ${closeCount} closed).`
    );
  }

  const paragraphs: ExtractedParagraph[] = [];

  // Handle DualDialogue blocks and top-level Paragraphs in document order
  const tokenRe =
    /<DualDialogue\b[^>]*>([\s\S]*?)<\/DualDialogue\s*>|<Paragraph\b([^>]*)>([\s\S]*?)<\/Paragraph\s*>/gi;

  const extractSingleParagraph = (
    attrs: string,
    body: string,
    dualDialogue: boolean
  ): ExtractedParagraph | null => {
    const typeAttr = getAttr(attrs, 'Type') ?? 'Action';
    const numberAttr = getAttr(attrs, 'Number');
    const textParts: string[] = [];
    const textRe = /<Text\b[^>]*>([\s\S]*?)<\/Text\s*>/gi;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = textRe.exec(body)) !== null) {
      const cleaned = decodeXmlEntities(tMatch[1]!.replace(/<[^>]+>/g, ''));
      textParts.push(cleaned);
    }
    const text = textParts.join('').replace(/\r?\n/g, ' ').trim();
    if (!text) return null;
    return { typeAttr, numberAttr, text, dualDialogue };
  };

  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(contentInner)) !== null) {
    if (match[1] !== undefined) {
      const dualBody = match[1];
      const innerRe = /<Paragraph\b([^>]*)>([\s\S]*?)<\/Paragraph\s*>/gi;
      let innerMatch: RegExpExecArray | null;
      while ((innerMatch = innerRe.exec(dualBody)) !== null) {
        const p = extractSingleParagraph(innerMatch[1]!, innerMatch[2]!, true);
        if (p) {
          paragraphs.push(p);
          if (paragraphs.length > MAX_SCRIPT_ELEMENTS) {
            throw new ScriptImportError(
              'OVERSIZED_FILE',
              `Final Draft (.fdx) file exceeds the ${MAX_SCRIPT_ELEMENTS} element limit.`
            );
          }
        }
      }
    } else {
      const p = extractSingleParagraph(match[2] ?? '', match[3] ?? '', false);
      if (p) {
        paragraphs.push(p);
        if (paragraphs.length > MAX_SCRIPT_ELEMENTS) {
          throw new ScriptImportError(
            'OVERSIZED_FILE',
            `Final Draft (.fdx) file exceeds the ${MAX_SCRIPT_ELEMENTS} element limit.`
          );
        }
      }
    }
  }

  if (paragraphs.length === 0) {
    throw new ScriptImportError(
      'MALFORMED_FDX',
      'Final Draft (.fdx) XML parsed, but <Content> contains no readable <Paragraph> text elements.'
    );
  }

  return paragraphs;
}

function mapFdxParagraphType(
  fdxType: string
): ParsedScriptElement['type'] {
  switch (fdxType.trim().toLowerCase()) {
    case 'scene heading':
      return 'scene_heading';
    case 'character':
      return 'character';
    case 'dialogue':
    case 'lyrics':
      return 'dialogue';
    case 'parenthetical':
      return 'parenthetical';
    case 'transition':
      return 'transition';
    case 'new act':
    case 'end of act':
      return 'note';
    default:
      return 'action';
  }
}

export function parseFdxScript(
  xmlText: string,
  fallbackTitle = 'Final Draft Import'
): ParsedScriptResult {
  const paragraphs = extractParagraphsFromFdxXml(xmlText);

  // Build deterministic screenplay rawText lines with exact offsets
  const rawLines: string[] = [];
  const lineMeta: Array<{
    paragraph: ExtractedParagraph;
    mappedType: ParsedScriptElement['type'];
    renderedLine: string;
    lineNumber: number;
  }> = [];

  for (let idx = 0; idx < paragraphs.length; idx += 1) {
    const p = paragraphs[idx]!;
    const mappedType = mapFdxParagraphType(p.typeAttr);

    // Insert clean screenplay blank line separation before headings, actions, characters, transitions
    const prevType = idx > 0 ? mapFdxParagraphType(paragraphs[idx - 1]!.typeAttr) : null;
    if (
      idx > 0 &&
      (mappedType === 'scene_heading' ||
        mappedType === 'action' ||
        mappedType === 'transition' ||
        (mappedType === 'character' && prevType !== null))
    ) {
      rawLines.push('');
    }

    let renderedLine = p.text;
    if (mappedType === 'scene_heading' && p.numberAttr) {
      renderedLine = `${p.text} #${p.numberAttr}#`;
    } else if (mappedType === 'character' && p.dualDialogue && !p.text.endsWith('^')) {
      renderedLine = `${p.text} ^`;
    }

    rawLines.push(renderedLine);
    lineMeta.push({
      paragraph: p,
      mappedType,
      renderedLine,
      lineNumber: rawLines.length,
    });
  }

  const rawText = rawLines.join('\n');

  // Compute exact byte offsets for each rendered line
  const lineStartOffsets: number[] = [];
  let cursor = 0;
  for (const l of rawLines) {
    lineStartOffsets.push(cursor);
    cursor += l.length + 1;
  }

  const elements: ParsedScriptElement[] = lineMeta.map((item) => {
    const startOffset = lineStartOffsets[item.lineNumber - 1]!;
    const endOffset = startOffset + item.renderedLine.length;

    if (item.mappedType === 'scene_heading') {
      const parts = parseSluglineParts(item.renderedLine);
      return {
        id: `el-${item.lineNumber}`,
        type: 'scene_heading',
        text: parts.slugline,
        rawSlice: item.renderedLine,
        startOffset,
        endOffset,
        lineNumber: item.lineNumber,
        endLineNumber: item.lineNumber,
        sceneNumber: item.paragraph.numberAttr ?? parts.sceneNumber,
      };
    }

    if (item.mappedType === 'character') {
      const cue = parseCharacterCue(item.renderedLine);
      return {
        id: `el-${item.lineNumber}`,
        type: 'character',
        subType: cue.dualDialogue ? 'dual_dialogue' : undefined,
        text: cue.display,
        rawSlice: item.renderedLine,
        startOffset,
        endOffset,
        lineNumber: item.lineNumber,
        endLineNumber: item.lineNumber,
        characterName: cue.characterName,
        characterExtension: cue.extension,
        dualDialogue: cue.dualDialogue,
      };
    }

    return {
      id: `el-${item.lineNumber}`,
      type: item.mappedType,
      text: item.paragraph.text,
      rawSlice: item.renderedLine,
      startOffset,
      endOffset,
      lineNumber: item.lineNumber,
      endLineNumber: item.lineNumber,
      dualDialogue: item.paragraph.dualDialogue || undefined,
    };
  });

  const structured = buildStructureAndWarnings(elements, rawText, rawLines.length);

  return {
    format: 'fdx',
    title: structured.title || fallbackTitle,
    rawText,
    elements,
    detectedScenes: structured.detectedScenes,
    detectedCast: structured.detectedCast,
    detectedLocations: structured.detectedLocations,
    detectedProps: structured.detectedProps,
    warnings: structured.warnings,
    pageCount: structured.pageCount,
    totalLines: rawLines.length,
  };
}
