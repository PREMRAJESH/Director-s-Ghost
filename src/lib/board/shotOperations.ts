import type { ApprovalStatus, Project, Role, Scene, Shot } from '../../types/studio';
import { renumberShotsSequentially } from '../shotOrder';
import { canApprove, canEditShots, canLock } from '../permissions';

function generateStableShotId(): string {
  return `shot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createShotForScene(
  project: Project,
  scene: Scene,
  order: number
): Shot {
  const newId = generateStableShotId();
  const assetId = `asset-frame-placeholder-${newId}`;
  return {
    id: newId,
    projectId: project.id,
    sceneId: scene.id,
    shotCode: `${scene.sceneNumber}/1`,
    order,
    type: 'MS',
    lens: '35mm',
    aperture: 'T2.8',
    movement: 'STATIC',
    duration: 3.0,
    scriptPassage: scene.summary || scene.slugline,
    cameraNote: '35mm medium framing.',
    compositionBlocking: 'Balanced rule-of-thirds blocking.',
    lightingNote: 'Motivated practicals matching scene tone.',
    performanceNote: 'Measured beat.',
    dialogue: '',
    characterIds: (scene.confirmedCastIds ?? []).slice(0, 2),
    propIds: (scene.propIds ?? []).slice(0, 1),
    locationId: scene.locationId,
    status: 'draft',
    needsDirectorReview: false,
    aiSuggested: false,
    aiRationale: 'Manual storyboard shot added on Board.',
    pacingScore: 60,
    frame: {
      id: `frame-${newId}`,
      shotId: newId,
      activeVersionId: `fv-${newId}-v1`,
      generationState: 'ready',
      versions: [
        {
          id: `fv-${newId}-v1`,
          frameId: `frame-${newId}`,
          versionNumber: 1,
          assetId,
          modelName: 'board-manual',
          promptVersion: 'v1.0',
          createdAt: new Date().toISOString(),
          createdBy: 'Board User',
          note: `Manual board shot · ${scene.slugline}`,
        },
      ],
    },
  };
}

export function addShotToProject(
  project: Project,
  sceneId: string,
  afterShotId?: string
): { project: Project; newShotId: string | null } {
  const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0];
  if (!scene) return { project, newShotId: null };

  const sorted = [...project.shots].sort((a, b) => a.order - b.order);
  let insertIndex = sorted.length;

  if (afterShotId) {
    const idx = sorted.findIndex((s) => s.id === afterShotId);
    if (idx >= 0) insertIndex = idx + 1;
  } else {
    let lastInScene = -1;
    sorted.forEach((s, idx) => {
      if (s.sceneId === scene.id) lastInScene = idx;
    });
    if (lastInScene >= 0) insertIndex = lastInScene + 1;
  }

  const newShot = createShotForScene(project, scene, insertIndex + 1);
  const nextList = [
    ...sorted.slice(0, insertIndex),
    newShot,
    ...sorted.slice(insertIndex),
  ].map((s, idx) => ({ ...s, order: idx + 1 }));

  return {
    newShotId: newShot.id,
    project: {
      ...project,
      updatedAt: new Date().toISOString(),
      boardRevision: project.boardRevision + 1,
      shots: renumberShotsSequentially(nextList, project.scenes),
    },
  };
}

export function deleteShotsFromProject(project: Project, shotIds: string[]): Project {
  const idSet = new Set(shotIds);
  const deletableIds = new Set(
    project.shots
      .filter((s) => idSet.has(s.id) && s.status !== 'locked')
      .map((s) => s.id)
  );
  if (deletableIds.size === 0) return project;

  const remaining = project.shots.filter((s) => !deletableIds.has(s.id));
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    boardRevision: project.boardRevision + 1,
    shots: renumberShotsSequentially(remaining, project.scenes),
  };
}

export function reorderShotsInProject(
  project: Project,
  draggedShotIds: string[],
  targetShotId: string | null,
  targetSceneId?: string
): Project {
  const sorted = [...project.shots].sort((a, b) => a.order - b.order);
  const draggedSet = new Set(draggedShotIds);

  // Locked shots cannot be moved without explicit unlock
  const unlockedDragged = sorted.filter((s) => draggedSet.has(s.id) && s.status !== 'locked');
  if (unlockedDragged.length === 0) return project;
  if (targetShotId && draggedSet.has(targetShotId)) return project;

  const unlockedSet = new Set(unlockedDragged.map((s) => s.id));
  const remaining = sorted.filter((s) => !unlockedSet.has(s.id));

  let resolvedSceneId = targetSceneId;
  if (!resolvedSceneId && targetShotId) {
    resolvedSceneId = remaining.find((s) => s.id === targetShotId)?.sceneId;
  }
  const targetScene = resolvedSceneId
    ? project.scenes.find((sc) => sc.id === resolvedSceneId)
    : undefined;

  const movedItems = unlockedDragged.map((s) => {
    if (!targetScene || s.sceneId === targetScene.id) return s;
    return {
      ...s,
      sceneId: targetScene.id,
      locationId: targetScene.locationId ?? s.locationId,
    };
  });

  let insertIndex = remaining.length;
  if (targetShotId) {
    const idx = remaining.findIndex((s) => s.id === targetShotId);
    if (idx >= 0) insertIndex = idx;
  } else if (targetScene) {
    let lastInScene = -1;
    remaining.forEach((s, idx) => {
      if (s.sceneId === targetScene.id) lastInScene = idx;
    });
    if (lastInScene >= 0) insertIndex = lastInScene + 1;
  }

  const combined = [
    ...remaining.slice(0, insertIndex),
    ...movedItems,
    ...remaining.slice(insertIndex),
  ].map((s, idx) => ({ ...s, order: idx + 1 }));

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    boardRevision: project.boardRevision + 1,
    shots: renumberShotsSequentially(combined, project.scenes),
  };
}

export function moveShotToSceneInProject(
  project: Project,
  shotId: string,
  targetSceneId: string
): Project {
  const shot = project.shots.find((s) => s.id === shotId);
  if (!shot || shot.status === 'locked' || shot.sceneId === targetSceneId) return project;
  if (!project.scenes.some((sc) => sc.id === targetSceneId)) return project;
  return reorderShotsInProject(project, [shotId], null, targetSceneId);
}

export function renameSceneInProject(
  project: Project,
  sceneId: string,
  newName: string
): Project {
  const clean = newName.trim();
  if (!clean) return project;
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    scenes: project.scenes.map((sc) => {
      if (sc.id !== sceneId) return sc;
      const upper = clean.toUpperCase();
      const parts = sc.slugline.split(' - ');
      const prefixMatch = /^(INT\.\/EXT\.|EXT\.|INT\.)\s+/i.exec(sc.slugline);
      let nextSlugline = upper;
      if (prefixMatch) {
        const prefix = prefixMatch[1]!.toUpperCase();
        const suffix = parts.length > 1 ? ` - ${parts.slice(1).join(' - ')}` : '';
        nextSlugline = `${prefix} ${upper}${suffix}`;
      }
      return {
        ...sc,
        locationName: clean,
        slugline: nextSlugline,
      };
    }),
  };
}

export function bulkUpdateShotStatusInProject(
  project: Project,
  shotIds: string[],
  status: ApprovalStatus,
  actorRole: Role
): Project {
  if (status === 'locked' && !canLock(actorRole)) return project;
  if (
    (status === 'approved' || status === 'in_review') &&
    !canApprove(actorRole) &&
    !canEditShots(actorRole)
  ) {
    return project;
  }
  if (status === 'draft' && !canEditShots(actorRole)) return project;

  const idSet = new Set(shotIds);
  let changed = false;
  const nextShots = project.shots.map((s) => {
    if (!idSet.has(s.id)) return s;
    if (s.status === 'locked') return s;
    if (s.status === status) return s;
    changed = true;
    return { ...s, status };
  });

  if (!changed) return project;
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    shots: nextShots,
  };
}

export function bulkUpdateShotDurationInProject(
  project: Project,
  shotIds: string[],
  duration: number,
  actorRole: Role
): Project {
  if (!canEditShots(actorRole)) return project;
  const clamped = Math.max(0.5, Math.min(30, Math.round(duration * 10) / 10));
  const idSet = new Set(shotIds);
  let changed = false;

  const nextShots = project.shots.map((s) => {
    if (!idSet.has(s.id) || s.status === 'locked') return s;
    if (s.duration === clamped) return s;
    changed = true;
    return { ...s, duration: clamped };
  });

  if (!changed) return project;
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    shots: nextShots,
  };
}

export function acceptFrameVersionOnShot(
  shot: Shot,
  versionId: string,
  forceOverwriteApproved = false
): { shot: Shot; changed: boolean; reason?: string } {
  if (shot.status === 'locked') {
    return {
      shot,
      changed: false,
      reason: 'Shot is LOCKED. Unlock the shot before switching its active frame.',
    };
  }
  if (shot.status === 'approved' && !forceOverwriteApproved) {
    return {
      shot,
      changed: false,
      reason: 'Approved frame is protected. Confirm overwrite to replace the active frame.',
    };
  }
  const candidate = shot.frame.versions.find((v) => v.id === versionId);
  if (!candidate) {
    return { shot, changed: false, reason: 'Selected frame version was not found.' };
  }
  if (!candidate.assetId || candidate.note?.toUpperCase().startsWith('FAILED')) {
    return {
      shot,
      changed: false,
      reason: 'Failed frame variations cannot overwrite the active frame.',
    };
  }

  return {
    changed: true,
    shot: {
      ...shot,
      affectedByReferenceChange: false,
      frame: {
        ...shot.frame,
        activeVersionId: candidate.id,
        generationState: 'ready',
      },
    },
  };
}
