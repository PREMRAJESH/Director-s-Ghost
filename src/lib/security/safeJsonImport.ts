import { z } from 'zod';
import type { ImportedSnapshot, StudioDatabase } from '../../types/studio';

export const MAX_JSON_IMPORT_BYTES = 15 * 1024 * 1024; // 15 MB ceiling
export const MAX_STRING_LEN = 200_000;
export const MAX_SHORT_STRING_LEN = 2_000;
export const MAX_ID_LEN = 160;
export const MAX_ARRAY_LEN = 2_000;
export const MAX_PROJECTS_COUNT = 50;

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Parses JSON text while rejecting any object containing prototype-pollution keys
 * (`__proto__`, `constructor`, `prototype`) and enforcing a byte-size ceiling.
 */
export function parseSafeJson(rawText: string, maxBytes = MAX_JSON_IMPORT_BYTES): unknown {
  const byteLen = new TextEncoder().encode(rawText).byteLength;
  if (byteLen === 0) {
    throw new Error('JSON input is empty.');
  }
  if (byteLen > maxBytes) {
    throw new Error(
      `JSON file (${(byteLen / (1024 * 1024)).toFixed(2)} MB) exceeds the ${(maxBytes / (1024 * 1024)).toFixed(1)} MB import limit.`
    );
  }

  let foundDangerousKey: string | null = null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText, (key, value: unknown) => {
      if (DANGEROUS_KEYS.has(key)) {
        foundDangerousKey = key;
      }
      return value;
    });
  } catch (err) {
    throw new Error(
      `Invalid JSON file: ${err instanceof Error ? err.message : 'malformed JSON syntax'}`
    );
  }

  if (foundDangerousKey) {
    throw new Error(`Rejected unsafe JSON containing forbidden key "${foundDangerousKey}".`);
  }

  assertNoDangerousKeys(parsed);
  return parsed;
}

export function assertNoDangerousKeys(value: unknown, depth = 0): void {
  if (depth > 32) {
    throw new Error('Rejected JSON: nesting depth exceeds maximum allowed limit (32).');
  }
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoDangerousKeys(value[i], depth + 1);
    }
    return;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new Error('Rejected JSON: unexpected object prototype.');
  }
  for (const key of Object.keys(value)) {
    if (DANGEROUS_KEYS.has(key)) {
      throw new Error(`Rejected unsafe JSON containing forbidden key "${key}".`);
    }
    assertNoDangerousKeys((value as Record<string, unknown>)[key], depth + 1);
  }
}

const BoundedId = z.string().min(1).max(MAX_ID_LEN);
const BoundedShortStr = z.string().max(MAX_SHORT_STRING_LEN);
const BoundedLongStr = z.string().max(MAX_STRING_LEN);

const RoleSchema = z.enum([
  'Owner',
  'Director',
  'Cinematographer',
  'Producer',
  'Reviewer',
  'Viewer',
]);

const ShotStatusSchema = z.enum(['draft', 'in_review', 'approved', 'locked']);

const FrameVersionSchema = z.object({
  id: BoundedId,
  frameId: BoundedId,
  versionNumber: z.number().int().min(1).max(10_000),
  assetId: BoundedShortStr,
  note: BoundedShortStr,
  modelName: BoundedShortStr,
  promptVersion: BoundedShortStr,
  createdAt: BoundedShortStr,
  createdBy: BoundedShortStr,
}).strict();

const ShotSchema = z.object({
  id: BoundedId,
  projectId: BoundedId,
  sceneId: BoundedId,
  order: z.number().int().min(0).max(100_000),
  shotCode: BoundedShortStr,
  type: z.enum(['WIDE', 'MS', 'CU', 'ECU', 'OTS', 'INSERT', 'TWO-SHOT', 'POV']),
  lens: BoundedShortStr,
  aperture: BoundedShortStr,
  movement: z.enum(['STATIC', 'PAN', 'TILT', 'DOLLY', 'HANDHELD', 'CRANE', 'TRACK']),
  duration: z.number().min(0.1).max(600),
  scriptPassage: BoundedLongStr,
  dialogue: BoundedLongStr,
  cameraNote: BoundedLongStr,
  compositionBlocking: BoundedLongStr,
  lightingNote: BoundedLongStr,
  performanceNote: BoundedLongStr.optional(),
  aiRationale: BoundedLongStr.optional(),
  aiSuggested: z.boolean().optional(),
  beatId: BoundedId.optional(),
  pacingScore: z.number().optional(),
  locationId: BoundedShortStr.optional(),
  characterIds: z.array(BoundedId).max(100),
  propIds: z.array(BoundedId).max(100),
  status: ShotStatusSchema,
  needsDirectorReview: z.boolean(),
  reviewReason: BoundedShortStr.optional(),
  affectedByReferenceChange: z.boolean().optional(),
  approvalInvalidatedReason: BoundedShortStr.optional(),
  lastApprovedSignature: BoundedShortStr.optional(),
  frame: z.object({
    id: BoundedId,
    shotId: BoundedId,
    activeVersionId: BoundedShortStr,
    generationState: z.enum(['ready', 'generating', 'failed']),
    failureReason: BoundedShortStr.optional(),
    versions: z.array(FrameVersionSchema).max(200),
  }).strict(),
}).strict();

const SnapshotProjectHeaderSchema = z.object({
  id: BoundedId,
  title: z.string().min(1).max(300),
  logline: BoundedShortStr,
  genre: BoundedShortStr,
  aspectRatio: z.enum(['16:9', '2.39:1', '1.85:1']),
  boardRevision: z.number().int().min(0).max(1_000_000),
  scriptVersionLabel: BoundedShortStr,
  scriptRawText: BoundedLongStr,
}).strict();

const ApprovedSnapshotSchema = z.object({
  schema: z.literal('directors-ghost-approved-snapshot-v1'),
  exportedAt: BoundedShortStr,
  contentHash: z.string().regex(/^[0-9a-f]{16}$/i, 'Invalid snapshot contentHash format'),
  project: SnapshotProjectHeaderSchema,
  scenes: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  shots: z.array(ShotSchema).max(MAX_ARRAY_LEN),
  characters: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  locations: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  props: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  approvals: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
}).strict();

const WorkspaceMemberSchema = z.object({
  id: BoundedId,
  name: z.string().min(1).max(200),
  email: z.string().min(3).max(254),
  role: RoleSchema,
  initials: z.string().max(8),
  avatarColor: z.string().max(32),
  department: BoundedShortStr,
  joinedAt: BoundedShortStr.optional(),
}).strict();

const WorkspaceMetaSchema = z.object({
  id: BoundedId,
  name: z.string().min(1).max(200),
  demoMode: z.boolean().optional(),
  planLabel: BoundedShortStr.optional(),
  creditBalance: z.number().min(0).max(100_000_000),
  creditLimit: z.number().min(0).max(100_000_000),
  members: z.array(WorkspaceMemberSchema).min(1).max(200),
  createdAt: BoundedShortStr.optional(),
}).strict();

const ProjectShellSchema = z.object({
  id: BoundedId,
  title: z.string().min(1).max(300),
  logline: BoundedShortStr,
  genre: BoundedShortStr,
  aspectRatio: z.enum(['16:9', '2.39:1', '1.85:1']),
  fps: z.union([z.literal(24), z.literal(25), z.literal(30)]).optional(),
  defaultShotDurationSec: z.number().min(0.5).max(120).optional(),
  boardRevision: z.number().int().min(0).max(1_000_000),
  scenes: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  shots: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  characters: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  locations: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  props: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  assets: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  comments: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  shareLinks: z.array(z.record(z.string(), z.unknown())).max(500),
  exports: z.array(z.record(z.string(), z.unknown())).max(1_000),
  jobs: z.array(z.record(z.string(), z.unknown())).max(2_000),
  activities: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  approvals: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN),
  versionHistory: z.array(z.record(z.string(), z.unknown())).max(500),
  animaticCuts: z.array(z.record(z.string(), z.unknown())).max(500),
  script: z.object({
    rawText: BoundedLongStr,
    format: z.enum(['fountain', 'fdx', 'txt', 'pdf', 'docx']),
    currentVersionId: BoundedShortStr,
    versions: z.array(z.record(z.string(), z.unknown())).max(500),
  }).passthrough(),
}).passthrough();

const StudioDatabaseImportSchema = z.object({
  schemaVersion: z.number().int().min(1).max(100),
  lastSavedAt: BoundedShortStr.optional(),
  workspace: WorkspaceMetaSchema,
  projects: z.array(ProjectShellSchema).min(1).max(MAX_PROJECTS_COUNT),
  notifications: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN).optional(),
  notificationPreferences: z.record(z.string(), z.record(z.string(), z.boolean())).optional(),
  usageLedger: z.array(z.record(z.string(), z.unknown())).max(MAX_ARRAY_LEN).optional(),
  auditLog: z.array(z.record(z.string(), z.unknown())).max(10_000).optional(),
  layoutPreferences: z.record(z.string(), z.unknown()).optional(),
}).strict();

export function validateAndParseSnapshot(
  rawText: string,
  computeHashFn: (canonical: string) => string
): ImportedSnapshot {
  const parsed = parseSafeJson(rawText);
  const result = ApprovedSnapshotSchema.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    throw new Error(
      `Snapshot schema validation failed at "${path}": ${firstIssue?.message ?? 'invalid structure'}.`
    );
  }

  const data = result.data;
  const rawRecord = parsed as Record<string, unknown>;
  const canonical = JSON.stringify({
    project: rawRecord.project,
    shots: rawRecord.shots,
    scenes: rawRecord.scenes,
    characters: rawRecord.characters,
    locations: rawRecord.locations,
    props: rawRecord.props,
  });
  const recomputedHash = computeHashFn(canonical);
  if (recomputedHash.toLowerCase() !== data.contentHash.toLowerCase()) {
    throw new Error(
      `Snapshot integrity check failed: expected hash #${data.contentHash.slice(0, 8)} but computed #${recomputedHash.slice(0, 8)}. The file may have been tampered with or corrupted.`
    );
  }

  return {
    id: `snap-${Date.now().toString(36)}`,
    label: `${data.project.title} · Rev ${data.project.boardRevision} (${data.shots.length} shots)`,
    sourceProjectId: data.project.id,
    sourceTitle: data.project.title,
    boardRevision: data.project.boardRevision,
    scriptVersionLabel: data.project.scriptVersionLabel,
    contentHash: data.contentHash,
    importedAt: new Date().toISOString(),
    exportedAt: data.exportedAt,
    shots: data.shots as unknown as ImportedSnapshot['shots'],
    scenes: data.scenes as unknown as ImportedSnapshot['scenes'],
    characters: data.characters as unknown as ImportedSnapshot['characters'],
    locations: data.locations as unknown as ImportedSnapshot['locations'],
    props: data.props as unknown as ImportedSnapshot['props'],
    approvals: data.approvals as unknown as ImportedSnapshot['approvals'],
  };
}

export function validateAndParseWorkspaceBackup(rawText: string): StudioDatabase {
  const parsed = parseSafeJson(rawText);
  const result = StudioDatabaseImportSchema.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    throw new Error(
      `Workspace backup rejected at "${path}": ${firstIssue?.message ?? 'invalid structure'}.`
    );
  }

  // Ensure at least one Owner exists after import (prevent lock-out backups)
  const owners = result.data.workspace.members.filter((m) => m.role === 'Owner');
  if (owners.length === 0) {
    throw new Error('Workspace backup rejected: workspace must contain at least one Owner.');
  }

  return result.data as unknown as StudioDatabase;
}
