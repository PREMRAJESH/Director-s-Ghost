import type {
  DetectedSceneDraft,
  ParsedScriptElement,
  ScriptParseWarning,
} from './types';

export interface LineWithOffset {
  lineNumber: number;
  rawLine: string; // without line break
  trimmed: string;
  leadingSpaces: number;
  startOffset: number;
  endOffset: number; // excludes lineBreak
  lineBreak: string;
}

/**
 * Splits rawText into 1-indexed lines while recording exact byte/char offsets
 * in rawText regardless of LF, CRLF, or lone CR line endings.
 */
export function splitLinesWithOffsets(rawText: string): LineWithOffset[] {
  const result: LineWithOffset[] = [];
  let lineStart = 0;
  let lineNumber = 1;
  let i = 0;

  while (i < rawText.length) {
    const ch = rawText[i]!;
    if (ch === '\r' || ch === '\n') {
      const lineBreak =
        ch === '\r' && rawText[i + 1] === '\n' ? '\r\n' : ch;
      const rawLine = rawText.slice(lineStart, i);
      const leadingMatch = /^[ \t]*/.exec(rawLine);
      result.push({
        lineNumber,
        rawLine,
        trimmed: rawLine.trim(),
        leadingSpaces: leadingMatch ? leadingMatch[0].replace(/\t/g, '    ').length : 0,
        startOffset: lineStart,
        endOffset: i,
        lineBreak,
      });
      i += lineBreak.length;
      lineStart = i;
      lineNumber += 1;
      continue;
    }
    i += 1;
  }

  const tail = rawText.slice(lineStart);
  const leadingMatch = /^[ \t]*/.exec(tail);
  result.push({
    lineNumber,
    rawLine: tail,
    trimmed: tail.trim(),
    leadingSpaces: leadingMatch ? leadingMatch[0].replace(/\t/g, '    ').length : 0,
    startOffset: lineStart,
    endOffset: rawText.length,
    lineBreak: '',
  });

  return result;
}

export interface SluglineParts {
  slugline: string;
  sceneNumber?: string;
  interiorExterior: 'INT' | 'EXT' | 'INT/EXT';
  locationName: string;
  timeOfDay: string;
  hasStandardPrefix: boolean;
}

const STANDARD_PREFIX_RE = /^(INT\.?\/EXT\.?|I\/E\.?|INT\.|EXT\.|EST\.|INT\b|EXT\b)\s*/i;
const SCENE_NUMBER_TAIL_RE = /\s*#([A-Za-z0-9.-]+)#\s*$/;

export function parseSluglineParts(rawHeading: string): SluglineParts {
  let working = rawHeading.trim();
  if (working.startsWith('.') && !working.startsWith('..')) {
    working = working.slice(1).trim();
  }

  let sceneNumber: string | undefined;
  const numMatch = SCENE_NUMBER_TAIL_RE.exec(working);
  if (numMatch) {
    sceneNumber = numMatch[1];
    working = working.slice(0, numMatch.index).trim();
  }

  const prefixMatch = STANDARD_PREFIX_RE.exec(working);
  const hasStandardPrefix = Boolean(prefixMatch);

  let interiorExterior: 'INT' | 'EXT' | 'INT/EXT' = 'INT';
  let remainder = working;

  if (prefixMatch) {
    const p = prefixMatch[1]!.toUpperCase();
    if (p.includes('/') || p === 'I/E' || p === 'I/E.') {
      interiorExterior = 'INT/EXT';
    } else if (p.startsWith('EXT') || p.startsWith('EST')) {
      interiorExterior = 'EXT';
    } else {
      interiorExterior = 'INT';
    }
    remainder = working.slice(prefixMatch[0].length).trim();
  }

  // Split "LOCATION - TIME OF DAY" or "LOCATION — TIME OF DAY"
  const dashParts = remainder.split(/\s+[-–—]\s+/);
  const timeOfDay =
    dashParts.length > 1
      ? dashParts[dashParts.length - 1]!.trim().toUpperCase()
      : 'DAY';
  const locationRaw =
    dashParts.length > 1
      ? dashParts.slice(0, -1).join(' - ').trim()
      : remainder.trim();

  const locationName = toTitleCaseLocation(locationRaw || 'Unspecified Location');

  return {
    slugline: working.toUpperCase(),
    sceneNumber,
    interiorExterior,
    locationName,
    timeOfDay,
    hasStandardPrefix,
  };
}

function toTitleCaseLocation(input: string): string {
  const cleaned = input.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Unspecified Location';
  return cleaned
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

export interface CharacterCueParts {
  display: string;
  characterName: string;
  extension?: string;
  dualDialogue: boolean;
}

export function parseCharacterCue(rawCue: string): CharacterCueParts {
  let working = rawCue.trim();
  if (working.startsWith('@')) {
    working = working.slice(1).trim();
  }

  let dualDialogue = false;
  if (working.endsWith('^')) {
    dualDialogue = true;
    working = working.slice(0, -1).trim();
  }

  const extMatch = /\(([^)]+)\)\s*$/.exec(working);
  const extension = extMatch ? extMatch[1]!.trim().toUpperCase() : undefined;
  const baseName = extMatch
    ? working.slice(0, extMatch.index).trim()
    : working;

  return {
    display: working,
    characterName: baseName.toUpperCase(),
    extension,
    dualDialogue,
  };
}

const KNOWN_NON_PROP_CAPS = new Set([
  'INT',
  'EXT',
  'DUSK',
  'NIGHT',
  'DAY',
  'DAWN',
  'PRE-DAWN',
  'CONTINUOUS',
  'LATER',
  'CUT TO',
  'FADE IN',
  'FADE OUT',
  'SMASH CUT TO',
  'DISSOLVE TO',
  'THE END',
  'POV',
  'SFX',
  'VO',
  'OS',
]);

const PROP_KEYWORD_RE =
  /\b(matchbook|revolver|gun|pistol|knife|cassette|lantern|flashlight|key|keys|envelope|folder|manifest|clipboard|radio|phone|letter|watch|badge|flask|bottle|notebook|camera|ledger|compass|passport)\b/gi;

export function extractPropsFromElements(
  elements: ParsedScriptElement[],
  castSet: Set<string>
): string[] {
  const props = new Set<string>();

  for (const el of elements) {
    if (el.type !== 'action') continue;

    // 1. All-caps multi-word object callouts in action lines (e.g., "DAMP MATCHBOOK")
    const capsMatches = el.text.match(/\b[A-Z]{3,}(?:\s+[A-Z]{3,}){1,3}\b/g);
    if (capsMatches) {
      for (const candidate of capsMatches) {
        const clean = candidate.trim();
        if (
          !castSet.has(clean) &&
          !KNOWN_NON_PROP_CAPS.has(clean) &&
          !clean.startsWith('INT') &&
          !clean.startsWith('EXT')
        ) {
          props.add(clean);
        }
      }
    }

    // 2. Concrete physical prop nouns mentioned in action lines
    const nounMatches = el.text.match(PROP_KEYWORD_RE);
    if (nounMatches) {
      for (const word of nounMatches) {
        props.add(word.toUpperCase());
      }
    }
  }

  return Array.from(props);
}

export function buildStructureAndWarnings(
  elements: ParsedScriptElement[],
  rawText: string,
  totalLines: number
): {
  title: string;
  detectedScenes: DetectedSceneDraft[];
  detectedCast: string[];
  detectedLocations: string[];
  detectedProps: string[];
  warnings: ScriptParseWarning[];
  pageCount: number;
} {
  let title = '';
  let explicitPageBreaks = 0;

  for (const el of elements) {
    if (el.subType === 'title_page' && /^title:/i.test(el.text)) {
      title = el.text.replace(/^title:\s*/i, '').trim();
    }
    if (el.subType === 'page_break') {
      explicitPageBreaks += 1;
    }
  }

  const detectedScenes: DetectedSceneDraft[] = [];
  const warnings: ScriptParseWarning[] = [];
  const castCounts = new Map<string, number>();

  const headings = elements.filter((e) => e.type === 'scene_heading');

  if (headings.length === 0) {
    warnings.push({
      id: 'warn-no-scenes',
      code: 'no_scenes_detected',
      severity: 'warning',
      message:
        'No scene headings were detected. Review or add scene headings before confirming.',
    });
  }

  // Group elements into scenes based on heading positions
  for (let idx = 0; idx < headings.length; idx += 1) {
    const heading = headings[idx]!;
    const nextHeading = headings[idx + 1];
    const startLine = heading.lineNumber;
    const endLine = nextHeading ? nextHeading.lineNumber - 1 : totalLines;
    const tempId = `parsed-scene-${idx + 1}`;
    const parts = parseSluglineParts(heading.text);
    const sceneNumber = heading.sceneNumber ?? parts.sceneNumber ?? String(idx + 1);

    const sceneElements = elements.filter(
      (e) => e.lineNumber >= startLine && e.lineNumber <= endLine
    );

    for (const se of sceneElements) {
      se.sceneId = tempId;
    }

    const sceneCast = new Set<string>();
    let hasBodyContent = false;
    for (const se of sceneElements) {
      if (se.id === heading.id) continue;
      if (
        se.type === 'action' ||
        se.type === 'dialogue' ||
        se.type === 'character'
      ) {
        hasBodyContent = true;
      }
      if (se.type === 'character') {
        const cueName = se.characterName ?? parseCharacterCue(se.text).characterName;
        if (cueName) {
          sceneCast.add(cueName);
          castCounts.set(cueName, (castCounts.get(cueName) ?? 0) + 1);
        }
      }
    }

    const sceneProps = extractPropsFromElements(sceneElements, new Set(sceneCast));

    if (!parts.hasStandardPrefix) {
      warnings.push({
        id: `warn-heading-${heading.lineNumber}`,
        code: 'heading_without_int_ext',
        severity: 'warning',
        message: `Scene ${sceneNumber} heading "${heading.text}" on line ${heading.lineNumber} has no standard INT./EXT. prefix.`,
        lineNumber: heading.lineNumber,
        sceneTempId: tempId,
      });
    }

    if (!hasBodyContent) {
      warnings.push({
        id: `warn-empty-scene-${tempId}`,
        code: 'empty_scene',
        severity: 'warning',
        message: `Scene ${sceneNumber} ("${parts.slugline}") has no action or dialogue lines.`,
        lineNumber: heading.lineNumber,
        sceneTempId: tempId,
      });
    }

    detectedScenes.push({
      tempId,
      sceneNumber,
      slugline: parts.slugline,
      interiorExterior: parts.interiorExterior,
      locationName: parts.locationName,
      timeOfDay: parts.timeOfDay,
      scriptStartLine: startLine,
      scriptEndLine: Math.max(startLine, endLine),
      characterNames: Array.from(sceneCast),
      props: sceneProps,
      hasStandardPrefix: parts.hasStandardPrefix,
      isEmpty: !hasBodyContent,
    });
  }

  // If no headings existed, still collect cast across orphan elements
  if (headings.length === 0) {
    for (const el of elements) {
      if (el.type === 'character') {
        const cueName = el.characterName ?? parseCharacterCue(el.text).characterName;
        if (cueName) {
          castCounts.set(cueName, (castCounts.get(cueName) ?? 0) + 1);
        }
      }
    }
  }

  // Rule-based element warnings (zero confidence values)
  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i]!;
    if (el.type === 'character') {
      let hasDialogue = false;
      for (let j = i + 1; j < elements.length; j += 1) {
        const next = elements[j]!;
        if (next.type === 'parenthetical') continue;
        if (next.type === 'dialogue') {
          hasDialogue = true;
          break;
        }
        break;
      }
      if (!hasDialogue) {
        warnings.push({
          id: `warn-char-nodial-${el.lineNumber}`,
          code: 'character_without_dialogue',
          severity: 'warning',
          message: `Character cue "${el.text}" on line ${el.lineNumber} has no following dialogue.`,
          lineNumber: el.lineNumber,
          sceneTempId: el.sceneId,
        });
      }
    }

    if (el.type === 'parenthetical') {
      const prev = elements[i - 1];
      if (!prev || (prev.type !== 'character' && prev.type !== 'dialogue' && prev.type !== 'parenthetical')) {
        warnings.push({
          id: `warn-paren-${el.lineNumber}`,
          code: 'orphan_parenthetical',
          severity: 'info',
          message: `Parenthetical "${el.text}" on line ${el.lineNumber} appears outside a dialogue block.`,
          lineNumber: el.lineNumber,
          sceneTempId: el.sceneId,
        });
      }
    }
  }

  const detectedCast = Array.from(castCounts.keys());
  const detectedLocations = Array.from(
    new Set(detectedScenes.map((s) => s.locationName.toUpperCase()))
  );
  const detectedProps = extractPropsFromElements(elements, new Set(detectedCast));

  const nonEmptyLines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
  const pageCount = Math.max(1, explicitPageBreaks + Math.ceil(nonEmptyLines / 42));

  return {
    title,
    detectedScenes,
    detectedCast,
    detectedLocations,
    detectedProps,
    warnings,
    pageCount,
  };
}

/**
 * Re-serializes parsed elements back into their original line/character offsets.
 * Used to verify lossless source positioning across round-trip tests.
 */
export function reserializeElementsToOriginalPositions(
  elements: ParsedScriptElement[],
  rawText: string
): string {
  const chars = Array.from(rawText);
  // Start with whitespace/newline skeleton matching rawText positions
  const buffer = chars.map((ch) => (/\s/.test(ch) ? ch : ' '));

  for (const el of elements) {
    const slice = el.rawSlice;
    for (let k = 0; k < slice.length; k += 1) {
      const pos = el.startOffset + k;
      if (pos < buffer.length) {
        buffer[pos] = slice[k]!;
      }
    }
  }

  return buffer.join('');
}
