import { describe, it, expect } from 'vitest';
import { createA15DemoDatabase } from '../data/a15BoardSeed';
import {
  acceptFrameVersionOnShot,
  addShotToProject,
  bulkUpdateShotDurationInProject,
  bulkUpdateShotStatusInProject,
  deleteShotsFromProject,
  moveShotToSceneInProject,
  renameSceneInProject,
  reorderShotsInProject,
} from '../lib/board/shotOperations';
import { buildHashRoute, parseHashRoute } from '../router/hashRouter';

describe('Slice E: Board Shot Management, Reorder, Bulk Ops & Frame Versioning', () => {
  it('adds shots with stable IDs and renumbers sequential shotCodes', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const scene1 = lh.scenes[0]!;
    const initialCount = lh.shots.length;

    const { project: afterAdd, newShotId } = addShotToProject(lh, scene1.id);
    expect(newShotId).toBeTruthy();
    expect(afterAdd.shots).toHaveLength(initialCount + 1);
    expect(afterAdd.boardRevision).toBe(lh.boardRevision + 1);

    const added = afterAdd.shots.find((s) => s.id === newShotId)!;
    expect(added.sceneId).toBe(scene1.id);
    const scene1Shots = afterAdd.shots.filter((s) => s.sceneId === scene1.id);
    scene1Shots.forEach((sh, idx) => {
      expect(sh.shotCode).toBe(`${scene1.sceneNumber}/${idx + 1}`);
    });
  });

  it('persists reorder, cross-scene moves, and protects locked shots from moving', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const unlockedShots = lh.shots.filter((s) => s.status !== 'locked');
    const first = unlockedShots[0]!;
    const third = unlockedShots[2]!;

    const reordered = reorderShotsInProject(lh, [third.id], first.id, first.sceneId);
    const firstIdx = reordered.shots.findIndex((s) => s.id === first.id);
    const thirdIdx = reordered.shots.findIndex((s) => s.id === third.id);
    expect(thirdIdx).toBeLessThan(firstIdx);
    reordered.shots.forEach((sh, i) => {
      expect(sh.order).toBe(i + 1);
    });

    // Locked shots cannot be moved
    const locked = lh.shots.find((s) => s.status === 'locked')!;
    const afterLockedMove = reorderShotsInProject(lh, [locked.id], first.id);
    expect(afterLockedMove.shots.map((s) => s.id)).toEqual(lh.shots.map((s) => s.id));

    // Cross-scene move updates sceneId and renumbers cleanly
    const scene2 = lh.scenes[1]!;
    const unlockedInSc1 = lh.shots.find((s) => s.sceneId === lh.scenes[0]!.id && s.status !== 'locked')!;
    const moved = moveShotToSceneInProject(lh, unlockedInSc1.id, scene2.id);
    const movedShot = moved.shots.find((s) => s.id === unlockedInSc1.id)!;
    expect(movedShot.sceneId).toBe(scene2.id);
    expect(movedShot.shotCode.startsWith(`${scene2.sceneNumber}/`)).toBe(true);
  });

  it('supports inline scene rename and delete + locked protection', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const scene1 = lh.scenes[0]!;
    const renamed = renameSceneInProject(lh, scene1.id, 'Keeper Quarters');
    const updatedScene = renamed.scenes.find((s) => s.id === scene1.id)!;
    expect(updatedScene.locationName).toBe('Keeper Quarters');
    expect(updatedScene.slugline).toContain('KEEPER QUARTERS');

    const locked = lh.shots.find((s) => s.status === 'locked')!;
    const unlocked = lh.shots.find((s) => s.status !== 'locked')!;
    const afterDelete = deleteShotsFromProject(lh, [locked.id, unlocked.id]);
    expect(afterDelete.shots.some((s) => s.id === unlocked.id)).toBe(false);
    expect(afterDelete.shots.some((s) => s.id === locked.id)).toBe(true);
  });

  it('enforces RBAC and locked-shot protection in bulk status, bulk duration, and frame version acceptance', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const draftShot = lh.shots.find((s) => s.status === 'draft')!;
    const approvedShot = lh.shots.find((s) => s.status === 'approved')!;
    const lockedShot = lh.shots.find((s) => s.status === 'locked')!;

    // Viewer cannot change status or duration
    const viewerAttempt = bulkUpdateShotStatusInProject(lh, [draftShot.id], 'approved', 'Viewer');
    expect(viewerAttempt.shots.find((s) => s.id === draftShot.id)!.status).toBe('draft');

    // Director can bulk approve unlocked shots, while Cinematographer cannot lock
    const cineLockAttempt = bulkUpdateShotStatusInProject(
      lh,
      [draftShot.id],
      'locked',
      'Cinematographer'
    );
    expect(cineLockAttempt.shots.find((s) => s.id === draftShot.id)!.status).toBe('draft');

    const directorApprove = bulkUpdateShotStatusInProject(
      lh,
      [draftShot.id, lockedShot.id],
      'approved',
      'Director'
    );
    expect(directorApprove.shots.find((s) => s.id === draftShot.id)!.status).toBe('approved');
    // Locked shot stays locked without explicit unlock
    expect(directorApprove.shots.find((s) => s.id === lockedShot.id)!.status).toBe('locked');

    // Bulk duration skips locked shots
    const afterDur = bulkUpdateShotDurationInProject(
      lh,
      [draftShot.id, lockedShot.id],
      6.5,
      'Director'
    );
    expect(afterDur.shots.find((s) => s.id === draftShot.id)!.duration).toBe(6.5);
    expect(afterDur.shots.find((s) => s.id === lockedShot.id)!.duration).toBe(lockedShot.duration);

    // Frame version accept: locked is rejected; approved requires explicit force overwrite; failed variations are rejected
    const lockedRes = acceptFrameVersionOnShot(lockedShot, lockedShot.frame.versions[0]!.id, true);
    expect(lockedRes.changed).toBe(false);

    const shotWithTwoVersions = {
      ...approvedShot,
      frame: {
        ...approvedShot.frame,
        versions: [
          ...approvedShot.frame.versions,
          {
            id: 'fv-alt-2',
            frameId: approvedShot.frame.id,
            versionNumber: 2,
            assetId: 'asset-frame-placeholder-alt',
            modelName: 'mock-cinematographer-v1',
            promptVersion: 'v1.0',
            createdAt: '2026-12-13T05:00:00.000Z',
            createdBy: 'member-alex-rivera',
            note: 'Alt pass · Alt camera framing',
          },
        ],
      },
    };
    const unconfirmedApproved = acceptFrameVersionOnShot(shotWithTwoVersions, 'fv-alt-2', false);
    expect(unconfirmedApproved.changed).toBe(false);

    const confirmedApproved = acceptFrameVersionOnShot(shotWithTwoVersions, 'fv-alt-2', true);
    expect(confirmedApproved.changed).toBe(true);
    expect(confirmedApproved.shot.frame.activeVersionId).toBe('fv-alt-2');

    // Failed version cannot replace active frame
    const failedCandidateShot = {
      ...draftShot,
      frame: {
        ...draftShot.frame,
        versions: [
          ...draftShot.frame.versions,
          {
            id: 'fv-failed-var',
            frameId: draftShot.frame.id,
            versionNumber: 9,
            assetId: '',
            modelName: 'mock',
            promptVersion: 'v1',
            createdAt: '2026-12-13T05:00:00.000Z',
            createdBy: 'member-alex-rivera',
            note: 'FAILED: timeout',
          },
        ],
      },
    };
    const failedAccept = acceptFrameVersionOnShot(failedCandidateShot, 'fv-failed-var', true);
    expect(failedAccept.changed).toBe(false);
    expect(failedAccept.shot.frame.activeVersionId).toBe(draftShot.frame.activeVersionId);
  });

  it('builds and parses focusShotId query param on Script and Review hash routes', () => {
    const scriptUrl = buildHashRoute({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'script',
      focusShotId: 'shot-lh-3',
    });
    expect(scriptUrl).toBe('#/projects/proj-the-lighthouse/script?shot=shot-lh-3');

    const parsed = parseHashRoute(scriptUrl);
    expect(parsed).toEqual({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'script',
      focusShotId: 'shot-lh-3',
    });

    const reviewUrl = buildHashRoute({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'review',
      focusShotId: 'shot-lh-5',
    });
    expect(parseHashRoute(reviewUrl)).toEqual({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'review',
      focusShotId: 'shot-lh-5',
    });
  });
});
