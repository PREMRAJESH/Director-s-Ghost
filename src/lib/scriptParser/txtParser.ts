import {
  buildStructureAndWarnings,
  parseCharacterCue,
  parseSluglineParts,
  splitLinesWithOffsets,
} from './lineUtils';
import type { ParsedScriptElement, ParsedScriptResult, ScriptImportFormat } from './types';

const STANDARD_HEADING_RE = /^(INT\.?\/EXT\.?|I\/E\.?|INT\.|EXT\.|EST\.|INT\b|EXT\b)\s+/i;
const SCENE_WITH_PREFIX_NUM_RE = /^(\d+[A-Z]?)\s+((?:INT\.?|EXT\.?|INT\/EXT\.?|I\/E\.?)\b.+)$/i;
const TIME_SUFFIX_HEADING_RE = /^([A-Z0-9][A-Z0-9\s,'/.-]{2,45})\s+[-–—]\s+(DAY|NIGHT|DUSK|DAWN|PRE-DAWN|MORNING|EVENING|LATER|CONTINUOUS|MOMENTS LATER|SUNSET|SUNRISE)\s*(?:#[A-Za-z0-9.-]+#)?$/;
const TRANSITION_RE = /^(?:[A-Z0-9\s\-']+TO:|FADE IN:|FADE OUT\.?|CUT TO BLACK\.?)$/;

function isTxtCharacterCandidate(trimmed: string, leadingSpaces: number): boolean {
  if (!trimmed || trimmed.length > 48) return false;
  if (STANDARD_HEADING_RE.test(trimmed)) return false;
  if (TIME_SUFFIX_HEADING_RE.test(trimmed)) return false;
  if (TRANSITION_RE.test(trimmed)) return false;
  if (/^\(.*\)$/.test(trimmed)) return false;
  if (/\.\s*$/.test(trimmed)) return false;

  const base = trimmed
    .replace(/\^$/, '')
    .replace(/\s*\([^)]+\)\s*$/, '')
    .trim();
  if (!base || !/\p{Lu}/u.test(base) || /\p{Ll}/u.test(base)) return false;
  if (!/^[\p{Lu}0-9][\p{Lu}0-9 .'-]*$/u.test(base)) return false;

  // Indented cues or short uppercase character names (<= 3 words)
  const wordCount = base.split(/\s+/).length;
  return leadingSpaces >= 12 || wordCount <= 3;
}

export function parseTxtScript(
  rawText: string,
  fallbackTitle = 'Imported Script',
  format: ScriptImportFormat = 'txt'
): ParsedScriptResult {
  const lines = splitLinesWithOffsets(rawText);
  const elements: ParsedScriptElement[] = [];

  let inDialogue = false;
  let activeDual = false;

  for (let i = 0; i < lines.length; i += 1) {
    const ln = lines[i]!;
    const prevBlank = i === 0 || lines[i - 1]!.trimmed.length === 0;
    const nextLine = lines[i + 1];
    const nextBlank = !nextLine || nextLine.trimmed.length === 0;

    if (ln.trimmed.length === 0) {
      inDialogue = false;
      activeDual = false;
      continue;
    }

    // Check numbered scene heading like "1 INT. HOUSE - NIGHT"
    const numberedMatch = SCENE_WITH_PREFIX_NUM_RE.exec(ln.trimmed);
    if (numberedMatch) {
      inDialogue = false;
      activeDual = false;
      const parts = parseSluglineParts(numberedMatch[2]!);
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'scene_heading',
        text: parts.slugline,
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
        sceneNumber: numberedMatch[1],
      });
      continue;
    }

    // Standard scene heading OR messy uppercase "LOCATION - NIGHT" heading without INT/EXT
    if (
      STANDARD_HEADING_RE.test(ln.trimmed) ||
      (prevBlank && TIME_SUFFIX_HEADING_RE.test(ln.trimmed))
    ) {
      inDialogue = false;
      activeDual = false;
      const parts = parseSluglineParts(ln.trimmed);
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'scene_heading',
        text: parts.slugline,
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
        sceneNumber: parts.sceneNumber,
      });
      continue;
    }

    // Transition
    if (
      (prevBlank && nextBlank && TRANSITION_RE.test(ln.trimmed)) ||
      (ln.leadingSpaces >= 34 && TRANSITION_RE.test(ln.trimmed))
    ) {
      inDialogue = false;
      activeDual = false;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'transition',
        text: ln.trimmed,
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    // Character cue: either indented cue (even with no dialogue, so rule warning flags it)
    // OR flush-left uppercase cue followed by non-blank dialogue/parenthetical
    const isCueCandidate = isTxtCharacterCandidate(ln.trimmed, ln.leadingSpaces);
    if (
      !inDialogue &&
      prevBlank &&
      isCueCandidate &&
      (ln.leadingSpaces >= 12 || !nextBlank)
    ) {
      const cue = parseCharacterCue(ln.trimmed);
      inDialogue = true;
      activeDual = cue.dualDialogue;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'character',
        subType: cue.dualDialogue ? 'dual_dialogue' : undefined,
        text: cue.display,
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
        characterName: cue.characterName,
        characterExtension: cue.extension,
        dualDialogue: cue.dualDialogue,
      });
      continue;
    }

    if (inDialogue) {
      if (/^\(.*\)$/.test(ln.trimmed)) {
        elements.push({
          id: `el-${ln.lineNumber}`,
          type: 'parenthetical',
          text: ln.trimmed,
          rawSlice: ln.rawLine,
          startOffset: ln.startOffset,
          endOffset: ln.endOffset,
          lineNumber: ln.lineNumber,
          endLineNumber: ln.lineNumber,
          dualDialogue: activeDual,
        });
      } else {
        elements.push({
          id: `el-${ln.lineNumber}`,
          type: 'dialogue',
          text: ln.trimmed,
          rawSlice: ln.rawLine,
          startOffset: ln.startOffset,
          endOffset: ln.endOffset,
          lineNumber: ln.lineNumber,
          endLineNumber: ln.lineNumber,
          dualDialogue: activeDual,
        });
      }
      continue;
    }

    // Orphan parenthetical outside dialogue
    if (/^\([^)]{1,60}\)$/.test(ln.trimmed)) {
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'parenthetical',
        text: ln.trimmed,
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    elements.push({
      id: `el-${ln.lineNumber}`,
      type: 'action',
      text: ln.trimmed,
      rawSlice: ln.rawLine,
      startOffset: ln.startOffset,
      endOffset: ln.endOffset,
      lineNumber: ln.lineNumber,
      endLineNumber: ln.lineNumber,
    });
  }

  const structured = buildStructureAndWarnings(elements, rawText, lines.length);

  return {
    format,
    title: structured.title || fallbackTitle,
    rawText,
    elements,
    detectedScenes: structured.detectedScenes,
    detectedCast: structured.detectedCast,
    detectedLocations: structured.detectedLocations,
    detectedProps: structured.detectedProps,
    warnings: structured.warnings,
    pageCount: structured.pageCount,
    totalLines: lines.length,
  };
}
