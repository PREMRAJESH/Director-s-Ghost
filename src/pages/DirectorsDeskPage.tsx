import React, { useMemo, useState } from 'react';
import {
  Compass,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Flag,
  ArrowUpRight,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { useBoardController } from '../state/useBoardController';
import { canApprove, canEditShots, canRunAIJobs } from '../lib/permissions';
import { CinemaFrame } from '../components/ui/CinemaFrame';
import { CustomSelect, CustomTextInput } from '../components/ui/NleControls';
import { ScrubNumberField } from '../components/ui/ScrubNumberField';
import type { JobKind, ShotType } from '../types/studio';

const SHOT_TYPES: ShotType[] = ['WIDE', 'MS', 'CU', 'ECU', 'OTS', 'POV', 'INSERT', 'TWO-SHOT'];

function parseFocalMm(lens: string): number {
  const m = /(\d+)/.exec(lens);
  return m ? Number.parseInt(m[1]!, 10) : 35;
}

export const DirectorsDeskPage: React.FC = () => {
  const {
    activeProject,
    currentUser,
    updateDb,
    navigate,
    enqueueJob,
    retryJob,
    cancelJob,
    setJobsDrawerOpen,
  } = useStudio();
  const { selectShot, setActiveSceneFilter } = useBoardController();

  const scenes = useMemo(() => activeProject?.scenes ?? [], [activeProject?.scenes]);
  const [selectedSceneId, setSelectedSceneId] = useState<string>(() => scenes[0]?.id ?? '');

  if (!activeProject) return null;

  const activeScene =
    scenes.find((s) => s.id === selectedSceneId) ?? scenes[0] ?? null;

  const sceneState = activeProject.sceneStates.find(
    (ss) => ss.sceneId === activeScene?.id
  );
  const sceneShots = activeProject.shots.filter(
    (sh) => sh.sceneId === activeScene?.id
  );

  const canEdit = canEditShots(currentUser.role);
  const canApp = canApprove(currentUser.role);
  const canRun = canRunAIJobs(currentUser.role);

  const sceneJobs = activeScene
    ? activeProject.jobs.filter(
        (j) =>
          j.targetId === activeScene.id ||
          j.payload?.sceneId === activeScene.id
      )
    : [];
  const activeSceneJob = sceneJobs.find((j) => j.status === 'running' || j.status === 'queued');
  const failedSceneJob = sceneJobs.find((j) => j.status === 'failed');

  const triggerSceneJob = (kind: Extract<JobKind, 'analyze_scene' | 'plan_shots' | 'check_continuity'>) => {
    if (!activeScene || !canRun) return;
    const runningSame = sceneJobs.find(
      (j) => j.kind === kind && (j.status === 'running' || j.status === 'queued')
    );
    const doneCount = sceneJobs.filter(
      (j) => j.kind === kind && j.status === 'succeeded'
    ).length;
    const labelPrefix =
      kind === 'analyze_scene'
        ? 'Analyze Scene'
        : kind === 'plan_shots'
          ? 'Plan Coverage'
          : 'Check Continuity';
    enqueueJob({
      projectId: activeProject.id,
      kind,
      targetId: activeScene.id,
      label: `${labelPrefix} · Sc ${activeScene.sceneNumber}`,
      idempotencyKey: runningSame
        ? runningSame.idempotencyKey
        : `${activeProject.id}:${kind}:${activeScene.id}:run-${doneCount + 1}`,
      payload: { sceneId: activeScene.id },
    });
  };

  const toggleBeatReview = (beatId: string) => {
    if (!canEdit && !canApp) return;
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              scenes: p.scenes.map((sc) =>
                sc.id === activeScene?.id
                  ? {
                      ...sc,
                      beats: sc.beats.map((b) =>
                        b.id === beatId
                          ? { ...b, needsDirectorReview: !b.needsDirectorReview }
                          : b
                      ),
                    }
                  : sc
              ),
            }
          : p
      ),
    }));
  };

  const toggleWarningResolved = (warningId: string) => {
    if (!canEdit && !canApp) return;
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              scenes: p.scenes.map((sc) =>
                sc.id === activeScene?.id
                  ? {
                      ...sc,
                      continuityWarnings: sc.continuityWarnings.map((w) =>
                        w.id === warningId ? { ...w, resolved: !w.resolved } : w
                      ),
                    }
                  : sc
              ),
            }
          : p
      ),
    }));
  };

  const updateProposalField = (
    shotId: string,
    patch: Partial<{ type: ShotType; lens: string; duration: number; aiRationale: string }>
  ) => {
    if (!canEdit && !canApp) return;
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              shots: p.shots.map((sh) =>
                sh.id === shotId && sh.status !== 'locked' ? { ...sh, ...patch } : sh
              ),
            }
          : p
      ),
    }));
  };

  const acceptProposalToBoard = (shotId: string) => {
    if (!canEdit && !canApp) return;
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              shots: p.shots.map((sh) =>
                sh.id === shotId
                  ? {
                      ...sh,
                      status: sh.status === 'draft' ? 'approved' : sh.status,
                      needsDirectorReview: false,
                      aiSuggested: false,
                    }
                  : sh
              ),
            }
          : p
      ),
    }));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Sub-Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Compass size={14} className="text-[var(--accent-amber)] shrink-0" />
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            Director&apos;s Desk — Scene Analysis
          </span>
          {activeScene && (
            <span className="font-mono-tech text-[10px] text-[var(--text-label)] hidden lg:inline">
              {activeScene.beats.length} BEATS · {sceneShots.length} PROPOSALS
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {scenes.length > 0 && (
            <div className="w-[230px]">
              <CustomSelect<string>
                ariaLabel="Confirmed Scene Selector"
                compact
                value={activeScene?.id ?? ''}
                options={scenes.map((sc) => ({
                  value: sc.id,
                  label: `Sc ${sc.sceneNumber} · ${sc.slugline}`,
                }))}
                onChange={setSelectedSceneId}
              />
            </div>
          )}

          <button
            type="button"
            disabled={!activeScene || !canRun || Boolean(activeSceneJob)}
            onClick={() => triggerSceneJob('analyze_scene')}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Sparkles size={12} />
            <span>Analyze Scene</span>
          </button>

          <button
            type="button"
            disabled={!activeScene || !canRun || Boolean(activeSceneJob)}
            onClick={() => triggerSceneJob('plan_shots')}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Wand2 size={12} className="text-[var(--accent-amber)]" />
            <span>Plan Coverage</span>
          </button>

          <button
            type="button"
            disabled={!activeScene || !canRun || Boolean(activeSceneJob)}
            onClick={() => triggerSceneJob('check_continuity')}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <ShieldCheck size={12} className="text-[var(--accent-amber)]" />
            <span className="hidden xl:inline">Check Continuity</span>
            <span className="xl:hidden">Continuity</span>
          </button>
        </div>
      </div>

      {/* Per-Scene Active / Failed Job Strip */}
      {(activeSceneJob || failedSceneJob) && (
        <div className="shrink-0 px-3 py-1.5 bg-[var(--bg-raised)] border-b border-[var(--divider-dark)] flex items-center justify-between gap-3 text-[11px]">
          {activeSceneJob ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="font-mono-tech text-[10px] text-[var(--accent-amber)] font-semibold shrink-0">
                  RUNNING {activeSceneJob.progress}%
                </span>
                <span className="text-[var(--text-primary)] truncate">
                  {activeSceneJob.label ?? activeSceneJob.kind}
                </span>
                <div className="w-36 h-[5px] rounded-full bg-[var(--bg-app)] overflow-hidden shrink-0">
                  <div
                    className="h-full bg-[var(--accent-amber)] transition-all duration-150"
                    style={{ width: `${Math.max(8, activeSceneJob.progress)}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setJobsDrawerOpen(true)}
                  className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Jobs
                </button>
                <button
                  type="button"
                  onClick={() => cancelJob(activeSceneJob.id)}
                  className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </>
          ) : failedSceneJob ? (
            <>
              <div className="flex items-center gap-2 min-w-0 flex-1 text-[var(--status-failed)]">
                <AlertTriangle size={13} className="shrink-0" />
                <span className="font-semibold shrink-0">
                  {failedSceneJob.label ?? failedSceneJob.kind}:
                </span>
                <span className="truncate">{failedSceneJob.errorMessage}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setJobsDrawerOpen(true)}
                  className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-primary)] cursor-pointer"
                >
                  Inspect
                </button>
                <button
                  type="button"
                  disabled={!canRun}
                  onClick={() => retryJob(failedSceneJob.id)}
                  className="h-[22px] px-2.5 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                >
                  <RefreshCw size={11} />
                  <span>Retry</span>
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {!activeScene ? (
        <div className="flex-1 flex items-center justify-center text-[12px] text-[var(--text-muted)]">
          No scenes parsed yet. Confirm a script on the Script page first.
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Column: AI Summary, Geography & Continuity Warnings */}
          <aside className="w-[330px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] overflow-y-auto p-3 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
                  Scene Summary
                </span>
                <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[10px] text-[var(--accent-amber-strong)] inline-flex items-center gap-1">
                  <Sparkles size={10} />
                  AI SUMMARY
                </span>
              </div>
              <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-2 text-[12px]">
                <p className="text-[var(--text-primary)] leading-snug">{activeScene.summary}</p>
                {activeScene.aiSummary && (
                  <p className="text-[11px] text-[var(--text-label)] leading-snug pt-1.5 border-t border-[var(--divider-dark)]">
                    {activeScene.aiSummary}
                  </p>
                )}
              </div>
            </div>

            {/* Scene Geography & Blocking */}
            <div className="pt-3 border-t border-[var(--divider-dark)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] inline-flex items-center gap-1.5">
                  <MapPin size={12} className="text-[var(--accent-amber)]" />
                  Scene Geography
                </span>
                <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  {activeScene.timeOfDay}
                </span>
              </div>

              {sceneState ? (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-2 text-[11px]">
                  <div className="grid grid-cols-[78px_1fr] gap-1">
                    <span className="text-[var(--text-muted)]">Weather</span>
                    <span className="text-[var(--text-primary)]">{sceneState.weather}</span>
                    <span className="text-[var(--text-muted)]">Lighting</span>
                    <span className="text-[var(--text-primary)]">{sceneState.lightingCondition}</span>
                    <span className="text-[var(--text-muted)]">Blocking</span>
                    <span className="text-[var(--text-primary)]">{sceneState.blockingNotes}</span>
                  </div>
                  <div className="pt-2 border-t border-[var(--divider-dark)] space-y-1">
                    <span className="font-mono-tech text-[10px] text-[var(--text-muted)] block">
                      CHARACTER POSITIONS
                    </span>
                    {sceneState.characterPositions.map((cp) => {
                      const charName =
                        activeProject.characters.find((c) => c.id === cp.characterId)?.name ??
                        cp.characterId;
                      return (
                        <div
                          key={cp.characterId}
                          className="flex items-start justify-between gap-2 text-[11px]"
                        >
                          <span className="font-mono-tech text-[var(--accent-amber)] shrink-0">
                            {charName}
                          </span>
                          <span className="text-[var(--text-label)] text-right">{cp.position}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-muted)]">
                  No geography blocking recorded yet. Click &ldquo;Analyze Scene&rdquo; to build blocking notes.
                </div>
              )}
            </div>

            {/* Continuity Warnings */}
            <div className="pt-3 border-t border-[var(--divider-dark)] space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                Continuity Warnings ({activeScene.continuityWarnings.length})
              </span>
              {activeScene.continuityWarnings.length === 0 ? (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-muted)]">
                  No continuity flags in Sc {activeScene.sceneNumber}.
                </div>
              ) : (
                activeScene.continuityWarnings.map((w) => (
                  <div
                    key={w.id}
                    className={`p-2 rounded-[var(--radius-sm)] border text-[11px] space-y-1.5 ${
                      w.resolved
                        ? 'bg-[var(--surface-well)] border-[var(--divider-dark)] opacity-65'
                        : 'bg-[var(--status-failed-dim)] border-[rgba(224,108,102,0.45)]'
                    }`}
                  >
                    <div className="flex items-start gap-1.5">
                      <AlertTriangle
                        size={13}
                        className={w.resolved ? 'text-[var(--status-approved)]' : 'text-[var(--status-failed)]'}
                      />
                      <span className="text-[var(--text-primary)] leading-snug">{w.message}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech text-[10px] text-[var(--text-label)]">
                        {w.affectedShotIds.length} SHOT(S)
                      </span>
                      <button
                        type="button"
                        disabled={!canEdit && !canApp}
                        onClick={() => toggleWarningResolved(w.id)}
                        className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                      >
                        {w.resolved ? 'Reopen' : 'Mark Resolved'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>

          {/* Center Column: Dramatic Beats (Script Fact vs AI Suggestion) */}
          <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-3 space-y-2.5">
            <div className="flex items-center justify-between pb-1 border-b border-[var(--divider-dark)]">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
                Dramatic Beats &amp; Objectives ({activeScene.beats.length})
              </span>
              <div className="flex items-center gap-3 font-mono-tech text-[10px]">
                <span className="text-[var(--text-label)]">
                  ■ SOLID SLATE = SCRIPT FACT
                </span>
                <span className="text-[var(--accent-amber)]">
                  ┆ DASHED AMBER = AI SUGGESTION
                </span>
              </div>
            </div>

            {activeScene.beats.length === 0 ? (
              <div className="p-6 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] text-center space-y-2.5">
                <p className="text-[12px] text-[var(--text-muted)]">
                  No dramatic beats analyzed for Sc {activeScene.sceneNumber} yet.
                </p>
                <button
                  type="button"
                  disabled={!canRun || Boolean(activeSceneJob)}
                  onClick={() => triggerSceneJob('analyze_scene')}
                  className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1.5 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-45"
                >
                  <Sparkles size={12} />
                  <span>Run Analyze Scene</span>
                </button>
              </div>
            ) : (
              activeScene.beats.map((beat) => {
                const isAi = beat.sourceKind === 'ai_suggestion';
                return (
                  <div
                    key={beat.id}
                    className={`p-3 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2 ${
                      isAi
                        ? 'border-l-[3px] border-l-[var(--accent-amber)] border-dashed'
                        : 'border-l-[3px] border-l-[var(--status-locked)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-tech text-[11px] font-bold text-[var(--text-primary)]">
                          BEAT {beat.order} · {beat.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-[2px] font-mono-tech text-[10px] border ${
                            isAi
                              ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                              : 'bg-[var(--status-locked-dim)] border-[rgba(123,163,204,0.45)] text-[var(--status-locked)]'
                          }`}
                        >
                          {isAi ? 'AI SUGGESTION' : 'SCRIPT FACT'}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!canEdit && !canApp}
                        onClick={() => toggleBeatReview(beat.id)}
                        className={`h-[22px] px-2 rounded-[2px] border font-mono-tech text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                          beat.needsDirectorReview
                            ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                            : 'bg-[var(--surface-well)] border-[var(--divider-light)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Flag size={10} />
                        <span>{beat.needsDirectorReview ? 'NEEDS REVIEW' : 'Flag Review'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                        <span className="font-mono-tech text-[10px] text-[var(--text-muted)] block">
                          OBJECTIVE
                        </span>
                        <span className="text-[var(--text-primary)]">{beat.objective}</span>
                      </div>
                      <div className="p-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                        <span className="font-mono-tech text-[10px] text-[var(--text-muted)] block">
                          EMOTIONAL SHIFT
                        </span>
                        <span className="text-[var(--text-primary)]">{beat.emotionalTransition}</span>
                      </div>
                    </div>

                    <p className="font-mono-tech text-[11px] text-[var(--text-label)] italic">
                      &ldquo;{beat.scriptPassage}&rdquo;
                    </p>

                    {beat.needsDirectorReview && beat.reviewReason && (
                      <div className="text-[11px] text-[var(--accent-amber)] font-mono-tech">
                        Review note: {beat.reviewReason}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </main>

          {/* Right Column: Coverage Proposals & Accept to Board */}
          <aside className="w-[390px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0">
            <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Coverage Proposals ({sceneShots.length})
              </span>
              <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                EDIT &amp; ACCEPT TO BOARD
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
              {sceneShots.length === 0 ? (
                <div className="p-4 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-center space-y-2">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    No coverage shots planned for Sc {activeScene.sceneNumber} yet.
                  </p>
                  <button
                    type="button"
                    disabled={!canRun || Boolean(activeSceneJob)}
                    onClick={() => triggerSceneJob('plan_shots')}
                    className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    <Wand2 size={12} />
                    <span>Plan Coverage</span>
                  </button>
                </div>
              ) : (
                sceneShots.map((shot) => {
                  const ver = shot.frame.versions.find((v) => v.id === shot.frame.activeVersionId);
                  const frameAsset = activeProject.assets.find((a) => a.id === ver?.assetId);
                  const editable = (canEdit || canApp) && shot.status !== 'locked';

                  return (
                    <div
                      key={shot.id}
                      className={`p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border space-y-2 ${
                        shot.aiSuggested
                          ? 'border-[var(--accent-amber-border)] border-dashed'
                          : 'border-[var(--divider-dark)]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="w-[88px] shrink-0">
                          <CinemaFrame
                            asset={frameAsset}
                            assetId={ver?.assetId}
                            shotCode={shot.shotCode}
                            shotType={shot.type}
                            failed={shot.frame.generationState === 'failed'}
                            tiny
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-1 font-mono-tech text-[11px]">
                            <span className="font-semibold text-[var(--accent-amber)]">
                              {shot.shotCode} · {shot.type} · {shot.lens}
                            </span>
                            <span className="text-[10px] text-[var(--text-label)] uppercase">
                              {shot.status.replace('_', ' ')}
                            </span>
                          </div>

                          {/* Editable proposal controls before/after Accept */}
                          <div className="grid grid-cols-3 gap-1">
                            <CustomSelect<ShotType>
                              ariaLabel={`Proposal ${shot.shotCode} Type`}
                              compact
                              disabled={!editable}
                              value={shot.type}
                              options={SHOT_TYPES.map((t) => ({ value: t, label: t }))}
                              onChange={(type) => updateProposalField(shot.id, { type })}
                            />
                            <ScrubNumberField
                              ariaLabel={`Proposal ${shot.shotCode} Lens`}
                              value={parseFocalMm(shot.lens)}
                              min={14}
                              max={200}
                              step={1}
                              decimals={0}
                              unit="mm"
                              disabled={!editable}
                              onChange={(mm) =>
                                updateProposalField(shot.id, { lens: `${mm}mm` })
                              }
                            />
                            <ScrubNumberField
                              ariaLabel={`Proposal ${shot.shotCode} Duration`}
                              value={shot.duration}
                              min={0.5}
                              max={30}
                              step={0.5}
                              decimals={1}
                              unit="s"
                              disabled={!editable}
                              onChange={(duration) =>
                                updateProposalField(shot.id, { duration })
                              }
                            />
                          </div>

                          <CustomTextInput
                            ariaLabel={`Proposal ${shot.shotCode} Rationale`}
                            disabled={!editable}
                            value={shot.aiRationale}
                            onChange={(aiRationale) =>
                              updateProposalField(shot.id, { aiRationale })
                            }
                          />

                          <div className="flex items-center gap-1.5 pt-0.5">
                            <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-label)]">
                              {shot.aiSuggested ? 'AI COVERAGE' : 'DIRECTOR BLOCKED'}
                            </span>
                            {shot.needsDirectorReview && (
                              <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[10px] text-[var(--accent-amber-strong)]">
                                NEEDS REVIEW
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--divider-dark)]">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSceneFilter('all');
                            selectShot(shot.id, true);
                            navigate({
                              name: 'project',
                              projectId: activeProject.id,
                              stage: 'board',
                            });
                          }}
                          className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--border-bold)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Inspect on Board</span>
                          <ArrowUpRight size={12} />
                        </button>

                        <button
                          type="button"
                          disabled={(!canEdit && !canApp) || (!shot.aiSuggested && shot.status !== 'draft')}
                          onClick={() => acceptProposalToBoard(shot.id)}
                          className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <CheckCircle2 size={12} />
                          <span>
                            {!shot.aiSuggested && shot.status !== 'draft'
                              ? 'Accepted on Board'
                              : 'Accept to Board'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
