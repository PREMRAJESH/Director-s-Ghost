import type {
  Approval,
  Character,
  ExportRecord,
  ExportScope,
  ImportedSnapshot,
  Location,
  Project,
  Prop,
  Role,
  Scene,
  Shot,
} from '../../types/studio';
import { resolveExportRbac } from '../permissions';
import { secondsToTimecode } from '../timecode';

export interface ShotExportRow {
  shotId: string;
  shotCode: string;
  order: number;
  sceneId: string;
  sceneNumber: string;
  sceneHeading: string;
  type: Shot['type'];
  lens: string;
  aperture: string;
  movement: Shot['movement'];
  durationSec: number;
  estRuntimeTc: string;
  locationName: string;
  characters: string[];
  props: string[];
  status: Shot['status'];
  cameraNote: string;
  dialogue: string;
  notes: string;
  needsDirectorReview: boolean;
  reviewReason: string;
  activeAssetId: string;
  frameFailed: boolean;
}

export interface CrewOneSheetSceneModel {
  sceneId: string;
  sceneNumber: string;
  slugline: string;
  interiorExterior: Scene['interiorExterior'];
  timeOfDay: string;
  summary: string;
  castNames: string[];
  locationNames: string[];
  propNames: string[];
  shotCount: number;
  estRuntimeSec: number;
  estRuntimeTc: string;
  keyShots: ShotExportRow[];
  continuityNotes: string[];
  openReviewFlags: Array<{ shotCode: string; reason: string }>;
}

export interface ApprovedSnapshotPayload {
  schema: 'directors-ghost-approved-snapshot-v1';
  exportedAt: string;
  contentHash: string;
  project: {
    id: string;
    title: string;
    logline: string;
    genre: string;
    aspectRatio: Project['aspectRatio'];
    boardRevision: number;
    scriptVersionLabel: string;
    scriptRawText: string;
  };
  scenes: Scene[];
  shots: Shot[];
  characters: Character[];
  locations: Location[];
  props: Prop[];
  approvals: Approval[];
}

export function computeContentHash(input: string): string {
  // Deterministic 64-bit FNV-1a (split 2x32-bit lanes) -> 16-char hex digest
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i) & 0xffff;
    h2 = Math.imul(h2, 0x01000193);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
  );
}

export function computeShotSignature(shot: Shot): string {
  return [
    shot.shotCode,
    shot.order,
    shot.sceneId,
    shot.type,
    shot.lens,
    shot.aperture,
    shot.movement,
    shot.duration,
    shot.status,
    shot.locationId ?? '',
    shot.characterIds.join(','),
    shot.propIds.join(','),
    shot.frame.activeVersionId,
    shot.frame.generationState,
    shot.cameraNote,
    shot.dialogue,
  ].join('|');
}

export function buildShotSignaturesMap(shots: Shot[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const s of shots) {
    map[s.id] = computeShotSignature(s);
  }
  return map;
}

export interface ExportScopeSelection {
  scope: ExportScope;
  sceneId?: string;
  selectedShotIds?: string[];
  approvedOnly: boolean;
  role: Role;
}

export function selectShotsForExport(
  project: Project,
  sel: ExportScopeSelection
): {
  shots: Shot[];
  scopeLabel: string;
  rbacError?: string;
  effectiveApprovedOnly: boolean;
} {
  const rbac = resolveExportRbac(sel.role, sel.approvedOnly || sel.scope === 'approved_only');
  if (!rbac.allowed) {
    return {
      shots: [],
      scopeLabel: 'Restricted by Role',
      rbacError: rbac.notice,
      effectiveApprovedOnly: true,
    };
  }

  // Single source of truth: exact Board order
  let ordered = [...project.shots].sort((a, b) => a.order - b.order);
  let scopeLabel = 'Whole Project';

  if (sel.scope === 'scene' && sel.sceneId) {
    const sc = project.scenes.find((s) => s.id === sel.sceneId);
    ordered = ordered.filter((s) => s.sceneId === sel.sceneId);
    scopeLabel = sc ? `Sc ${sc.sceneNumber} — ${sc.locationName}` : 'Selected Scene';
  } else if (sel.scope === 'selection') {
    const idSet = new Set(sel.selectedShotIds ?? []);
    ordered = ordered.filter((s) => idSet.has(s.id));
    scopeLabel = `Selection (${ordered.length} shots)`;
  } else if (sel.scope === 'approved_only') {
    scopeLabel = 'Approved / Locked Only';
  }

  if (rbac.effectiveApprovedOnly) {
    ordered = ordered.filter((s) => s.status === 'approved' || s.status === 'locked');
    if (sel.scope !== 'approved_only') {
      scopeLabel = `${scopeLabel} (Approved Only)`;
    }
  }

  return {
    shots: ordered,
    scopeLabel,
    effectiveApprovedOnly: rbac.effectiveApprovedOnly,
  };
}

export function buildShotExportRows(project: Project, shots: Shot[]): ShotExportRow[] {
  const sceneById = new Map(project.scenes.map((s) => [s.id, s]));
  const charById = new Map(project.characters.map((c) => [c.id, c]));
  const propById = new Map(project.props.map((p) => [p.id, p]));
  const locById = new Map(project.locations.map((l) => [l.id, l]));

  let runtimeCursor = 0;
  return shots.map((sh) => {
    const sc = sceneById.get(sh.sceneId);
    const activeVer = sh.frame.versions.find((v) => v.id === sh.frame.activeVersionId);
    const locName =
      (sh.locationId ? locById.get(sh.locationId)?.name : undefined) ??
      sc?.locationName ??
      'Unassigned';
    const characters = sh.characterIds
      .map((id) => charById.get(id)?.name ?? id)
      .filter(Boolean);
    const props = sh.propIds
      .map((id) => propById.get(id)?.name ?? id)
      .filter(Boolean);

    const estRuntimeTc = secondsToTimecode(runtimeCursor, 24);
    runtimeCursor += Math.max(0.5, sh.duration);

    const noteParts = [sh.cameraNote, sh.compositionBlocking, sh.lightingNote]
      .map((t) => t.trim())
      .filter(Boolean);

    return {
      shotId: sh.id,
      shotCode: sh.shotCode,
      order: sh.order,
      sceneId: sh.sceneId,
      sceneNumber: sc?.sceneNumber ?? sh.shotCode.split('/')[0] ?? '?',
      sceneHeading: sc?.slugline ?? `SCENE ${sh.shotCode.split('/')[0] ?? '?'}`,
      type: sh.type,
      lens: sh.lens,
      aperture: sh.aperture,
      movement: sh.movement,
      durationSec: Number(sh.duration.toFixed(1)),
      estRuntimeTc,
      locationName: locName,
      characters,
      props,
      status: sh.status,
      cameraNote: sh.cameraNote,
      dialogue: sh.dialogue,
      notes: noteParts.join(' · '),
      needsDirectorReview: sh.needsDirectorReview,
      reviewReason: sh.reviewReason ?? '',
      activeAssetId: activeVer?.assetId ?? '',
      frameFailed: sh.frame.generationState === 'failed',
    };
  });
}

export function buildCrewOneSheetModels(
  project: Project,
  shots: Shot[]
): CrewOneSheetSceneModel[] {
  const rows = buildShotExportRows(project, shots);
  const sceneIdsWithShots = new Set(rows.map((r) => r.sceneId));
  const targetScenes =
    sceneIdsWithShots.size > 0
      ? project.scenes.filter((sc) => sceneIdsWithShots.has(sc.id))
      : project.scenes;

  return targetScenes.map((sc) => {
    const scRows = rows.filter((r) => r.sceneId === sc.id);
    const estRuntimeSec = scRows.reduce((acc, r) => acc + r.durationSec, 0);

    const castSet = new Set<string>();
    for (const cid of sc.confirmedCastIds) {
      const c = project.characters.find((ch) => ch.id === cid);
      if (c) castSet.add(c.name);
    }
    for (const r of scRows) {
      for (const name of r.characters) castSet.add(name);
    }

    const locSet = new Set<string>([sc.locationName]);
    for (const r of scRows) {
      if (r.locationName && r.locationName !== 'Unassigned') locSet.add(r.locationName);
    }

    const propSet = new Set<string>();
    for (const pid of sc.propIds) {
      const p = project.props.find((pr) => pr.id === pid);
      if (p) propSet.add(p.name);
    }
    for (const r of scRows) {
      for (const name of r.props) propSet.add(name);
    }

    const continuityNotes: string[] = [];
    for (const cw of sc.continuityWarnings) {
      if (!cw.resolved) continuityNotes.push(`[${cw.severity.toUpperCase()}] ${cw.message}`);
    }
    for (const ch of project.characters) {
      const app = ch.appearances.find((a) => a.sceneId === sc.id);
      if (app) {
        continuityNotes.push(`${ch.name}: ${app.wardrobe} (${app.condition})`);
      }
    }

    const openReviewFlags = scRows
      .filter((r) => r.needsDirectorReview)
      .map((r) => ({
        shotCode: r.shotCode,
        reason: r.reviewReason || 'Flagged for director sign-off',
      }));

    return {
      sceneId: sc.id,
      sceneNumber: sc.sceneNumber,
      slugline: sc.slugline,
      interiorExterior: sc.interiorExterior,
      timeOfDay: sc.timeOfDay,
      summary: sc.summary || sc.aiSummary || '',
      castNames: Array.from(castSet),
      locationNames: Array.from(locSet),
      propNames: Array.from(propSet),
      shotCount: scRows.length,
      estRuntimeSec: Number(estRuntimeSec.toFixed(1)),
      estRuntimeTc: secondsToTimecode(estRuntimeSec, 24),
      keyShots: scRows.slice(0, 6),
      continuityNotes,
      openReviewFlags,
    };
  });
}

export function buildApprovedSnapshotBundle(
  project: Project,
  shots: Shot[]
): { jsonText: string; bundle: ApprovedSnapshotPayload } {
  const approvedShots = shots.filter((s) => s.status === 'approved' || s.status === 'locked');
  const scriptVer =
    project.script.versions.find((v) => v.id === project.script.currentVersionId) ??
    project.script.versions[0];

  const core = {
    schema: 'directors-ghost-approved-snapshot-v1' as const,
    exportedAt: new Date().toISOString(),
    project: {
      id: project.id,
      title: project.title,
      logline: project.logline,
      genre: project.genre,
      aspectRatio: project.aspectRatio,
      boardRevision: project.boardRevision,
      scriptVersionLabel: scriptVer?.label ?? 'v1',
      scriptRawText: project.script.rawText,
    },
    scenes: project.scenes,
    shots: approvedShots,
    characters: project.characters,
    locations: project.locations,
    props: project.props,
    approvals: project.approvals,
  };

  const canonical = JSON.stringify({
    project: core.project,
    shots: core.shots,
    scenes: core.scenes,
    characters: core.characters,
    locations: core.locations,
    props: core.props,
  });
  const contentHash = computeContentHash(canonical);
  const bundle: ApprovedSnapshotPayload = {
    ...core,
    contentHash,
  };

  return {
    jsonText: JSON.stringify(bundle, null, 2),
    bundle,
  };
}

export function parseImportedSnapshotJson(rawText: string): ImportedSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file: could not parse approved snapshot.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Snapshot JSON must be an object.');
  }

  const obj = parsed as Partial<ApprovedSnapshotPayload>;
  if (!obj.project?.title || !Array.isArray(obj.shots)) {
    throw new Error('Missing required snapshot fields ("project.title" and "shots[]").');
  }

  const canonical = JSON.stringify({
    project: obj.project,
    shots: obj.shots,
    scenes: obj.scenes ?? [],
    characters: obj.characters ?? [],
    locations: obj.locations ?? [],
    props: obj.props ?? [],
  });
  const recomputedHash = computeContentHash(canonical);

  return {
    id: `snap-${Date.now().toString(36)}`,
    label: `${obj.project.title} · Rev ${obj.project.boardRevision ?? 1} (${obj.shots.length} shots)`,
    sourceProjectId: obj.project.id ?? 'imported',
    sourceTitle: obj.project.title,
    boardRevision: obj.project.boardRevision ?? 1,
    scriptVersionLabel: obj.project.scriptVersionLabel ?? 'v1',
    contentHash: obj.contentHash ?? recomputedHash,
    importedAt: new Date().toISOString(),
    exportedAt: obj.exportedAt ?? new Date().toISOString(),
    shots: obj.shots,
    scenes: obj.scenes ?? [],
    characters: obj.characters ?? [],
    locations: obj.locations ?? [],
    props: obj.props ?? [],
    approvals: obj.approvals ?? [],
  };
}

export interface ExportStalenessInfo {
  isStale: boolean;
  added: number;
  removed: number;
  changed: number;
  summary: string;
}

export function computeExportStaleness(
  record: ExportRecord,
  project: Project
): ExportStalenessInfo {
  if (!record.exportedShotSignatures && record.boardRevision === project.boardRevision) {
    return { isStale: false, added: 0, removed: 0, changed: 0, summary: 'Up to date' };
  }

  if (!record.exportedShotSignatures) {
    const revDelta = project.boardRevision - record.boardRevision;
    const isStale = revDelta > 0 || project.shots.length !== record.shotCount;
    return {
      isStale,
      added: Math.max(0, project.shots.length - record.shotCount),
      removed: Math.max(0, record.shotCount - project.shots.length),
      changed: isStale ? 1 : 0,
      summary: isStale ? `Board advanced to Rev ${project.boardRevision}` : 'Up to date',
    };
  }

  const relevantCurrentShots = record.approvedOnly
    ? project.shots.filter((s) => s.status === 'approved' || s.status === 'locked')
    : record.scope === 'scene' && record.exportedShotIds?.length
      ? project.shots.filter((s) =>
          record.exportedShotIds?.some(
            (eid) =>
              project.shots.find((x) => x.id === eid)?.sceneId === s.sceneId ||
              eid === s.id
          )
        )
      : project.shots;

  const currentMap = new Map(relevantCurrentShots.map((s) => [s.id, computeShotSignature(s)]));
  const oldEntries = Object.entries(record.exportedShotSignatures);
  const oldMap = new Map(oldEntries);

  let added = 0;
  let removed = 0;
  let changed = 0;

  for (const [id, sig] of currentMap) {
    if (!oldMap.has(id)) {
      added++;
    } else if (oldMap.get(id) !== sig) {
      changed++;
    }
  }
  for (const id of oldMap.keys()) {
    if (!currentMap.has(id)) {
      removed++;
    }
  }

  const isStale = added > 0 || removed > 0 || changed > 0;
  const parts: string[] = [];
  if (added > 0) parts.push(`+${added} added`);
  if (removed > 0) parts.push(`-${removed} removed`);
  if (changed > 0) parts.push(`~${changed} changed`);

  return {
    isStale,
    added,
    removed,
    changed,
    summary: isStale ? parts.join(', ') : 'Up to date',
  };
}
