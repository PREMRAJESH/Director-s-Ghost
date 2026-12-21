import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createA15DemoDatabase } from '../data/a15BoardSeed';
import { syncDevelopEntitiesFromScript, markShotsAffectedByEntity } from '../lib/develop/syncEntities';
import { parseFountainScript } from '../lib/scriptParser';
import { commitScriptReviewToProject, createReviewDraft } from '../lib/scriptParser/applyReview';
import { MockAIProvider } from '../lib/ai/mockAiProvider';
import { StudioJobRunner } from '../lib/jobs/jobEngine';
import type { StudioDatabase } from '../types/studio';

describe('Slice D: Develop Bible Sync, Reference Impact & Sheet Generation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('syncs Characters, Locations, Props, and SceneStates from Night Dispatch script idempotently', () => {
    const db = createA15DemoDatabase();
    const nd = db.projects.find((p) => p.id === 'proj-night-dispatch')!;
    expect(nd.characters).toHaveLength(0);
    expect(nd.locations).toHaveLength(0);
    expect(nd.props).toHaveLength(0);

    const synced = syncDevelopEntitiesFromScript(nd, '2026-12-13T04:00:00.000Z');
    expect(synced.lifecycleState).toBe('in_development');
    expect(synced.characters.map((c) => c.name)).toContain('Nora');
    expect(synced.locations.map((l) => l.name)).toContain('Rail Dispatch Tower');
    expect(synced.locations.map((l) => l.name)).toContain('Signal Yard Crossing');
    expect(synced.props.map((p) => p.name)).toContain('Track Relay Board');
    expect(synced.props.map((p) => p.name)).toContain('Brass Speaker');
    expect(synced.sceneStates).toHaveLength(synced.scenes.length);

    const nora = synced.characters.find((c) => c.name === 'Nora')!;
    expect(nora.appearances.length).toBeGreaterThanOrEqual(1);
    expect(synced.scenes[0]!.confirmedCastIds).toContain(nora.id);
    expect(synced.scenes[0]!.locationId).toBeTruthy();

    // Re-syncing must be idempotent without duplicating entities
    const resynced = syncDevelopEntitiesFromScript(synced, '2026-12-13T04:01:00.000Z');
    expect(resynced.characters).toHaveLength(synced.characters.length);
    expect(resynced.locations).toHaveLength(synced.locations.length);
    expect(resynced.props).toHaveLength(synced.props.length);
  });

  it('auto-populates Develop entities when committing a confirmed script review', () => {
    const db = createA15DemoDatabase();
    const nd = db.projects.find((p) => p.id === 'proj-night-dispatch')!;
    const newFountain = `INT. SIGNAL BOOTH - NIGHT

ELENA checks a brass key against the ledger.

ELENA
Signal clear on track two.`;

    const parsed = parseFountainScript(newFountain);
    const draft = createReviewDraft(parsed, 'Confirmed Signal Draft');
    const committed = commitScriptReviewToProject(
      nd,
      draft,
      'member-alex-rivera',
      '2026-12-13T04:05:00.000Z'
    );

    expect(committed.script.confirmed).toBe(true);
    expect(committed.characters.some((c) => c.name === 'Elena')).toBe(true);
    expect(committed.locations.some((l) => l.name === 'Signal Booth')).toBe(true);
    expect(committed.sceneStates).toHaveLength(1);
  });

  it('marks unlocked shots as affected on reference change and clears flag upon frame regeneration', async () => {
    let db: StudioDatabase = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const marcusShots = lh.shots.filter((s) => s.characterIds.includes('char-marcus'));
    expect(marcusShots.length).toBeGreaterThan(0);

    // Direct helper preserves locked shots while flagging unlocked ones
    const marked = markShotsAffectedByEntity(lh.shots, 'character', 'char-marcus');
    for (const sh of marked) {
      if (sh.characterIds.includes('char-marcus') && sh.status !== 'locked') {
        expect(sh.affectedByReferenceChange).toBe(true);
      }
      if (sh.status === 'locked') {
        expect(sh.affectedByReferenceChange).toBeFalsy();
      }
    }

    // End-to-end via StudioJobRunner: build_reference_sheet -> flags unlocked shots -> regenerate_frame clears
    const runner = new StudioJobRunner(
      new MockAIProvider(),
      {
        getDb: () => db,
        updateDb: (updater) => {
          db = updater(db);
        },
        getSpeed: () => 'fast',
        isOffline: () => false,
        consumeForcedFailure: () => false,
      },
      { baseTickMs: 40 }
    );

    runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'build_reference_sheet',
      targetId: 'char-marcus',
      label: 'Generate Sheet · Marcus',
      actorId: 'member-alex-rivera',
      payload: { entityType: 'character' },
    });

    await vi.advanceTimersByTimeAsync(400);

    const lhAfterSheet = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const unlockedMarcusShot = lhAfterSheet.shots.find(
      (s) => s.characterIds.includes('char-marcus') && s.status !== 'locked'
    )!;
    expect(unlockedMarcusShot).toBeDefined();
    expect(unlockedMarcusShot.affectedByReferenceChange).toBe(true);

    runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'regenerate_frame',
      targetId: unlockedMarcusShot.id,
      label: `Regen ${unlockedMarcusShot.shotCode}`,
      actorId: 'member-alex-rivera',
      payload: { shotId: unlockedMarcusShot.id },
    });

    await vi.advanceTimersByTimeAsync(400);

    const lhAfterRegen = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const syncedShot = lhAfterRegen.shots.find((s) => s.id === unlockedMarcusShot.id)!;
    expect(syncedShot.affectedByReferenceChange).toBe(false);

    // Also test generating first sheet for synced Nora in Night Dispatch
    db = {
      ...db,
      projects: db.projects.map((p) =>
        p.id === 'proj-night-dispatch'
          ? syncDevelopEntitiesFromScript(p, '2026-12-13T04:10:00.000Z')
          : p
      ),
    };
    const ndSynced = db.projects.find((p) => p.id === 'proj-night-dispatch')!;
    const nora = ndSynced.characters.find((c) => c.name === 'Nora')!;

    runner.enqueueJob({
      projectId: 'proj-night-dispatch',
      kind: 'build_reference_sheet',
      targetId: nora.id,
      label: 'Generate Sheet · Nora',
      actorId: 'member-alex-rivera',
      payload: { entityType: 'character' },
    });

    await vi.advanceTimersByTimeAsync(400);

    const ndWithSheet = db.projects.find((p) => p.id === 'proj-night-dispatch')!;
    const noraWithRef = ndWithSheet.characters.find((c) => c.id === nora.id)!;
    expect(noraWithRef.references).toHaveLength(1);
    expect(noraWithRef.references[0]!.angle).toBe('hero_portrait');
    const createdAsset = ndWithSheet.assets.find((a) => a.id === noraWithRef.references[0]!.assetId);
    expect(createdAsset?.dataUrl).toContain('data:image/svg+xml');

    runner.dispose();
  });
});
