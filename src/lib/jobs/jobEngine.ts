import type { AIProvider, AIResultEnvelope } from '../ai/types';
import { validateAIResult, type ValidationRuleCode } from '../ai/validators';
import { applyInvalidOutputInjection } from '../ai/injectInvalidOutput';
import { applyValidatedAIResult } from './applyJobResult';
import type {
  ActivityEvent,
  GenerationJob,
  JobKind,
  JobSpeed,
  Project,
  StudioDatabase,
  UsageLedgerEntry,
} from '../../types/studio';
import {
  appendAuditEntries,
  buildAuditEntry,
  createNotificationWithPrefs,
} from '../collaboration/auditAndMembers';

export interface EnqueueJobRequest {
  projectId: string;
  kind: JobKind;
  targetId: string;
  label: string;
  actorId: string;
  idempotencyKey?: string;
  maxAttempts?: number;
  autoRetryOnFailure?: boolean;
  payload?: Record<string, string | number | boolean>;
}

export interface JobRunCallbacks {
  getDb: () => StudioDatabase | null;
  updateDb: (updater: (prev: StudioDatabase) => StudioDatabase) => void;
  getSpeed: () => JobSpeed;
  isOffline: () => boolean;
  isLocalOnlyAI?: () => boolean;
  consumeForcedFailure: () => boolean;
  consumeInvalidRuleOverride?: () => ValidationRuleCode | null;
  onFailureToast?: (job: GenerationJob) => void;
}

export const JOB_EXECUTION_TIMEOUT_MS = 25_000;

interface ActiveJobControl {
  cancelled: boolean;
  abortController: AbortController;
  timers: ReturnType<typeof setTimeout>[];
}

export function computeBackoffDelayMs(
  attempt: number,
  baseDelayMs = 400,
  jitterFraction = 0.25,
  rng: () => number = Math.random
): number {
  const exp = baseDelayMs * 2 ** Math.max(0, attempt - 1);
  const capped = Math.min(12_000, exp);
  const jitter = Math.round(capped * jitterFraction * rng());
  return capped + jitter;
}

export function getStepDelayMs(speed: JobSpeed, baseMsOverride?: number): number {
  if (typeof baseMsOverride === 'number') return baseMsOverride;
  switch (speed) {
    case 'fast':
      return 90;
    case 'slow':
      return 850;
    case 'normal':
    default:
      return 380;
  }
}

export class StudioJobRunner {
  private readonly provider: AIProvider;
  private readonly callbacks: JobRunCallbacks;
  private readonly activeControllers = new Map<string, ActiveJobControl>();
  private readonly baseTickOverride?: number;
  private readonly baseBackoffOverride?: number;
  private readonly rng: () => number;

  constructor(
    provider: AIProvider,
    callbacks: JobRunCallbacks,
    opts?: {
      baseTickMs?: number;
      baseBackoffMs?: number;
      rng?: () => number;
    }
  ) {
    this.provider = provider;
    this.callbacks = callbacks;
    this.baseTickOverride = opts?.baseTickMs;
    this.baseBackoffOverride = opts?.baseBackoffMs;
    this.rng = opts?.rng ?? Math.random;
  }

  enqueueJob(req: EnqueueJobRequest): GenerationJob | null {
    const db = this.callbacks.getDb();
    if (!db) return null;
    const project = db.projects.find((p) => p.id === req.projectId);
    if (!project) return null;

    const idempotencyKey =
      req.idempotencyKey ?? `${req.projectId}:${req.kind}:${req.targetId}`;

    // Idempotency guard: never duplicate an already queued, running, or recently succeeded job with same key
    const existing = project.jobs.find(
      (j) =>
        j.idempotencyKey === idempotencyKey &&
        (j.status === 'queued' || j.status === 'running' || j.status === 'succeeded')
    );
    if (existing) {
      return existing;
    }

    const now = new Date().toISOString();
    const job: GenerationJob = {
      id: `job-${Date.now().toString(36)}-${Math.floor(this.rng() * 10_000).toString(36)}`,
      projectId: req.projectId,
      kind: req.kind,
      targetId: req.targetId,
      label: req.label,
      status: 'queued',
      progress: 0,
      idempotencyKey,
      attempt: 1,
      maxAttempts: req.maxAttempts ?? 3,
      providerName: this.provider.name,
      modelVersion: this.provider.modelId,
      promptVersion: this.provider.promptVersion,
      creditCost: 0,
      payload: req.payload,
      createdAt: now,
      updatedAt: now,
    };

    this.callbacks.updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === req.projectId ? { ...p, jobs: [job, ...p.jobs] } : p
      ),
    }));

    this.scheduleExecution(job.id, req.actorId, Boolean(req.autoRetryOnFailure));
    return job;
  }

  retryJob(jobId: string, actorId: string, autoRetryOnFailure = false): GenerationJob | null {
    const db = this.callbacks.getDb();
    if (!db) return null;
    const project = db.projects.find((p) => p.jobs.some((j) => j.id === jobId));
    const job = project?.jobs.find((j) => j.id === jobId);
    if (!project || !job) return null;
    if (job.status === 'running' || job.status === 'queued') return job;

    const nextAttempt = job.attempt + 1;
    const now = new Date().toISOString();
    const updatedJob: GenerationJob = {
      ...job,
      status: 'queued',
      progress: 0,
      attempt: nextAttempt,
      maxAttempts: Math.max(job.maxAttempts, nextAttempt),
      errorMessage: undefined,
      validationErrors: undefined,
      retryAt: undefined,
      updatedAt: now,
    };

    this.callbacks.updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === project.id
          ? {
              ...p,
              jobs: p.jobs.map((j) => (j.id === jobId ? updatedJob : j)),
            }
          : p
      ),
    }));

    this.scheduleExecution(jobId, actorId, autoRetryOnFailure);
    return updatedJob;
  }

  cancelJob(jobId: string): boolean {
    const ctrl = this.activeControllers.get(jobId);
    if (ctrl) {
      ctrl.cancelled = true;
      ctrl.abortController.abort(new Error('Cancelled by user.'));
      for (const t of ctrl.timers) clearTimeout(t);
      this.activeControllers.delete(jobId);
    }

    const db = this.callbacks.getDb();
    const project = db?.projects.find((p) => p.jobs.some((j) => j.id === jobId));
    const job = project?.jobs.find((j) => j.id === jobId);
    if (!project || !job || (job.status !== 'queued' && job.status !== 'running')) {
      return false;
    }

    const now = new Date().toISOString();
    this.callbacks.updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === project.id
          ? {
              ...p,
              jobs: p.jobs.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      status: 'cancelled',
                      errorMessage: 'Cancelled by user.',
                      updatedAt: now,
                    }
                  : j
              ),
            }
          : p
      ),
    }));
    return true;
  }

  dispose(): void {
    for (const ctrl of this.activeControllers.values()) {
      ctrl.cancelled = true;
      ctrl.abortController.abort(new Error('Runner disposed.'));
      for (const t of ctrl.timers) clearTimeout(t);
    }
    this.activeControllers.clear();
  }

  private scheduleExecution(jobId: string, actorId: string, autoRetryOnFailure: boolean): void {
    const ctrl: ActiveJobControl = {
      cancelled: false,
      abortController: new AbortController(),
      timers: [],
    };
    this.activeControllers.set(jobId, ctrl);

    const stepMs = getStepDelayMs(this.callbacks.getSpeed(), this.baseTickOverride);

    const scheduleStep = (delay: number, fn: () => void) => {
      const timer = setTimeout(() => {
        if (!ctrl.cancelled) fn();
      }, delay);
      ctrl.timers.push(timer);
    };

    // Step 1: queued -> running (15%)
    scheduleStep(Math.max(10, Math.round(stepMs * 0.25)), () => {
      this.patchJob(jobId, { status: 'running', progress: 15 });

      // Step 2: 50% progress checkpoint
      scheduleStep(stepMs, () => {
        this.patchJob(jobId, { progress: 50 });

        // Step 3: 85% progress checkpoint
        scheduleStep(stepMs, () => {
          this.patchJob(jobId, { progress: 85 });

          // Step 4: Execute provider + Zod + Semantic Validators + Apply
          scheduleStep(stepMs, () => {
            void this.executeAndApply(jobId, actorId, autoRetryOnFailure, ctrl);
          });
        });
      });
    });
  }

  private async executeAndApply(
    jobId: string,
    actorId: string,
    autoRetryOnFailure: boolean,
    ctrl: ActiveJobControl
  ): Promise<void> {
    if (ctrl.cancelled) return;

    const db = this.callbacks.getDb();
    const project = db?.projects.find((p) => p.jobs.some((j) => j.id === jobId));
    const job = project?.jobs.find((j) => j.id === jobId);
    if (!db || !project || !job) {
      this.activeControllers.delete(jobId);
      return;
    }

    // Enforce local-only mode for any non-mock provider
    const isLocalProvider = this.provider.name.toLowerCase().includes('mock') || this.provider.name.toLowerCase().includes('local');
    if (this.callbacks.isLocalOnlyAI?.() && !isLocalProvider) {
      this.handleFailure(
        job,
        'Local-only / No external AI mode blocked an external provider call.',
        undefined,
        actorId,
        false,
        ctrl
      );
      return;
    }

    // Check simulated offline mode
    if (this.callbacks.isOffline()) {
      this.handleFailure(
        job,
        'Offline mode is active in Demo Controls — reconnect to run generation jobs.',
        undefined,
        actorId,
        autoRetryOnFailure,
        ctrl
      );
      return;
    }

    // Check Demo Controls forced failure injection
    if (this.callbacks.consumeForcedFailure()) {
      this.handleFailure(
        job,
        'Simulated failure injected via Demo Controls ("Force failure on next job").',
        undefined,
        actorId,
        autoRetryOnFailure,
        ctrl
      );
      return;
    }

    try {
      const originalRaw = project.script.rawText;
      const envelope = await this.invokeWithTimeout(project, job, ctrl.abortController.signal);
      if (ctrl.cancelled || ctrl.abortController.signal.aborted) return;

      const scene = this.resolveScene(project, job);
      const targetShot = project.shots.find((s) => s.id === job.targetId);
      const invalidRule = this.callbacks.consumeInvalidRuleOverride?.() ?? null;

      let validationKind = job.kind;
      let validationEnvelope = envelope;
      let validationScene = scene;
      let validationTargetShot = targetShot;
      let nextScriptRawText: string | undefined;

      if (invalidRule) {
        const injected = applyInvalidOutputInjection({
          rule: invalidRule,
          kind: job.kind,
          envelope,
          project,
          scene,
          targetShot,
          originalScriptRawText: originalRaw,
        });
        validationKind = injected.effectiveKind;
        validationEnvelope = injected.envelope;
        validationScene = injected.effectiveScene;
        validationTargetShot = injected.effectiveTargetShot;
        nextScriptRawText = injected.nextScriptRawText;
      }

      const validation = validateAIResult({
        kind: validationKind,
        envelope: validationEnvelope,
        project,
        scene: validationScene,
        targetShot: validationTargetShot,
        originalScriptRawText: originalRaw,
        nextScriptRawText,
      });

      if (!validation.valid) {
        const errorLines = validation.issues.map((iss) => `[${iss.rule}] ${iss.message}`);
        this.handleFailure(
          job,
          errorLines[0] ?? 'Semantic validation rejected AI output.',
          errorLines,
          actorId,
          false, // Never blindly auto-retry semantic/lock rule rejections
          ctrl
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const applied = applyValidatedAIResult({
        project,
        kind: job.kind,
        targetId: job.targetId,
        actorId,
        nowIso,
        envelope,
      });

      const creditCost = envelope.usageCost.credits;
      const ledgerEntry: UsageLedgerEntry = {
        id: `ul-${job.id}-a${job.attempt}`,
        projectId: project.id,
        label: job.label ?? `${job.kind} (${job.targetId})`,
        kind: job.kind,
        credits: creditCost,
        actorId,
        createdAt: nowIso,
      };

      const activity: ActivityEvent = {
        id: `act-${job.id}-a${job.attempt}`,
        projectId: project.id,
        actorId,
        action: `completed ${job.kind.replace(/_/g, ' ')}`,
        targetLabel: job.label ?? job.targetId,
        createdAt: nowIso,
      };

      const succeededJob: GenerationJob = {
        ...job,
        status: 'succeeded',
        progress: 100,
        providerName: envelope.providerName,
        modelVersion: envelope.modelId,
        promptVersion: envelope.promptVersion,
        creditCost,
        errorMessage: undefined,
        validationErrors: undefined,
        partialSuccessMessage: applied.partialSuccessMessage,
        updatedAt: nowIso,
      };

      this.callbacks.updateDb((prev) => {
        const actorMember = prev.workspace.members.find((m) => m.id === actorId) ?? {
          id: actorId,
          name: actorId,
          role: 'Director' as const,
        };
        let nextDb: StudioDatabase = {
          ...prev,
          workspace: {
            ...prev.workspace,
            creditBalance: Math.max(0, prev.workspace.creditBalance - creditCost),
          },
          usageLedger: [ledgerEntry, ...(prev.usageLedger ?? [])],
          projects: prev.projects.map((p) => {
            if (p.id !== project.id) return p;
            return {
              ...applied.project,
              jobs: p.jobs.map((j) => (j.id === job.id ? succeededJob : j)),
              activities: [activity, ...applied.project.activities],
            };
          }),
        };
        const audit = buildAuditEntry({
          db: nextDb,
          projectId: project.id,
          actor: actorMember,
          category: 'job',
          action: `completed AI job (${job.kind})`,
          entityType: 'job',
          entityId: job.id,
          entityLabel: job.label ?? job.targetId,
          beforeSummary: 'running',
          afterSummary: `succeeded (-${creditCost} cr)`,
        });
        nextDb = appendAuditEntries(nextDb, [audit]);
        return nextDb;
      });

      this.activeControllers.delete(jobId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected job execution failure.';
      this.handleFailure(job, msg, undefined, actorId, autoRetryOnFailure, ctrl);
    }
  }

  private handleFailure(
    job: GenerationJob,
    errorMessage: string,
    validationErrors: string[] | undefined,
    actorId: string,
    autoRetryOnFailure: boolean,
    ctrl: ActiveJobControl
  ): void {
    const nowIso = new Date().toISOString();

    if (autoRetryOnFailure && job.attempt < job.maxAttempts && !ctrl.cancelled) {
      const delayMs = computeBackoffDelayMs(
        job.attempt,
        this.baseBackoffOverride ?? 450,
        0.25,
        this.rng
      );
      const retryAt = new Date(Date.now() + delayMs).toISOString();
      const nextAttempt = job.attempt + 1;

      this.patchJob(job.id, {
        status: 'queued',
        progress: 0,
        attempt: nextAttempt,
        errorMessage: `${errorMessage} (Retrying attempt ${nextAttempt}/${job.maxAttempts} in ${delayMs}ms)`,
        validationErrors,
        retryAt,
        updatedAt: nowIso,
      });

      const t = setTimeout(() => {
        if (!ctrl.cancelled) {
          this.scheduleExecution(job.id, actorId, autoRetryOnFailure);
        }
      }, delayMs);
      ctrl.timers.push(t);
      return;
    }

    const failedJob: GenerationJob = {
      ...job,
      status: 'failed',
      progress: job.progress,
      errorMessage,
      validationErrors,
      updatedAt: nowIso,
    };

    // If single shot frame generation failed, reflect failure on the shot frame cleanly
    this.callbacks.updateDb((prev) => {
      const actorMember = prev.workspace.members.find((m) => m.id === actorId) ?? {
        id: actorId,
        name: actorId,
        role: 'Director' as const,
      };
      let nextDb: StudioDatabase = {
        ...prev,
        projects: prev.projects.map((p) => {
          if (p.id !== job.projectId) return p;
          const shots =
            job.kind === 'generate_frame' || job.kind === 'regenerate_frame'
              ? p.shots.map((s) =>
                  s.id === job.targetId && s.status !== 'locked'
                    ? {
                        ...s,
                        frame: {
                          ...s.frame,
                          generationState: 'failed' as const,
                          failureReason: errorMessage,
                        },
                      }
                    : s
                )
              : p.shots;
          return {
            ...p,
            shots,
            jobs: p.jobs.map((j) => (j.id === job.id ? failedJob : j)),
          };
        }),
      };

      nextDb = createNotificationWithPrefs(nextDb, {
        projectId: job.projectId,
        category: 'failed_job',
        title: `${job.label ?? job.kind} failed`,
        detail: errorMessage.slice(0, 120),
        routeHash: `#/projects/${job.projectId}/board`,
      });
      const audit = buildAuditEntry({
        db: nextDb,
        projectId: job.projectId,
        actor: actorMember,
        category: 'job',
        action: `AI job failed (${job.kind})`,
        entityType: 'job',
        entityId: job.id,
        entityLabel: job.label ?? job.targetId,
        beforeSummary: 'running',
        afterSummary: `failed: ${errorMessage.slice(0, 80)}`,
      });
      nextDb = appendAuditEntries(nextDb, [audit]);
      return nextDb;
    });

    this.activeControllers.delete(job.id);
    this.callbacks.onFailureToast?.(failedJob);
  }

  private patchJob(jobId: string, patch: Partial<GenerationJob>): void {
    const now = new Date().toISOString();
    this.callbacks.updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.jobs.some((j) => j.id === jobId)
          ? {
              ...p,
              jobs: p.jobs.map((j) =>
                j.id === jobId ? { ...j, ...patch, updatedAt: patch.updatedAt ?? now } : j
              ),
            }
          : p
      ),
    }));
  }

  private resolveScene(project: Project, job: GenerationJob) {
    const sceneId =
      typeof job.payload?.sceneId === 'string' ? job.payload.sceneId : job.targetId;
    return project.scenes.find((s) => s.id === sceneId);
  }

  private async invokeWithTimeout(
    project: Project,
    job: GenerationJob,
    signal: AbortSignal
  ): Promise<AIResultEnvelope<unknown>> {
    if (signal.aborted) {
      throw new Error('Job aborted before provider call.');
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;
    try {
      const racePromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Provider call timed out after ${JOB_EXECUTION_TIMEOUT_MS}ms.`));
        }, JOB_EXECUTION_TIMEOUT_MS);
        onAbort = () => reject(new Error('Job cancelled by user.'));
        signal.addEventListener('abort', onAbort, { once: true });
      });
      return await Promise.race([this.invokeProvider(project, job), racePromise]);
    } finally {
      if (timer) clearTimeout(timer);
      if (onAbort) signal.removeEventListener('abort', onAbort);
    }
  }

  private async invokeProvider(
    project: Project,
    job: GenerationJob
  ): Promise<AIResultEnvelope<unknown>> {
    switch (job.kind) {
      case 'analyze_scene': {
        const scene = this.resolveScene(project, job);
        if (!scene) throw new Error(`Scene ${job.targetId} not found.`);
        return this.provider.analyzeScene({ project, scene });
      }
      case 'plan_shots': {
        const scene = this.resolveScene(project, job);
        if (!scene) throw new Error(`Scene ${job.targetId} not found.`);
        const partialIdx =
          typeof job.payload?.partialFailureShotIndex === 'number'
            ? job.payload.partialFailureShotIndex
            : undefined;
        return this.provider.planShots({
          project,
          scene,
          existingShots: project.shots,
          partialFailureShotIndex: partialIdx,
        });
      }
      case 'build_reference_sheet': {
        const entityTypeRaw = job.payload?.entityType;
        const entityType =
          entityTypeRaw === 'location' || entityTypeRaw === 'prop'
            ? entityTypeRaw
            : 'character';
        return this.provider.buildReferenceSheet({
          project,
          entityType,
          entityId: job.targetId,
        });
      }
      case 'generate_frame': {
        const shot = project.shots.find((s) => s.id === job.targetId);
        if (!shot) throw new Error(`Shot ${job.targetId} not found.`);
        const scene = project.scenes.find((sc) => sc.id === shot.sceneId);
        return this.provider.generateFrame({
          project,
          shot,
          scene,
          note: typeof job.payload?.note === 'string' ? job.payload.note : undefined,
        });
      }
      case 'regenerate_frame': {
        const shot = project.shots.find((s) => s.id === job.targetId);
        if (!shot) throw new Error(`Shot ${job.targetId} not found.`);
        const scene = project.scenes.find((sc) => sc.id === shot.sceneId);
        return this.provider.regenerateFrame({
          project,
          shot,
          scene,
          note: typeof job.payload?.note === 'string' ? job.payload.note : undefined,
        });
      }
      case 'summarize_scene': {
        const scene = this.resolveScene(project, job);
        if (!scene) throw new Error(`Scene ${job.targetId} not found.`);
        return this.provider.summarizeScene({ project, scene });
      }
      case 'check_continuity': {
        const scene = this.resolveScene(project, job);
        if (!scene) throw new Error(`Scene ${job.targetId} not found.`);
        return this.provider.checkContinuity({ project, scene });
      }
    }
  }
}
