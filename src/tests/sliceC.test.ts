import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createA15DemoDatabase } from '../data/a15BoardSeed';
import { MockAIProvider } from '../lib/ai/mockAiProvider';
import { GeminiProvider, GeminiProviderDisabledError } from '../lib/ai/geminiProvider';
import { validateAIResult, validateScriptImportPayload } from '../lib/ai/validators';
import { computeBackoffDelayMs, StudioJobRunner } from '../lib/jobs/jobEngine';
import type { GenerationJob, JobSpeed, StudioDatabase } from '../types/studio';

describe('Slice C: Mock AI Provider, Validators, and Job Runner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps GeminiProvider disabled with zero network calls in Demo Mode', async () => {
    const gemini = new GeminiProvider();
    const db = createA15DemoDatabase();
    const lh = db.projects[0]!;
    await expect(
      gemini.analyzeScene({ project: lh, scene: lh.scenes[0]! })
    ).rejects.toThrow(GeminiProviderDisabledError);
  });

  it('validates ScriptImportPayload with Zod and catches bad payloads', () => {
    const validRes = validateScriptImportPayload({
      title: 'Night Dispatch',
      format: 'fountain',
      rawText: 'INT. RAIL DISPATCH TOWER - NIGHT\nNORA\nTest.',
      versionLabel: 'Draft 1',
      scenes: [
        {
          tempId: 'sc-1',
          sceneNumber: '1',
          slugline: 'INT. RAIL DISPATCH TOWER - NIGHT',
          interiorExterior: 'INT',
          locationName: 'RAIL DISPATCH TOWER',
          timeOfDay: 'NIGHT',
          scriptStartLine: 1,
          scriptEndLine: 3,
          characterNames: ['NORA'],
          props: [],
          hasStandardPrefix: true,
          isEmpty: false,
        },
      ],
      cast: ['NORA'],
      locations: ['RAIL DISPATCH TOWER'],
      props: [],
    });
    expect(validRes.valid).toBe(true);

    const invalidRes = validateScriptImportPayload({
      title: '',
      format: 'fountain',
      rawText: '',
      versionLabel: 'Draft',
      scenes: [
        {
          tempId: 'sc-1',
          sceneNumber: '1',
          slugline: 'INT. TEST - NIGHT',
          interiorExterior: 'INT',
          locationName: 'TEST',
          timeOfDay: 'NIGHT',
          scriptStartLine: 10,
          scriptEndLine: 5,
          characterNames: [],
          props: [],
          hasStandardPrefix: true,
          isEmpty: false,
        },
      ],
      cast: [],
      locations: [],
      props: [],
    });
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.issues.some((i) => i.rule === 'ZOD_SCHEMA_INVALID')).toBe(true);
  });

  it('enforces all 7 semantic validator rules against AI outputs', async () => {
    const provider = new MockAIProvider();
    const db = createA15DemoDatabase();
    const lh = db.projects[0]!;
    const scene = lh.scenes[0]!;

    // Baseline valid analyze_scene + plan_shots
    const analysis = await provider.analyzeScene({ project: lh, scene });
    expect(
      validateAIResult({
        kind: 'analyze_scene',
        envelope: analysis,
        project: lh,
        scene,
        originalScriptRawText: lh.script.rawText,
      }).valid
    ).toBe(true);

    // Rule 1: CHAR_NOT_IN_CONFIRMED_CAST
    const badCastAnalysis = structuredClone(analysis);
    badCastAnalysis.data.beats[0]!.characterNames = ['UNINVITED GHOST'];
    const r1 = validateAIResult({
      kind: 'analyze_scene',
      envelope: badCastAnalysis,
      project: lh,
      scene,
      originalScriptRawText: lh.script.rawText,
    });
    expect(r1.valid).toBe(false);
    expect(r1.issues.some((i) => i.rule === 'CHAR_NOT_IN_CONFIRMED_CAST')).toBe(true);

    // Rule 2: DIALOGUE_NOT_IN_SCRIPT
    const plan = await provider.planShots({
      project: lh,
      scene,
      existingShots: lh.shots,
    });
    const badDialoguePlan = structuredClone(plan);
    badDialoguePlan.data.proposals[0]!.dialogue = 'VERA: Totally fabricated line never in script.';
    const r2 = validateAIResult({
      kind: 'plan_shots',
      envelope: badDialoguePlan,
      project: lh,
      scene,
      originalScriptRawText: lh.script.rawText,
    });
    expect(r2.valid).toBe(false);
    expect(r2.issues.some((i) => i.rule === 'DIALOGUE_NOT_IN_SCRIPT')).toBe(true);

    // Rule 3: UNGROUNDED_ENTITY (fails without creativeSuggestion, passes with creativeSuggestion)
    const badEntityPlan = structuredClone(plan);
    badEntityPlan.data.proposals[0]!.propNames = [
      { name: 'Laser Sabre', creativeSuggestion: false },
    ];
    const r3Fail = validateAIResult({
      kind: 'plan_shots',
      envelope: badEntityPlan,
      project: lh,
      scene,
      originalScriptRawText: lh.script.rawText,
    });
    expect(r3Fail.valid).toBe(false);
    expect(r3Fail.issues.some((i) => i.rule === 'UNGROUNDED_ENTITY')).toBe(true);

    badEntityPlan.data.proposals[0]!.propNames[0]!.creativeSuggestion = true;
    const r3Pass = validateAIResult({
      kind: 'plan_shots',
      envelope: badEntityPlan,
      project: lh,
      scene,
      originalScriptRawText: lh.script.rawText,
    });
    expect(r3Pass.valid).toBe(true);

    // Rule 4: UNSTABLE_OR_DUPLICATE_SHOT_ID
    const dupIdPlan = structuredClone(plan);
    if (dupIdPlan.data.proposals.length >= 2) {
      dupIdPlan.data.proposals[1]!.id = dupIdPlan.data.proposals[0]!.id;
    }
    const r4 = validateAIResult({
      kind: 'plan_shots',
      envelope: dupIdPlan,
      project: lh,
      scene,
      originalScriptRawText: lh.script.rawText,
    });
    expect(r4.valid).toBe(false);
    expect(r4.issues.some((i) => i.rule === 'UNSTABLE_OR_DUPLICATE_SHOT_ID')).toBe(true);

    // Rule 5: LOCKED_OR_APPROVED_PROTECTED (locked shot + approved CharacterReference IDs)
    const lockedShot = lh.shots.find((s) => s.status === 'locked')!;
    const frameForLocked = await provider.regenerateFrame({
      project: lh,
      shot: lockedShot,
      scene,
    });
    const r5Shot = validateAIResult({
      kind: 'regenerate_frame',
      envelope: frameForLocked,
      project: lh,
      scene,
      targetShot: lockedShot,
      originalScriptRawText: lh.script.rawText,
    });
    expect(r5Shot.valid).toBe(false);
    expect(r5Shot.issues.some((i) => i.rule === 'LOCKED_OR_APPROVED_PROTECTED')).toBe(true);

    const vera = lh.characters.find((c) => c.id === 'char-vera')!;
    const approvedRef = vera.references.find((r) => r.approved)!;
    const refSheet = await provider.buildReferenceSheet({
      project: lh,
      entityType: 'character',
      entityId: vera.id,
    });
    const badRefSheet = structuredClone(refSheet);
    badRefSheet.data.variations[0]!.refId = approvedRef.id;
    const r5Ref = validateAIResult({
      kind: 'build_reference_sheet',
      envelope: badRefSheet,
      project: lh,
      originalScriptRawText: lh.script.rawText,
    });
    expect(r5Ref.valid).toBe(false);
    expect(r5Ref.issues.some((i) => i.rule === 'LOCKED_OR_APPROVED_PROTECTED')).toBe(true);

    // Rule 6: MISSING_REVIEW_REASON
    const noReasonAnalysis = structuredClone(analysis);
    noReasonAnalysis.data.needsDirectorReview = true;
    noReasonAnalysis.data.reviewReason = '';
    const r6 = validateAIResult({
      kind: 'analyze_scene',
      envelope: noReasonAnalysis,
      project: lh,
      scene,
      originalScriptRawText: lh.script.rawText,
    });
    expect(r6.valid).toBe(false);
    expect(r6.issues.some((i) => i.rule === 'MISSING_REVIEW_REASON')).toBe(true);

    // Rule 7: SCRIPT_TEXT_MUTATED
    const r7 = validateAIResult({
      kind: 'analyze_scene',
      envelope: analysis,
      project: lh,
      scene,
      originalScriptRawText: lh.script.rawText,
      nextScriptRawText: `${lh.script.rawText}\nMUTATED`,
    });
    expect(r7.valid).toBe(false);
    expect(r7.issues.some((i) => i.rule === 'SCRIPT_TEXT_MUTATED')).toBe(true);
  });

  it('computes exponential backoff with jitter and runs idempotent jobs, cancellation, retry, and partial failures', async () => {
    const d1 = computeBackoffDelayMs(1, 400, 0.25, () => 0.5);
    const d2 = computeBackoffDelayMs(2, 400, 0.25, () => 0.5);
    const d3 = computeBackoffDelayMs(3, 400, 0.25, () => 0.5);
    expect(d1).toBe(450);
    expect(d2).toBe(900);
    expect(d3).toBe(1800);

    let db: StudioDatabase = createA15DemoDatabase();
    let forcedFailure = false;
    let offline = false;
    const speed: JobSpeed = 'fast';
    const toasts: GenerationJob[] = [];

    const runner = new StudioJobRunner(
      new MockAIProvider(),
      {
        getDb: () => db,
        updateDb: (updater) => {
          db = updater(db);
        },
        getSpeed: () => speed,
        isOffline: () => offline,
        consumeForcedFailure: () => {
          if (!forcedFailure) return false;
          forcedFailure = false;
          return true;
        },
        onFailureToast: (job) => toasts.push(job),
      },
      { baseTickMs: 50, baseBackoffMs: 100, rng: () => 0.25 }
    );

    // 1. Retry seeded failed job (job-lh-failed-2-3 on Shot 2/3)
    const initialCredits = db.workspace.creditBalance;
    const retried = runner.retryJob('job-lh-failed-2-3', 'member-alex-rivera', false);
    expect(retried?.status).toBe('queued');
    expect(retried?.attempt).toBe(2);

    await vi.advanceTimersByTimeAsync(500);
    const lhAfterRetry = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const retriedJob = lhAfterRetry.jobs.find((j) => j.id === 'job-lh-failed-2-3')!;
    expect(retriedJob.status).toBe('succeeded');
    expect(retriedJob.progress).toBe(100);
    const shot23 = lhAfterRetry.shots.find((s) => s.id === 'shot-lh-2-3')!;
    expect(shot23.frame.generationState).toBe('ready');
    expect(db.workspace.creditBalance).toBeLessThan(initialCredits);
    expect((db.usageLedger ?? []).some((u) => u.kind === 'generate_frame')).toBe(true);

    // 2. Idempotency key prevents duplicate queued/running/succeeded jobs
    const shot12 = lhAfterRetry.shots.find((s) => s.id === 'shot-lh-1-2')!;
    const j1 = runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'regenerate_frame',
      targetId: shot12.id,
      label: 'Regenerate 1/2',
      actorId: 'member-alex-rivera',
      idempotencyKey: 'idem-shot-1-2',
      payload: { shotId: shot12.id },
    });
    const j2 = runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'regenerate_frame',
      targetId: shot12.id,
      label: 'Regenerate 1/2',
      actorId: 'member-alex-rivera',
      idempotencyKey: 'idem-shot-1-2',
      payload: { shotId: shot12.id },
    });
    expect(j1?.id).toBe(j2?.id);

    // 3. Cancellation stops in-flight job cleanly
    expect(runner.cancelJob(j1!.id)).toBe(true);
    const cancelledJob = db.projects[0]!.jobs.find((j) => j.id === j1!.id)!;
    expect(cancelledJob.status).toBe('cancelled');

    // 4. Forced failure triggers toast + failed job, and autoRetryOnFailure exercises backoff timers
    forcedFailure = true;
    const autoJob = runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'summarize_scene',
      targetId: 'scene-lh-1',
      label: 'Summarize Sc 1',
      actorId: 'member-alex-rivera',
      idempotencyKey: 'idem-auto-sum-1',
      autoRetryOnFailure: true,
      payload: { sceneId: 'scene-lh-1' },
    });
    await vi.advanceTimersByTimeAsync(1500);
    const autoDone = db.projects[0]!.jobs.find((j) => j.id === autoJob!.id)!;
    expect(autoDone.status).toBe('succeeded');
    expect(autoDone.attempt).toBe(2);

    // 5. Offline failure emits toast and marks job failed when autoRetry is off
    offline = true;
    const offlineJob = runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'summarize_scene',
      targetId: 'scene-lh-2',
      label: 'Summarize Sc 2',
      actorId: 'member-alex-rivera',
      idempotencyKey: 'idem-offline-sum-2',
      payload: { sceneId: 'scene-lh-2' },
    });
    await vi.advanceTimersByTimeAsync(500);
    const failedOff = db.projects[0]!.jobs.find((j) => j.id === offlineJob!.id)!;
    expect(failedOff.status).toBe('failed');
    expect(toasts.some((t) => t.id === offlineJob!.id)).toBe(true);

    // 6. Partial failure in plan_shots marks individual failed shot without losing ready shots
    offline = false;
    const partialJob = runner.enqueueJob({
      projectId: 'proj-the-lighthouse',
      kind: 'plan_shots',
      targetId: 'scene-lh-3',
      label: 'Plan Sc 3 Partial',
      actorId: 'member-alex-rivera',
      idempotencyKey: 'idem-partial-sc3',
      payload: { sceneId: 'scene-lh-3', partialFailureShotIndex: 1 },
    });
    await vi.advanceTimersByTimeAsync(500);
    const lhPartial = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const pJob = lhPartial.jobs.find((j) => j.id === partialJob!.id)!;
    expect(pJob.status).toBe('succeeded');
    expect(pJob.partialSuccessMessage).toContain('failed');
    const sc3Shots = lhPartial.shots.filter((s) => s.sceneId === 'scene-lh-3');
    expect(sc3Shots.some((s) => s.frame.generationState === 'failed')).toBe(true);
    expect(sc3Shots.some((s) => s.frame.generationState === 'ready')).toBe(true);

    runner.dispose();
  });

  it('derives grounded beats and coverage shots end-to-end for Night Dispatch without mutating script.rawText', async () => {
    let db: StudioDatabase = createA15DemoDatabase();
    const ndBefore = db.projects.find((p) => p.id === 'proj-night-dispatch')!;
    const rawBefore = ndBefore.script.rawText;
    expect(ndBefore.scenes.length).toBeGreaterThan(0);
    const scene1 = ndBefore.scenes[0]!;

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

    const analyzeJob = runner.enqueueJob({
      projectId: 'proj-night-dispatch',
      kind: 'analyze_scene',
      targetId: scene1.id,
      label: 'Analyze Night Dispatch Sc 1',
      actorId: 'member-alex-rivera',
      payload: { sceneId: scene1.id },
    });
    expect(analyzeJob).not.toBeNull();
    await vi.advanceTimersByTimeAsync(400);

    const ndAnalyzed = db.projects.find((p) => p.id === 'proj-night-dispatch')!;
    const sc1Analyzed = ndAnalyzed.scenes.find((s) => s.id === scene1.id)!;
    expect(sc1Analyzed.beats.length).toBeGreaterThan(0);
    expect(ndAnalyzed.sceneStates.some((ss) => ss.sceneId === scene1.id)).toBe(true);
    expect(sc1Analyzed.beats.some((b) => b.scriptPassage.length > 5)).toBe(true);

    const planJob = runner.enqueueJob({
      projectId: 'proj-night-dispatch',
      kind: 'plan_shots',
      targetId: scene1.id,
      label: 'Plan Night Dispatch Sc 1',
      actorId: 'member-alex-rivera',
      payload: { sceneId: scene1.id },
    });
    expect(planJob).not.toBeNull();
    await vi.advanceTimersByTimeAsync(400);

    const ndPlanned = db.projects.find((p) => p.id === 'proj-night-dispatch')!;
    const sc1Shots = ndPlanned.shots.filter((s) => s.sceneId === scene1.id);
    expect(sc1Shots.length).toBeGreaterThanOrEqual(2);
    expect(sc1Shots.every((s) => s.frame.generationState === 'ready')).toBe(true);
    expect(sc1Shots.some((s) => s.dialogue.includes('Control, confirm freight'))).toBe(true);
    // Raw script text remains byte-for-byte identical
    expect(ndPlanned.script.rawText).toBe(rawBefore);

    runner.dispose();
  });
});
