import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Lock,
  PanelRightClose,
  RefreshCw,
  RotateCcw,
  Sparkles,
  FileText,
  MessageSquare,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  Columns2,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { useBoardController } from '../../state/useBoardController';
import { canApprove, canEditShots, canLock, canRunAIJobs } from '../../lib/permissions';
import { ScrubNumberField } from '../ui/ScrubNumberField';
import {
  CustomSelect,
  CustomTextArea,
  CustomTextInput,
  CustomToggle,
} from '../ui/NleControls';
import type { ApprovalStatus, Movement, ShotType } from '../../types/studio';

const SHOT_TYPES: ShotType[] = ['WIDE', 'MS', 'CU', 'ECU', 'OTS', 'POV', 'INSERT', 'TWO-SHOT'];
const MOVEMENTS: Movement[] = ['STATIC', 'PAN', 'TILT', 'DOLLY', 'HANDHELD', 'CRANE', 'TRACK'];
const APERTURES = ['T1.4', 'T2.0', 'T2.8', 'T4.0', 'T5.6'];

function parseFocalMm(lens: string): number {
  const m = /(\d+)/.exec(lens);
  return m ? Number.parseInt(m[1]!, 10) : 35;
}

export const InspectorPanel: React.FC = () => {
  const {
    activeProject,
    currentUser,
    updateBoardLayout,
    enqueueJob,
    retryJob,
    navigate,
  } = useStudio();
  const {
    selectedShot,
    updateShot,
    resetShotSection,
    setShotStatus,
    toggleShotNeedsReview,
    deleteShot,
    acceptFrameVersion,
  } = useBoardController();

  const [openSections, setOpenSections] = useState({
    shot: true,
    camera: true,
    story: true,
    entities: true,
    lighting: true,
    continuity: true,
    versions: true,
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingOverwriteVerId, setPendingOverwriteVerId] = useState<string | null>(null);
  const [versionNotice, setVersionNotice] = useState<string | null>(null);

  const toggle = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (!activeProject) return null;

  if (!selectedShot) {
    return (
      <aside className="h-full bg-[var(--surface-panel)] flex flex-col">
        <div className="h-[28px] px-2.5 panel-header-bar flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
            Inspector
          </span>
          <button
            type="button"
            onClick={() => updateBoardLayout({ showInspector: false })}
            aria-label="Collapse Inspector"
            className="h-[20px] w-[20px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <PanelRightClose size={14} />
          </button>
        </div>
        <div className="p-3 text-[12px] text-[var(--text-label)]">Select a shot to inspect.</div>
      </aside>
    );
  }

  const isLocked = selectedShot.status === 'locked';
  const canEdit = canEditShots(currentUser.role) && !isLocked;
  const canApp = canApprove(currentUser.role) || canEditShots(currentUser.role);
  const canLk = canLock(currentUser.role);
  const canRun = canRunAIJobs(currentUser.role) && !isLocked;
  const focalMm = parseFocalMm(selectedShot.lens);

  const shotScene = activeProject.scenes.find((sc) => sc.id === selectedShot.sceneId);
  const shotWarnings = (shotScene?.continuityWarnings ?? []).filter(
    (w) =>
      !w.resolved &&
      (w.affectedShotIds.length === 0 || w.affectedShotIds.includes(selectedShot.id))
  );
  const shotCommentsCount = activeProject.comments.filter(
    (c) => c.targetType === 'shot' && c.targetId === selectedShot.id
  ).length;

  const shotJobs = activeProject.jobs.filter(
    (j) =>
      (j.kind === 'generate_frame' || j.kind === 'regenerate_frame') &&
      j.targetId === selectedShot.id
  );
  const activeShotJob = shotJobs.find((j) => j.status === 'running' || j.status === 'queued');
  const failedShotJob = shotJobs.find((j) => j.status === 'failed');

  const triggerFrameRegenerate = () => {
    if (!canRun || activeShotJob) return;
    if (selectedShot.frame.generationState === 'failed' && failedShotJob) {
      retryJob(failedShotJob.id);
      return;
    }
    const kind =
      selectedShot.frame.generationState === 'failed' ? 'generate_frame' : 'regenerate_frame';
    const doneCount = shotJobs.filter((j) => j.status === 'succeeded').length;
    enqueueJob({
      projectId: activeProject.id,
      kind,
      targetId: selectedShot.id,
      label: `${kind === 'generate_frame' ? 'Generate' : 'Regenerate'} Frame · ${selectedShot.shotCode} ${selectedShot.type}`,
      idempotencyKey: `${activeProject.id}:${kind}:${selectedShot.id}:v${selectedShot.frame.versions.length + doneCount + 1}`,
      payload: { shotId: selectedShot.id },
    });
  };

  const triggerContinuityCheck = () => {
    if (!shotScene || !canRunAIJobs(currentUser.role)) return;
    const doneCount = activeProject.jobs.filter(
      (j) => j.kind === 'check_continuity' && j.targetId === shotScene.id && j.status === 'succeeded'
    ).length;
    enqueueJob({
      projectId: activeProject.id,
      kind: 'check_continuity',
      targetId: shotScene.id,
      label: `Continuity Check · Sc ${shotScene.sceneNumber}`,
      idempotencyKey: `${activeProject.id}:check_continuity:${shotScene.id}:ins-${doneCount + 1}`,
      payload: { sceneId: shotScene.id },
    });
  };

  const toggleCharacterLink = (charId: string) => {
    if (!canEdit) return;
    updateShot(selectedShot.id, (s) => {
      const exists = s.characterIds.includes(charId);
      return {
        ...s,
        characterIds: exists
          ? s.characterIds.filter((id) => id !== charId)
          : [...s.characterIds, charId],
      };
    });
  };

  const togglePropLink = (propId: string) => {
    if (!canEdit) return;
    updateShot(selectedShot.id, (s) => {
      const exists = s.propIds.includes(propId);
      return {
        ...s,
        propIds: exists ? s.propIds.filter((id) => id !== propId) : [...s.propIds, propId],
      };
    });
  };

  const handleSelectFrameVersion = (verId: string, forceOverwrite = false) => {
    const res = acceptFrameVersion(selectedShot.id, verId, forceOverwrite);
    if (!res.changed) {
      if (selectedShot.status === 'approved' && !forceOverwrite) {
        setPendingOverwriteVerId(verId);
      }
      setVersionNotice(res.reason ?? 'Could not switch version.');
      return;
    }
    setPendingOverwriteVerId(null);
    setVersionNotice(null);
  };

  const renderSectionBar = (
    key: keyof typeof openSections,
    title: string,
    resetKey?: 'shot' | 'camera' | 'story' | 'lighting' | 'continuity'
  ) => (
    <div className="h-[26px] px-2.5 bg-[var(--surface-header)] border-t border-[var(--header-top-highlight)] border-b border-[var(--divider-dark)] flex items-center justify-between">
      <button
        type="button"
        onClick={() => toggle(key)}
        className="flex-1 h-full flex items-center gap-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-[var(--text-primary)] cursor-pointer"
      >
        {openSections[key] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span>{title}</span>
      </button>
      {resetKey && (
        <button
          type="button"
          disabled={!canEdit}
          title={`Reset ${title}`}
          aria-label={`Reset ${title}`}
          onClick={() => resetShotSection(selectedShot.id, resetKey)}
          className="h-[20px] w-[20px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <RotateCcw size={13} />
        </button>
      )}
    </div>
  );

  return (
    <aside
      aria-label="Shot Inspector"
      className="h-full bg-[var(--surface-panel)] flex flex-col min-h-0 overflow-hidden"
    >
      {/* Panel Header */}
      <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            Inspector · {selectedShot.shotCode}
          </span>
          {isLocked && (
            <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] text-[var(--status-locked)]">
              <Lock size={12} />
              LOCKED
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Open shot comments in Review"
            onClick={() =>
              navigate({
                name: 'project',
                projectId: activeProject.id,
                stage: 'review',
                focusShotId: selectedShot.id,
              })
            }
            className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-label)] hover:text-[var(--accent-amber)] inline-flex items-center gap-1 cursor-pointer"
          >
            <MessageSquare size={10} />
            <span>{shotCommentsCount}</span>
          </button>
          <button
            type="button"
            onClick={() => updateBoardLayout({ showInspector: false })}
            title="Collapse Inspector"
            aria-label="Collapse Inspector"
            className="h-[20px] w-[20px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer shrink-0"
          >
            <PanelRightClose size={14} />
          </button>
        </div>
      </div>

      {/* Scrollable Sections */}
      <div className="flex-1 min-h-0 overflow-y-auto text-[12px]">
        {/* Section: Shot */}
        <section>
          {renderSectionBar('shot', 'Shot', 'shot')}
          {openSections.shot && (
            <div className="p-2.5 space-y-2">
              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Shot Type</span>
                <CustomSelect<ShotType>
                  ariaLabel="Shot Type"
                  disabled={!canEdit}
                  value={selectedShot.type}
                  options={SHOT_TYPES.map((t) => ({ value: t, label: t }))}
                  onChange={(type) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, type }))
                  }
                />
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Status</span>
                <CustomSelect<ApprovalStatus>
                  ariaLabel="Shot Status"
                  disabled={(!canApp && !canLk) || (isLocked && !canLk)}
                  value={selectedShot.status}
                  options={[
                    { value: 'draft', label: 'Draft' },
                    { value: 'in_review', label: 'In Review' },
                    { value: 'approved', label: 'Approved', disabled: !canApp },
                    { value: 'locked', label: 'Locked', disabled: !canLk },
                  ]}
                  onChange={(status) => setShotStatus(selectedShot.id, status)}
                />
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Duration</span>
                <ScrubNumberField
                  ariaLabel="Shot Duration"
                  value={selectedShot.duration}
                  min={0.5}
                  max={30}
                  step={0.5}
                  decimals={1}
                  unit="s"
                  disabled={!canEdit}
                  onChange={(next) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, duration: next }))
                  }
                />
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Pacing Score</span>
                <ScrubNumberField
                  ariaLabel="Pacing Score"
                  value={selectedShot.pacingScore}
                  min={0}
                  max={100}
                  step={1}
                  decimals={0}
                  unit="pts"
                  disabled={!canEdit}
                  onChange={(next) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, pacingScore: next }))
                  }
                />
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Review Flag</span>
                <div className="flex items-center justify-between gap-2">
                  <CustomToggle
                    ariaLabel="Needs Director Review"
                    checked={selectedShot.needsDirectorReview}
                    disabled={!canApp}
                    onChange={() => toggleShotNeedsReview(selectedShot.id)}
                  />
                  <span
                    className={`px-1.5 py-0.5 rounded-[2px] border font-mono-tech text-[10px] ${
                      selectedShot.needsDirectorReview
                        ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                        : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-muted)]'
                    }`}
                  >
                    {selectedShot.needsDirectorReview ? 'Flagged' : 'Clear'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Review Reason</span>
                <CustomTextInput
                  ariaLabel="Review Reason"
                  disabled={!canEdit}
                  placeholder="Optional director note…"
                  value={selectedShot.reviewReason ?? ''}
                  onChange={(val) =>
                    updateShot(selectedShot.id, (s) => ({
                      ...s,
                      reviewReason: val,
                    }))
                  }
                />
              </div>
            </div>
          )}
        </section>

        {/* Section: Camera & Lens */}
        <section>
          {renderSectionBar('camera', 'Camera & Lens', 'camera')}
          {openSections.camera && (
            <div className="p-2.5 space-y-2">
              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Focal Length</span>
                <ScrubNumberField
                  ariaLabel="Focal Length"
                  value={focalMm}
                  min={14}
                  max={200}
                  step={1}
                  decimals={0}
                  unit="mm"
                  disabled={!canEdit}
                  onChange={(next) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, lens: `${next}mm` }))
                  }
                />
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Aperture</span>
                <CustomSelect<string>
                  ariaLabel="Aperture"
                  disabled={!canEdit}
                  value={selectedShot.aperture}
                  options={APERTURES.map((ap) => ({ value: ap, label: ap }))}
                  onChange={(aperture) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, aperture }))
                  }
                />
              </div>

              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">Movement</span>
                <CustomSelect<Movement>
                  ariaLabel="Camera Movement"
                  disabled={!canEdit}
                  value={selectedShot.movement}
                  options={MOVEMENTS.map((mv) => ({ value: mv, label: mv }))}
                  onChange={(movement) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, movement }))
                  }
                />
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Camera Note
                </span>
                <CustomTextArea
                  ariaLabel="Camera Note"
                  rows={2}
                  disabled={!canEdit}
                  value={selectedShot.cameraNote}
                  onChange={(cameraNote) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, cameraNote }))
                  }
                />
              </div>
            </div>
          )}
        </section>

        {/* Section: Story & Blocking + Source Passage */}
        <section>
          {renderSectionBar('story', 'Story & Blocking', 'story')}
          {openSections.story && (
            <div className="p-2.5 space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--text-label)]">
                    Source Passage
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      navigate({
                        name: 'project',
                        projectId: activeProject.id,
                        stage: 'script',
                        focusShotId: selectedShot.id,
                      })
                    }
                    className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[9px] text-[var(--accent-amber)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText size={10} />
                    <span>Open Source Passage</span>
                  </button>
                </div>
                <p className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[12px] text-[var(--text-primary)] leading-snug selectable-text">
                  {selectedShot.scriptPassage}
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Dialogue / Action Line
                </span>
                <CustomTextInput
                  ariaLabel="Shot Dialogue"
                  disabled={!canEdit}
                  placeholder="CHARACTER: Dialogue line…"
                  value={selectedShot.dialogue}
                  onChange={(dialogue) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, dialogue }))
                  }
                />
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Composition &amp; Blocking
                </span>
                <CustomTextArea
                  ariaLabel="Composition and Blocking"
                  rows={2}
                  disabled={!canEdit}
                  value={selectedShot.compositionBlocking}
                  onChange={(compositionBlocking) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, compositionBlocking }))
                  }
                />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Performance
                </span>
                <CustomTextArea
                  ariaLabel="Performance Note"
                  rows={2}
                  disabled={!canEdit}
                  value={selectedShot.performanceNote}
                  onChange={(performanceNote) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, performanceNote }))
                  }
                />
              </div>
            </div>
          )}
        </section>

        {/* Section: Bible Entities (Characters, Props, Location) */}
        <section>
          {renderSectionBar('entities', 'Cast, Props & Location')}
          {openSections.entities && (
            <div className="p-2.5 space-y-2.5">
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Location (Develop Bible)
                </span>
                <CustomSelect<string>
                  ariaLabel="Shot Location"
                  disabled={!canEdit}
                  value={selectedShot.locationId ?? ''}
                  options={[
                    { value: '', label: 'Unassigned Location' },
                    ...activeProject.locations.map((loc) => ({
                      value: loc.id,
                      label: loc.name,
                    })),
                  ]}
                  onChange={(locId) =>
                    updateShot(selectedShot.id, (s) => ({
                      ...s,
                      locationId: locId || undefined,
                    }))
                  }
                />
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Characters in Frame ({selectedShot.characterIds.length})
                </span>
                {activeProject.characters.length === 0 ? (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    No characters in Develop Bible.
                  </span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {activeProject.characters.map((ch) => {
                      const active = selectedShot.characterIds.includes(ch.id);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => toggleCharacterLink(ch.id)}
                          className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-mono-tech cursor-pointer disabled:opacity-45 ${
                            active
                              ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)] font-semibold'
                              : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {ch.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Props in Frame ({selectedShot.propIds.length})
                </span>
                {activeProject.props.length === 0 ? (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    No props in Develop Bible.
                  </span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {activeProject.props.map((pr) => {
                      const active = selectedShot.propIds.includes(pr.id);
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => togglePropLink(pr.id)}
                          className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-mono-tech cursor-pointer disabled:opacity-45 ${
                            active
                              ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)] font-semibold'
                              : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {pr.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Section: Lighting & Color Swatches */}
        <section>
          {renderSectionBar('lighting', 'Lighting & Palette', 'lighting')}
          {openSections.lighting && (
            <div className="p-2.5 space-y-2">
              <CustomTextArea
                ariaLabel="Lighting Note"
                rows={2}
                disabled={!canEdit}
                value={selectedShot.lightingNote}
                onChange={(lightingNote) =>
                  updateShot(selectedShot.id, (s) => ({ ...s, lightingNote }))
                }
              />

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Project Color Swatches
                </span>
                <div className="grid grid-cols-6 gap-1">
                  {activeProject.styleGuide.palette.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      disabled={!canEdit}
                      title={`${swatch.label} (${swatch.hex})`}
                      onClick={() =>
                        updateShot(selectedShot.id, (s) => ({
                          ...s,
                          lightingNote: s.lightingNote.includes(swatch.label)
                            ? s.lightingNote
                            : `${s.lightingNote} [${swatch.label}]`,
                        }))
                      }
                      className="h-[22px] rounded-[var(--radius-sm)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] active:scale-95 cursor-pointer disabled:cursor-not-allowed"
                      style={{ backgroundColor: swatch.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Section: Continuity & Camera Rationale */}
        <section>
          {renderSectionBar('continuity', 'Continuity & Notes', 'continuity')}
          {openSections.continuity && (
            <div className="p-2.5 space-y-2">
              <div className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-label)]">AI Suggested</span>
                <CustomToggle
                  ariaLabel="AI Suggested"
                  checked={selectedShot.aiSuggested}
                  disabled={!canEdit}
                  label={selectedShot.aiSuggested ? 'Yes' : 'Director Authored'}
                  onChange={(aiSuggested) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, aiSuggested }))
                  }
                />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Camera Rationale
                </span>
                <CustomTextArea
                  ariaLabel="Camera Rationale"
                  rows={2}
                  disabled={!canEdit}
                  value={selectedShot.aiRationale}
                  onChange={(aiRationale) =>
                    updateShot(selectedShot.id, (s) => ({ ...s, aiRationale }))
                  }
                />
              </div>

              <div className="pt-1 border-t border-[var(--divider-dark)] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[10px] text-[var(--text-muted)] uppercase">
                    Continuity Warnings ({shotWarnings.length})
                  </span>
                  <button
                    type="button"
                    disabled={!canRunAIJobs(currentUser.role) || !shotScene}
                    onClick={triggerContinuityCheck}
                    className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[9px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <ShieldCheck size={10} className="text-[var(--accent-amber)]" />
                    <span>Check</span>
                  </button>
                </div>

                {shotWarnings.length === 0 ? (
                  <div className="text-[11px] text-[var(--text-muted)]">
                    No active continuity warnings on this shot.
                  </div>
                ) : (
                  <div className="space-y-1">
                    {shotWarnings.map((w) => (
                      <div
                        key={w.id}
                        className="p-1.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] text-[11px] text-[var(--accent-amber-strong)] flex items-start gap-1.5"
                      >
                        <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                        <span className="leading-snug">{w.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Section: Frame Versions */}
        <section>
          {renderSectionBar('versions', `Frame Versions (${selectedShot.frame.versions.length})`)}
          {openSections.versions && (
            <div className="p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!canRun || Boolean(activeShotJob)}
                  onClick={triggerFrameRegenerate}
                  className="flex-1 h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {selectedShot.frame.generationState === 'failed' ? (
                    <>
                      <RefreshCw size={12} />
                      <span>Retry Frame</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={12} />
                      <span>Regenerate Frame</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => updateBoardLayout({ centerMode: 'compare' })}
                  title="Open A/B Frame Compare"
                  className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Columns2 size={12} />
                  <span>Compare</span>
                </button>
              </div>

              {activeShotJob && (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--accent-amber-border)] space-y-1">
                  <div className="flex items-center justify-between font-mono-tech text-[10px] text-[var(--accent-amber)]">
                    <span>RENDERING PASS…</span>
                    <span>{activeShotJob.progress}%</span>
                  </div>
                  <div className="h-[4px] w-full rounded-full bg-[var(--bg-app)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent-amber)] transition-all duration-150"
                      style={{ width: `${Math.max(8, activeShotJob.progress)}%` }}
                    />
                  </div>
                </div>
              )}

              {selectedShot.affectedByReferenceChange && !activeShotJob && (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] text-[11px] text-[var(--accent-amber-strong)] leading-snug">
                  Develop reference sheet changed — regenerate this frame to sync continuity.
                </div>
              )}

              {selectedShot.frame.generationState === 'failed' && !activeShotJob && (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[rgba(224,108,102,0.45)] text-[11px] text-[var(--status-failed)] leading-snug">
                  {selectedShot.frame.failureReason ?? 'Frame generation failed.'}
                </div>
              )}

              {versionNotice && (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[rgba(217,100,94,0.45)] text-[11px] text-[var(--status-failed)] space-y-1.5">
                  <div>{versionNotice}</div>
                  {pendingOverwriteVerId && selectedShot.status === 'approved' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectFrameVersion(pendingOverwriteVerId, true)}
                        className="h-[20px] px-2 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] cursor-pointer"
                      >
                        Confirm Overwrite
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingOverwriteVerId(null);
                          setVersionNotice(null);
                        }}
                        className="h-[20px] px-2 rounded-[2px] bg-[var(--surface-well)] text-[10px] text-[var(--text-label)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1">
                {selectedShot.frame.versions.map((ver) => {
                  const active = ver.id === selectedShot.frame.activeVersionId;
                  return (
                    <button
                      key={ver.id}
                      type="button"
                      disabled={isLocked || (!canEdit && !canApp)}
                      onClick={() => handleSelectFrameVersion(ver.id, false)}
                      className={`w-full h-[26px] px-2 rounded-[var(--radius-sm)] border flex items-center justify-between text-[11px] cursor-pointer active:bg-[var(--bg-active)] disabled:cursor-not-allowed ${
                        active
                          ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)] font-medium'
                          : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:border-[var(--border-bold)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="truncate">
                        v{ver.versionNumber} · {ver.note}
                      </span>
                      <span className="font-mono-tech text-[10px]">
                        {active ? 'ACTIVE' : 'SELECT'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Danger Zone: Delete Shot with Inline Confirm */}
        <section className="p-2.5 border-t border-[var(--divider-dark)]">
          {!confirmDelete ? (
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => setConfirmDelete(true)}
              className="w-full h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--status-failed)] text-[11px] text-[var(--status-failed)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Trash2 size={12} />
              <span>{isLocked ? 'Locked Shot Protected' : 'Delete Shot'}</span>
            </button>
          ) : (
            <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[rgba(217,100,94,0.45)] space-y-2">
              <div className="text-[11px] text-[var(--text-primary)]">
                Delete {selectedShot.shotCode}? Undo (⌘Z) restores it.
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    deleteShot(selectedShot.id);
                    setConfirmDelete(false);
                  }}
                  className="h-[22px] px-2.5 rounded-[2px] bg-[var(--status-failed)] text-[#111113] font-semibold text-[10px] cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] text-[var(--text-label)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
