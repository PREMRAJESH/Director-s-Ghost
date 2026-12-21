import {
  buildStructureAndWarnings,
  parseCharacterCue,
  parseSluglineParts,
  splitLinesWithOffsets,
} from './lineUtils';
import type { ParsedScriptElement, ParsedScriptResult } from './types';

const TITLE_KEY_RE =
  /^(Title|Credit|Author|Authors|Source|Draft date|Contact|Copyright|Notes):/i;
const SCENE_HEADING_STD_RE = /^(INT\.?\/EXT\.?|I\/E\.?|INT\.|EXT\.|EST\.)(?:\s|$)/i;
const TRANSITION_STD_RE = /^(?:[A-Z0-9\s\-']+TO:|FADE IN:|FADE OUT\.?|IRIS IN:|IRIS OUT\.)$/;

function isUppercaseCharacterCandidate(trimmed: string): boolean {
  if (!trimmed || trimmed.length > 56) return false;
  if (SCENE_HEADING_STD_RE.test(trimmed)) return false;
  if (TRANSITION_STD_RE.test(trimmed)) return false;
  if (/^[.!>=#[/*]/.test(trimmed)) return false;
  if (/\.\s*$/.test(trimmed)) return false;

  const withoutDual = trimmed.endsWith('^') ? trimmed.slice(0, -1).trim() : trimmed;
  // Strip optional extension like (V.O.), (O.S.), (CONT'D) for case checking
  const baseOnly = withoutDual.replace(/\s*\([^)]+\)\s*$/, '').trim();
  if (!baseOnly || !/\p{Lu}/u.test(baseOnly)) return false;
  // Must have no lowercase letters in the base name
  if (/\p{Ll}/u.test(baseOnly)) return false;
  return /^[\p{Lu}0-9][\p{Lu}0-9 .'-]*$/u.test(baseOnly);
}

export function parseFountainScript(
  rawText: string,
  fallbackTitle = 'Untitled Screenplay'
): ParsedScriptResult {
  const lines = splitLinesWithOffsets(rawText);
  const elements: ParsedScriptElement[] = [];

  let i = 0;

  // 1. Title Page block at top of file (before first blank line)
  if (lines.length > 0 && TITLE_KEY_RE.test(lines[0]!.trimmed)) {
    while (i < lines.length && lines[i]!.trimmed.length > 0) {
      const ln = lines[i]!;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'note',
        subType: 'title_page',
        text: ln.trimmed,
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      i += 1;
    }
  }

  let inDialogue = false;
  let activeDualDialogue = false;
  let inBoneyard = false;
  let boneyardStartLine = 0;
  let boneyardStartOffset = 0;

  for (; i < lines.length; i += 1) {
    const ln = lines[i]!;
    const prevBlank = i === 0 || lines[i - 1]!.trimmed.length === 0;
    const nextLine = lines[i + 1];
    const nextBlank = !nextLine || nextLine.trimmed.length === 0;

    // Multi-line boneyard continuation
    if (inBoneyard) {
      const closeIdx = ln.rawLine.indexOf('*/');
      if (closeIdx !== -1) {
        const sliceEnd = ln.startOffset + closeIdx + 2;
        const fullSlice = rawText.slice(boneyardStartOffset, sliceEnd);
        elements.push({
          id: `el-${boneyardStartLine}`,
          type: 'note',
          subType: 'boneyard',
          text: fullSlice.replace(/^\/\*|\*\/$/g, '').trim(),
          rawSlice: fullSlice,
          startOffset: boneyardStartOffset,
          endOffset: sliceEnd,
          lineNumber: boneyardStartLine,
          endLineNumber: ln.lineNumber,
        });
        inBoneyard = false;
      }
      continue;
    }

    // Check boneyard open /* ... */
    const openBoneyardIdx = ln.rawLine.indexOf('/*');
    if (openBoneyardIdx !== -1 && ln.trimmed.startsWith('/*')) {
      const closeBoneyardIdx = ln.rawLine.indexOf('*/', openBoneyardIdx + 2);
      if (closeBoneyardIdx !== -1) {
        elements.push({
          id: `el-${ln.lineNumber}`,
          type: 'note',
          subType: 'boneyard',
          text: ln.trimmed.replace(/^\/\*|\*\/$/g, '').trim(),
          rawSlice: ln.rawLine,
          startOffset: ln.startOffset,
          endOffset: ln.endOffset,
          lineNumber: ln.lineNumber,
          endLineNumber: ln.lineNumber,
        });
      } else {
        inBoneyard = true;
        boneyardStartLine = ln.lineNumber;
        boneyardStartOffset = ln.startOffset;
      }
      inDialogue = false;
      activeDualDialogue = false;
      continue;
    }

    // Blank line (two-space line inside dialogue stays as dialogue break)
    if (ln.trimmed.length === 0) {
      if (inDialogue && ln.rawLine === '  ' && !nextBlank) {
        elements.push({
          id: `el-${ln.lineNumber}`,
          type: 'dialogue',
          text: '',
          rawSlice: ln.rawLine,
          startOffset: ln.startOffset,
          endOffset: ln.endOffset,
          lineNumber: ln.lineNumber,
          endLineNumber: ln.lineNumber,
          dualDialogue: activeDualDialogue,
        });
        continue;
      }
      inDialogue = false;
      activeDualDialogue = false;
      continue;
    }

    // Page break: === or more
    if (/^={3,}$/.test(ln.trimmed)) {
      inDialogue = false;
      activeDualDialogue = false;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'note',
        subType: 'page_break',
        text: '--- PAGE BREAK ---',
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    // Section heading: # Act I
    if (/^#{1,6}\s*\S/.test(ln.trimmed)) {
      inDialogue = false;
      activeDualDialogue = false;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'note',
        subType: 'section',
        text: ln.trimmed,
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    // Synopsis: = beat summary
    if (/^=\s*\S/.test(ln.trimmed)) {
      inDialogue = false;
      activeDualDialogue = false;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'note',
        subType: 'synopsis',
        text: ln.trimmed.replace(/^=\s*/, '').trim(),
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    // Standalone Fountain note [[ ... ]]
    if (/^\[\[.*\]\]$/.test(ln.trimmed)) {
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'note',
        subType: 'note',
        text: ln.trimmed.slice(2, -2).trim(),
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    // Centered text: > text <
    if (/^>.*<$/.test(ln.trimmed)) {
      inDialogue = false;
      activeDualDialogue = false;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'action',
        text: ln.trimmed.slice(1, -1).trim(),
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    // Forced Action: !...
    if (ln.trimmed.startsWith('!')) {
      inDialogue = false;
      activeDualDialogue = false;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'action',
        text: ln.trimmed.slice(1).trim(),
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    // Scene Heading: forced .HEADING or standard INT./EXT./EST.
    const isForcedHeading = ln.trimmed.startsWith('.') && !ln.trimmed.startsWith('..');
    const isStandardHeading = SCENE_HEADING_STD_RE.test(ln.trimmed);
    if (prevBlank && (isForcedHeading || isStandardHeading)) {
      inDialogue = false;
      activeDualDialogue = false;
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

    // Transition: forced > TRANSITION or uppercase ... TO:
    const isForcedTransition = ln.trimmed.startsWith('>') && !ln.trimmed.endsWith('<');
    if (prevBlank && (isForcedTransition || (nextBlank && TRANSITION_STD_RE.test(ln.trimmed)))) {
      inDialogue = false;
      activeDualDialogue = false;
      elements.push({
        id: `el-${ln.lineNumber}`,
        type: 'transition',
        text: isForcedTransition ? ln.trimmed.slice(1).trim() : ln.trimmed,
        rawSlice: ln.rawLine,
        startOffset: ln.startOffset,
        endOffset: ln.endOffset,
        lineNumber: ln.lineNumber,
        endLineNumber: ln.lineNumber,
      });
      continue;
    }

    // Character Cue: @FORCED or uppercase cue followed by non-blank dialogue/parenthetical
    const isForcedChar = ln.trimmed.startsWith('@');
    if (
      !inDialogue &&
      prevBlank &&
      (isForcedChar || (!nextBlank && isUppercaseCharacterCandidate(ln.trimmed)))
    ) {
      const cue = parseCharacterCue(ln.trimmed);
      inDialogue = true;
      activeDualDialogue = cue.dualDialogue;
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

    // Dialogue & Parentheticals inside dialogue block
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
          dualDialogue: activeDualDialogue,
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
          dualDialogue: activeDualDialogue,
        });
      }
      continue;
    }

    // Default: Action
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

  // If unclosed boneyard reached EOF, emit cleanly
  if (inBoneyard) {
    const fullSlice = rawText.slice(boneyardStartOffset);
    elements.push({
      id: `el-${boneyardStartLine}`,
      type: 'note',
      subType: 'boneyard',
      text: fullSlice.replace(/^\/\*/, '').trim(),
      rawSlice: fullSlice,
      startOffset: boneyardStartOffset,
      endOffset: rawText.length,
      lineNumber: boneyardStartLine,
      endLineNumber: lines.length,
    });
  }

  const structured = buildStructureAndWarnings(elements, rawText, lines.length);

  return {
    format: 'fountain',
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
