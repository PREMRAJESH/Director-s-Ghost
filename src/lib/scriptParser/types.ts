import type { Script, ScriptElement } from '../../types/studio';

export const MAX_SCRIPT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB screenplay guard
export const MAX_SCRIPT_PAGES = 300; // Max PDF pages parsed per import
export const MAX_SCRIPT_ELEMENTS = 12_000; // Max parsed screenplay elements

export type ScriptImportFormat = Script['format'];

export type ScriptImportErrorCode =
  | 'EMPTY_FILE'
  | 'OVERSIZED_FILE'
  | 'WRONG_FORMAT'
  | 'UNREADABLE_FILE'
  | 'MALFORMED_FDX'
  | 'SCANNED_PDF';

export class ScriptImportError extends Error {
  readonly code: ScriptImportErrorCode;

  constructor(code: ScriptImportErrorCode, message: string) {
    super(message);
    this.name = 'ScriptImportError';
    this.code = code;
  }
}

export type ScriptElementSubType =
  | 'boneyard'
  | 'section'
  | 'synopsis'
  | 'page_break'
  | 'title_page'
  | 'dual_dialogue'
  | 'note';

export interface ParsedScriptElement extends ScriptElement {
  subType?: ScriptElementSubType;
  rawSlice: string;
  startOffset: number;
  endOffset: number;
  endLineNumber: number;
  sceneNumber?: string;
  characterName?: string;
  characterExtension?: string;
  dualDialogue?: boolean;
}

export type ScriptParseWarningCode =
  | 'character_without_dialogue'
  | 'heading_without_int_ext'
  | 'empty_scene'
  | 'orphan_parenthetical'
  | 'no_scenes_detected';

export interface ScriptParseWarning {
  id: string;
  code: ScriptParseWarningCode;
  severity: 'warning' | 'info';
  message: string;
  lineNumber?: number;
  sceneTempId?: string;
}

export interface DetectedSceneDraft {
  tempId: string;
  sceneNumber: string;
  slugline: string;
  interiorExterior: 'INT' | 'EXT' | 'INT/EXT';
  locationName: string;
  timeOfDay: string;
  scriptStartLine: number;
  scriptEndLine: number;
  characterNames: string[];
  props: string[];
  hasStandardPrefix: boolean;
  isEmpty: boolean;
}

export interface ParsedScriptResult {
  format: ScriptImportFormat;
  title: string;
  rawText: string;
  elements: ParsedScriptElement[];
  detectedScenes: DetectedSceneDraft[];
  detectedCast: string[];
  detectedLocations: string[];
  detectedProps: string[];
  warnings: ScriptParseWarning[];
  pageCount: number;
  totalLines: number;
}
