import type {
  ActivityEvent,
  Project,
  ProjectVersionSnapshot,
  Scene,
  ScriptElement,
  ScriptVersion,
} from '../../types/studio';
import type {
  DetectedSceneDraft,
  ParsedScriptResult,
} from './types';
import { validateScriptImportPayload } from '../ai/validators';
import { syncDevelopEntitiesFromScript } from '../develop/syncEntities';

export interface ScriptReviewDraft {
  parsed: ParsedScriptResult;
  versionLabel: string;
  scenes: DetectedSceneDraft[];
  cast: string[];
  locations: string[];
  props: string[];
}

export function createReviewDraft(
  parsed: ParsedScriptResult,
  versionLabel: string
): ScriptReviewDraft {
  return {
    parsed,
    versionLabel,
    scenes: parsed.detectedScenes.map((s) => ({
      ...s,
      characterNames: [...s.characterNames],
      props: [...s.props],
    })),
    cast: [...parsed.detectedCast],
    locations: [...parsed.detectedLocations],
    props: [...parsed.detectedProps],
  };
}

export function mergeSceneWithNext(
  scenes: DetectedSceneDraft[],
  index: number
): DetectedSceneDraft[] {
  if (index < 0 || index >= scenes.length - 1) return scenes;
  const current = scenes[index]!;
  const next = scenes[index + 1]!;
  const merged: DetectedSceneDraft = {
    ...current,
    scriptEndLine: Math.max(current.scriptEndLine, next.scriptEndLine),
    characterNames: Array.from(
      new Set([...current.characterNames, ...next.characterNames])
    ),
    props: Array.from(new Set([...current.props, ...next.props])),
    isEmpty: current.isEmpty && next.isEmpty,
  };
  return [
    ...scenes.slice(0, index),
    merged,
    ...scenes.slice(index + 2),
  ];
}

export function splitSceneAtLine(
  scenes: DetectedSceneDraft[],
  index: number,
  splitLine: number
): DetectedSceneDraft[] {
  const target = scenes[index];
  if (!target) return scenes;
  if (splitLine <= target.scriptStartLine || splitLine > target.scriptEndLine) {
    return scenes;
  }

  const first: DetectedSceneDraft = {
    ...target,
    scriptEndLine: splitLine - 1,
  };
  const second: DetectedSceneDraft = {
    tempId: `${target.tempId}-split-${splitLine}`,
    sceneNumber: `${target.sceneNumber}B`,
    slugline: `${target.slugline} (CONT'D)`,
    interiorExterior: target.interiorExterior,
    locationName: target.locationName,
    timeOfDay: target.timeOfDay,
    scriptStartLine: splitLine,
    scriptEndLine: target.scriptEndLine,
    characterNames: [...target.characterNames],
    props: [...target.props],
    hasStandardPrefix: target.hasStandardPrefix,
    isEmpty: false,
  };

  return [
    ...scenes.slice(0, index),
    first,
    second,
    ...scenes.slice(index + 1),
  ];
}

export function renameCharacterInDraft(
  draft: ScriptReviewDraft,
  oldName: string,
  nextNameRaw: string
): ScriptReviewDraft {
  const nextName = nextNameRaw.trim().toUpperCase();
  if (!nextName || oldName === nextName) return draft;
  const cast = Array.from(
    new Set(draft.cast.map((c) => (c === oldName ? nextName : c)))
  );
  const scenes = draft.scenes.map((sc) => ({
    ...sc,
    characterNames: Array.from(
      new Set(sc.characterNames.map((c) => (c === oldName ? nextName : c)))
    ),
  }));
  return { ...draft, cast, scenes };
}

export function mergeCharactersInDraft(
  draft: ScriptReviewDraft,
  sourceName: string,
  targetName: string
): ScriptReviewDraft {
  if (!sourceName || !targetName || sourceName === targetName) return draft;
  const cast = draft.cast.filter((c) => c !== sourceName);
  if (!cast.includes(targetName)) cast.push(targetName);
  const scenes = draft.scenes.map((sc) => ({
    ...sc,
    characterNames: Array.from(
      new Set(
        sc.characterNames.map((c) => (c === sourceName ? targetName : c))
      )
    ),
  }));
  return { ...draft, cast, scenes };
}

/**
 * Applies a confirmed ScriptReviewDraft onto a Project:
 * - Appends a NEW immutable ScriptVersion keeping rawText byte-for-byte intact.
 * - Stores edits strictly in the detected-structure layer (scenes, detectedCast/Locations/Props, elements sceneId links).
 */
export function commitScriptReviewToProject(
  project: Project,
  draft: ScriptReviewDraft,
  actorId: string,
  nowIso: string
): Project {
  const existingVersions = project.script.versions;
  const nextVersionNumber =
    existingVersions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
  const resolvedLabel =
    draft.versionLabel.trim() ||
    `Import v${nextVersionNumber} (${draft.parsed.format.toUpperCase()})`;

  const importValidation = validateScriptImportPayload({
    title: project.title,
    format: draft.parsed.format,
    rawText: draft.parsed.rawText,
    versionLabel: resolvedLabel,
    scenes: draft.scenes,
    cast: draft.cast,
    locations: draft.locations,
    props: draft.props,
  });
  if (!importValidation.valid) {
    throw new Error(
      importValidation.issues[0]?.message ??
        'Script import payload failed validation.'
    );
  }

  const versionId = `sv-${project.id}-${nextVersionNumber}-${Date.now()}`;

  // Create/update Scene entries preserving existing scene IDs & shots when sceneNumber matches
  const existingByNumber = new Map<string, Scene>(
    project.scenes.map((s) => [s.sceneNumber.toUpperCase(), s])
  );

  const nextScenes: Scene[] = draft.scenes.map((scDraft, idx) => {
    const prevScene = existingByNumber.get(scDraft.sceneNumber.toUpperCase());
    const sceneId = prevScene?.id ?? `scene-${project.id}-${idx + 1}-${scDraft.scriptStartLine}`;

    // Map character & prop names back to existing entities if present
    const charIds = scDraft.characterNames
      .map((cname) =>
        project.characters.find(
          (ch) => ch.name.toUpperCase() === cname.toUpperCase()
        )?.id
      )
      .filter((id): id is string => Boolean(id));

    const propIds = scDraft.props
      .map((pname) =>
        project.props.find(
          (pr) => pr.name.toUpperCase().includes(pname.toUpperCase())
        )?.id
      )
      .filter((id): id is string => Boolean(id));

    const matchedLoc = project.locations.find(
      (l) => l.name.toUpperCase() === scDraft.locationName.toUpperCase()
    );

    const bodySnippet = draft.parsed.elements
      .filter(
        (el) =>
          el.lineNumber >= scDraft.scriptStartLine &&
          el.lineNumber <= scDraft.scriptEndLine &&
          (el.type === 'action' || el.type === 'dialogue')
      )
      .slice(0, 2)
      .map((el) => el.text)
      .join(' ')
      .slice(0, 180);

    return {
      id: sceneId,
      projectId: project.id,
      sceneNumber: scDraft.sceneNumber,
      slugline: scDraft.slugline,
      interiorExterior: scDraft.interiorExterior,
      locationName: scDraft.locationName,
      timeOfDay: scDraft.timeOfDay,
      summary:
        prevScene?.summary ||
        bodySnippet ||
        `${scDraft.interiorExterior}. ${scDraft.locationName} — ${scDraft.timeOfDay}`,
      aiSummary: prevScene?.aiSummary,
      aiTags: prevScene?.aiTags ?? [scDraft.timeOfDay.toLowerCase()],
      mood: prevScene?.mood ?? scDraft.timeOfDay,
      confirmedCastIds: charIds.length > 0 ? charIds : prevScene?.confirmedCastIds ?? [],
      locationId: matchedLoc?.id ?? prevScene?.locationId,
      propIds: propIds.length > 0 ? propIds : prevScene?.propIds ?? [],
      scriptStartLine: scDraft.scriptStartLine,
      scriptEndLine: scDraft.scriptEndLine,
      beats: prevScene?.beats ?? [],
      continuityWarnings: prevScene?.continuityWarnings ?? [],
      status: prevScene?.status ?? 'draft',
    };
  });

  // Map every parsed element to its resolved sceneId by line range
  const mappedElements: ScriptElement[] = draft.parsed.elements.map((el) => {
    const matchedScene = nextScenes.find(
      (sc) =>
        el.lineNumber >= sc.scriptStartLine &&
        el.lineNumber <= sc.scriptEndLine
    );
    return {
      id: el.id,
      type: el.type,
      text: el.text,
      sceneId: matchedScene?.id,
      lineNumber: el.lineNumber,
    };
  });

  const newScriptVersion: ScriptVersion = {
    id: versionId,
    scriptId: project.script.id,
    versionNumber: nextVersionNumber,
    label: resolvedLabel,
    authorId: actorId,
    createdAt: nowIso,
    // Raw text preserved byte-for-byte
    rawText: draft.parsed.rawText,
    summary: `Imported ${draft.parsed.format.toUpperCase()} (${nextScenes.length} scenes, ${draft.cast.length} cast, ${draft.parsed.pageCount} pp).`,
    diffHighlights: [
      `${nextScenes.length} scenes detected`,
      `${draft.cast.length} cast members`,
      `${draft.props.length} props flagged`,
    ],
  };

  const nextSnapshotNumber =
    project.versionHistory.reduce((max, s) => Math.max(max, s.versionNumber), 0) + 1;

  const snapshot: ProjectVersionSnapshot = {
    id: `snap-${project.id}-${nextSnapshotNumber}`,
    projectId: project.id,
    versionNumber: nextSnapshotNumber,
    label: `Script v${nextVersionNumber} Confirmed`,
    authorId: actorId,
    createdAt: nowIso,
    summary: newScriptVersion.summary,
    diffItems: newScriptVersion.diffHighlights,
    approvedOnly: false,
  };

  const activity: ActivityEvent = {
    id: `act-${project.id}-${Date.now()}`,
    projectId: project.id,
    actorId,
    action: 'imported script draft',
    targetLabel: `v${nextVersionNumber} · ${newScriptVersion.label}`,
    createdAt: nowIso,
  };

  const updatedProject: Project = {
    ...project,
    updatedAt: nowIso,
    script: {
      ...project.script,
      format: draft.parsed.format,
      currentVersionId: versionId,
      rawText: draft.parsed.rawText,
      confirmed: true,
      elements: mappedElements,
      versions: [...existingVersions, newScriptVersion],
      detectedCast: [...draft.cast],
      detectedLocations: [...draft.locations],
      detectedProps: [...draft.props],
      pageCount: draft.parsed.pageCount,
    },
    scenes: nextScenes,
    versionHistory: [snapshot, ...project.versionHistory],
    activities: [activity, ...project.activities],
  };

  return syncDevelopEntitiesFromScript(updatedProject, nowIso);
}
