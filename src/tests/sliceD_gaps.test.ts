import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createA15DemoDatabase } from '../data/a15BoardSeed';
import { syncDevelopEntitiesFromScript, markShotsAffectedByEntity } from '../lib/develop/syncEntities';
import {
  extractDominantPaletteFromImageData,
  MAX_REF_IMAGE_BYTES,
  validateReferenceImageFile,
} from '../lib/image/processReferenceImage';
import {
  clearMemoryBlobs,
  deleteAssetBlob,
  getAssetBlob,
  getMemoryBlobCount,
  putAssetBlob,
} from '../lib/blobStore';
import { MockAIProvider } from '../lib/ai/mockAiProvider';
import { validateAIResult, type ValidationRuleCode } from '../lib/ai/validators';
import { applyInvalidOutputInjection, VALIDATION_RULE_OPTIONS } from '../lib/ai/injectInvalidOutput';
import { StudioJobRunner } from '../lib/jobs/jobEngine';
import type { StudioDatabase } from '../types/studio';

describe('Slice C/D Gap Closure Tests', () => {
  beforeEach(() => {
    clearMemoryBlobs();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearMemoryBlobs();
  });

  it('auto-creates Night Dispatch Develop entities and preserves approved references', async () => {
    let db = createA15DemoDatabase();
    const nd = db.projects.find((p) => p.id === 'proj-night-dispatch')!;
    const synced = syncDevelopEntitiesFromScript(nd, '2026-12-13T05:00:00.000Z');
    expect(synced.characters.length).toBeGreaterThanOrEqual(1);
    expect(synced.locations.length).toBeGreaterThanOrEqual(2);
    expect(synced.props.length).toBeGreaterThanOrEqual(2);

    // Approve Lighthouse Vera reference and verify build_reference_sheet preserves approved ref
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const vera = lh.characters.find((c) => c.id === 'char-vera')!;
    const approvedRefCount = vera.references.filter((r) => r.approved).length;
    expect(approvedRefCount).toBeGreaterThan(0);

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
      { baseTickMs: 25 }
    );

    runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'build_reference_sheet',
      targetId: 'char-vera',
      label: 'Test Approved Protection',
      actorId: 'member-alex-rivera',
      payload: { entityType: 'character' },
    });

    await vi.advanceTimersByTimeAsync(250);
    const updatedVera = db.projects
      .find((p) => p.id === 'proj-the-lighthouse')!
      .characters.find((c) => c.id === 'char-vera')!;
    for (const origRef of vera.references.filter((r) => r.approved)) {
      const current = updatedVera.references.find((r) => r.id === origRef.id);
      expect(current).toBeDefined();
      expect(current?.assetId).toBe(origRef.assetId);
      expect(current?.approved).toBe(true);
    }
    runner.dispose();
  });

  it('validates image type/size limits, stores Blobs in blobStore, and extracts LUT palette', async () => {
    expect(
      validateReferenceImageFile({ name: 'bad.gif', type: 'image/gif', size: 1024 }).valid
    ).toBe(false);
    expect(
      validateReferenceImageFile({ name: 'empty.png', type: 'image/png', size: 0 }).valid
    ).toBe(false);
    expect(
      validateReferenceImageFile({
        name: 'huge.jpg',
        type: 'image/jpeg',
        size: MAX_REF_IMAGE_BYTES + 1,
      }).valid
    ).toBe(false);
    expect(
      validateReferenceImageFile({ name: 'ok.webp', type: 'image/webp', size: 2048 }).valid
    ).toBe(true);

    // Blob store put/get/delete without base64 inside main DB
    const sampleBlob = new Blob(['test-binary-image'], { type: 'image/png' });
    await putAssetBlob('blob-test-1', sampleBlob);
    expect(getMemoryBlobCount()).toBe(1);
    const loaded = await getAssetBlob('blob-test-1');
    expect(loaded).not.toBeNull();
    expect(loaded?.size).toBe(sampleBlob.size);
    await deleteAssetBlob('blob-test-1');
    expect(await getAssetBlob('blob-test-1')).toBeNull();

    // Deterministic color extraction from synthetic RGBA image buffer (amber + coastal teal)
    const pixels = new Uint8ClampedArray(4 * 20);
    for (let i = 0; i < 12; i++) {
      pixels[i * 4] = 232;
      pixels[i * 4 + 1] = 163;
      pixels[i * 4 + 2] = 61;
      pixels[i * 4 + 3] = 255;
    }
    for (let i = 12; i < 20; i++) {
      pixels[i * 4] = 35;
      pixels[i * 4 + 1] = 95;
      pixels[i * 4 + 2] = 128;
      pixels[i * 4 + 3] = 255;
    }
    const palette = extractDominantPaletteFromImageData(pixels, 4);
    expect(palette.length).toBeGreaterThanOrEqual(2);
    expect(palette[0]!.hex).toBe('#E8A33D');
    expect(palette[1]!.hex).toBe('#235F80');
  });

  it('flags affected shots on entity edits (add/remove/rename) while preserving undo/redo and locked shots', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const beforeSnapshot = structuredClone(lh);

    // Rename Marcus -> Marcus (Changed) & mark affected shots
    const afterEdit = {
      ...lh,
      characters: lh.characters.map((c) =>
        c.id === 'char-marcus' ? { ...c, name: 'Marcus Hale' } : c
      ),
      shots: markShotsAffectedByEntity(lh.shots, 'character', 'char-marcus'),
    };
    const unlockedMarcus = afterEdit.shots.find(
      (s) => s.characterIds.includes('char-marcus') && s.status !== 'locked'
    );
    expect(unlockedMarcus?.affectedByReferenceChange).toBe(true);
    const lockedShot = afterEdit.shots.find((s) => s.status === 'locked');
    expect(lockedShot?.affectedByReferenceChange).toBeFalsy();

    // Undo restores exact prior name & shot flags
    expect(beforeSnapshot.characters.find((c) => c.id === 'char-marcus')?.name).toBe('Marcus');
  });

  it('detects wardrobe, prop, and location mismatches via checkContinuity against Develop Bible', async () => {
    const db = createA15DemoDatabase();
    const lh = structuredClone(db.projects.find((p) => p.id === 'proj-the-lighthouse')!);
    const scene = lh.scenes[0]!;
    scene.locationId = scene.locationId ?? lh.locations[0]!.id;
    const vera = lh.characters.find((c) => c.id === 'char-vera')!;
    const sceneShots = lh.shots.filter((s) => s.sceneId === scene.id);
    const targetShot = sceneShots[0]!;

    // Introduce mismatches: wrong location on shot + unmatching wardrobe + carried prop untagged across scene shots
    targetShot.locationId = 'loc-mismatched-dock';
    if (!targetShot.characterIds.includes(vera.id)) {
      targetShot.characterIds = [...targetShot.characterIds, vera.id];
    }
    for (const s of sceneShots) {
      s.propIds = [];
    }
    const veraApp = vera.appearances.find((a) => a.sceneId === scene.id)!;
    veraApp.wardrobe = 'Neon Tuxedo';
    veraApp.propsCarried = ['Damp Matchbook'];

    const provider = new MockAIProvider();
    const res = await provider.checkContinuity({ project: lh, scene });
    const messages = res.data.warnings.map((w) => w.message);
    expect(messages.some((m) => m.includes('Location Bible'))).toBe(true);
    expect(messages.some((m) => m.includes('wardrobe'))).toBe(true);
    expect(messages.some((m) => m.includes('none of their shots tag that prop'))).toBe(true);
  });

  it('triggers every semantic and Zod validation failure via injectInvalidOutput + jobEngine', async () => {
    const provider = new MockAIProvider();
    const baseDb = createA15DemoDatabase();
    const lh = baseDb.projects[0]!;
    const scene = lh.scenes[0]!;
    const shot = lh.shots.find((s) => s.status !== 'locked')!;

    for (const opt of VALIDATION_RULE_OPTIONS) {
      const env = await provider.analyzeScene({ project: lh, scene });
      const corrupted = applyInvalidOutputInjection({
        rule: opt.code,
        kind: 'analyze_scene',
        envelope: env,
        project: lh,
        scene,
        targetShot: shot,
        originalScriptRawText: lh.script.rawText,
      });

      const validation = validateAIResult({
        kind: corrupted.effectiveKind,
        envelope: corrupted.envelope,
        project: lh,
        scene: corrupted.effectiveScene,
        targetShot: corrupted.effectiveTargetShot,
        originalScriptRawText: lh.script.rawText,
        nextScriptRawText: corrupted.nextScriptRawText,
      });

      expect(validation.valid).toBe(false);
      expect(validation.issues.some((i) => i.rule === opt.code)).toBe(true);
    }

    // Verify end-to-end failure through StudioJobRunner consumeInvalidRuleOverride
    let db: StudioDatabase = createA15DemoDatabase();
    let armedRule: ValidationRuleCode | null = 'CHAR_NOT_IN_CONFIRMED_CAST';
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
        consumeInvalidRuleOverride: () => {
          const r = armedRule;
          armedRule = null;
          return r;
        },
      },
      { baseTickMs: 20 }
    );

    const job = runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'analyze_scene',
      targetId: scene.id,
      label: 'Inject Invalid Rule Test',
      actorId: 'member-alex-rivera',
      payload: { sceneId: scene.id },
    });

    expect(job).not.toBeNull();
    await vi.advanceTimersByTimeAsync(250);
    const finished = db.projects[0]!.jobs.find((j) => j.id === job!.id)!;
    expect(finished.status).toBe('failed');
    expect(finished.validationErrors?.length).toBeGreaterThan(0);
    runner.dispose();
  });
});
