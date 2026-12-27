import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Grid,
  Monitor,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Copy,
  RefreshCw,
  Columns2,
  Box,
  Plus,
  Flag,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Lock,
  Trash2,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import {
  useBoardController,
  type BoardSmartFilter,
} from '../../state/useBoardController';
import { canApprove, canEditShots, canLock, canRunAIJobs } from '../../lib/permissions';
import { secondsToTimecode } from '../../lib/timecode';
import { CinemaFrame } from '../ui/CinemaFrame';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ContextMenu, type ContextMenuItem } from '../ui/ContextMenu';
import { CustomSelect } from '../ui/NleControls';
import type { BoardLayoutState, Shot } from '../../types/studio';

const LazyPreVizViewport = React.lazy(() => import('./PreVizViewport'));

function parseDialogueStrip(shot: Shot): { speaker: string | null; line: string; action: string } {
  const raw = shot.dialogue.trim();
  if (!raw) {
    return { speaker: null, line: '', action: shot.scriptPassage };
  }
  const colonIdx = raw.indexOf(':');
  if (colonIdx > 0 && colonIdx < 24) {
    return {
      speaker: raw.slice(0, colonIdx).trim(),
      line: raw.slice(colonIdx + 1).trim(),
      action: shot.scriptPassage,
    };
  }
  return { speaker: null, line: raw, action: shot.scriptPassage };
}

const SMART_FILTER_OPTIONS: Array<{ id: BoardSmartFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'needs_review', label: 'Needs Review' },
  { id: 'approved', label: 'Approved' },
  { id: 'failed', label: 'Failed' },
  { id: 'affected_by_ref', label: 'Ref Changed' },
];

export const CenterViewportPanel: React.FC = () => {
  const {
    activeProject,
    currentUser,
    boardLayout,
    updateBoardLayout,
    enqueueJob,
    retryJob,
    navigate,
  } = useStudio();
  const {
    shots,
    selectedShot,
    selectedShotId,
    selectedShotIds,
    activeSceneFilter,
    smartFilter,
    playheadSec,
    totalDurationSec,
    isPlaying,
    shuttleRate,
    inSec,
    outSec,
    selectShot,
    toggleShotSelection,
    clearShotSelection,
    setActiveSceneFilter,
    setSmartFilter,
    togglePlay,
    stepShot,
    jumpToEdge,
    markIn,
    markOut,
    clearMarks,
    addShot,
    duplicateShot,
    setShotStatus,
    toggleShotNeedsReview,
    deleteShot,
    reorderShots,
    bulkSetStatus,
    bulkSetDuration,
    bulkDeleteShots,
    acceptFrameVersion,
  } = useBoardController();

  const [menuState, setMenuState] = useState<{
    x: number;
    y: number;
    items: ContextMenuItem[];
  } | null>(null);
  const [expandedNotesIds, setExpandedNotesIds] = useState<Record<string, boolean>>({});
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [dragOverShotId, setDragOverShotId] = useState<string | null>(null);
  const [bulkDurationInput, setBulkDurationInput] = useState('3.0');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Compare View state
  const [compareLeftVersionId, setCompareLeftVersionId] = useState<string>('');
  const [compareRightVersionId, setCompareRightVersionId] = useState<string>('');
  const [confirmApprovedOverwrite, setConfirmApprovedOverwrite] = useState(false);
  const [compareFeedback, setCompareFeedback] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 800, h: 450 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      setStageSize({ w: el.clientWidth, h: el.clientHeight });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    boardLayout.centerMode,
    boardLayout.showMediaPool,
    boardLayout.showInspector,
    boardLayout.showTimeline,
  ]);

  const commentCountByShot = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of activeProject?.comments ?? []) {
      if (c.targetType === 'shot') {
        map.set(c.targetId, (map.get(c.targetId) ?? 0) + 1);
      }
    }
    return map;
  }, [activeProject?.comments]);

  if (!activeProject) return null;

  const canEdit = canEditShots(currentUser.role);
  const canApp = canApprove(currentUser.role);
  const canLk = canLock(currentUser.role);
  const canRun = canRunAIJobs(currentUser.role);

  const triggerShotFrameJob = (shot: Shot) => {
    if (!canRun || shot.status === 'locked') return;
    const failedJob = activeProject.jobs.find(
      (j) =>
        (j.kind === 'generate_frame' || j.kind === 'regenerate_frame') &&
        j.targetId === shot.id &&
        j.status === 'failed'
    );
    if (shot.frame.generationState === 'failed' && failedJob) {
      retryJob(failedJob.id);
      return;
    }
    const kind = shot.frame.generationState === 'failed' ? 'generate_frame' : 'regenerate_frame';
    const doneCount = activeProject.jobs.filter(
      (j) => j.targetId === shot.id && j.status === 'succeeded'
    ).length;
    enqueueJob({
      projectId: activeProject.id,
      kind,
      targetId: shot.id,
      label: `${kind === 'generate_frame' ? 'Generate' : 'Regenerate'} Frame · ${shot.shotCode} ${shot.type}`,
      idempotencyKey: `${activeProject.id}:${kind}:${shot.id}:v${shot.frame.versions.length + doneCount + 1}`,
      payload: { shotId: shot.id },
    });
  };

  const sceneFilteredShots =
    activeSceneFilter === 'all'
      ? shots
      : shots.filter((s) => s.sceneId === activeSceneFilter);

  const displayedShots = sceneFilteredShots.filter((s) => {
    if (smartFilter === 'needs_review') return s.needsDirectorReview || s.status === 'in_review';
    if (smartFilter === 'approved') return s.status === 'approved' || s.status === 'locked';
    if (smartFilter === 'failed') return s.frame.generationState === 'failed';
    if (smartFilter === 'affected_by_ref') return Boolean(s.affectedByReferenceChange);
    return true;
  });

  const visibleOrderIds = displayedShots.map((s) => s.id);

  const activeScene = activeProject.scenes.find(
    (sc) => sc.id === (selectedShot?.sceneId ?? activeSceneFilter)
  );

  const activeVersion =
    selectedShot?.frame.versions.find((v) => v.id === selectedShot.frame.activeVersionId) ??
    selectedShot?.frame.versions[0];

  // Fit-to-panel 16:9 math with thin 6px matte
  const mattePad = 12;
  const availW = Math.max(240, stageSize.w - mattePad);
  const availH = Math.max(140, stageSize.h - mattePad);
  const zoomScale = boardLayout.viewerZoom / 100;
  let fitW = availW;
  let fitH = (fitW * 9) / 16;
  if (fitH > availH) {
    fitH = availH;
    fitW = (fitH * 16) / 9;
  }
  const scaledW = Math.round(fitW * zoomScale);
  const scaledH = Math.round(fitH * zoomScale);

  const effectiveAspect =
    boardLayout.letterboxRatio === 'auto'
      ? activeProject.aspectRatio
      : boardLayout.letterboxRatio;
  const viewerLetterbox: 'none' | '2.39:1' | '1.85:1' =
    effectiveAspect === '16:9' ? 'none' : effectiveAspect;

  const openReviewForShot = (shotId: string) => {
    selectShot(shotId, true);
    navigate({
      name: 'project',
      projectId: activeProject.id,
      stage: 'review',
      focusShotId: shotId,
    });
  };

  const openShotMenu = (e: React.MouseEvent, shot: Shot) => {
    e.preventDefault();
    selectShot(shot.id, true);
    const items: ContextMenuItem[] = [
      {
        id: 'view',
        label: boardLayout.centerMode === 'grid' ? 'Open in Viewer' : 'Switch to Grid View',
        shortcut: boardLayout.centerMode === 'grid' ? 'V' : 'G',
        onSelect: () =>
          updateBoardLayout({
            centerMode: boardLayout.centerMode === 'grid' ? 'viewer' : 'grid',
          }),
      },
      {
        id: 'compare',
        label: 'Compare Frame Versions',
        onSelect: () => updateBoardLayout({ centerMode: 'compare' }),
      },
      {
        id: 'previz',
        label: 'Open 3D Pre-Viz Rig',
        onSelect: () => updateBoardLayout({ centerMode: 'previz' }),
      },
      {
        id: 'regen',
        label: shot.frame.generationState === 'failed' ? 'Retry Failed Frame' : 'Regenerate Frame',
        disabled: !canRun || shot.status === 'locked',
        onSelect: () => triggerShotFrameJob(shot),
      },
      {
        id: 'dup',
        label: 'Duplicate Shot',
        shortcut: '⌘D',
        disabled: !canEdit || shot.status === 'locked',
        onSelect: () => duplicateShot(shot.id),
      },
      {
        id: 'app',
        label: 'Mark Approved',
        dividerBefore: true,
        disabled: (!canApp && !canEdit) || shot.status === 'locked',
        onSelect: () => setShotStatus(shot.id, 'approved'),
      },
      {
        id: 'lock',
        label: 'Lock Shot',
        disabled: !canLk,
        onSelect: () => setShotStatus(shot.id, 'locked'),
      },
      {
        id: 'flag',
        label: shot.needsDirectorReview ? 'Clear Review Flag' : 'Flag Needs Review',
        disabled: !canEdit && !canApp,
        onSelect: () => toggleShotNeedsReview(shot.id),
      },
      {
        id: 'review-open',
        label: 'Open Shot in Review…',
        onSelect: () => openReviewForShot(shot.id),
      },
      {
        id: 'del',
        label: 'Delete Shot',
        danger: true,
        dividerBefore: true,
        disabled: !canEdit || shot.status === 'locked',
        onSelect: () => deleteShot(shot.id),
      },
    ];
    setMenuState({ x: e.clientX, y: e.clientY, items });
  };

  const dialogueStrip = selectedShot ? parseDialogueStrip(selectedShot) : null;
  const gridZoomPx = Math.max(150, Math.min(360, boardLayout.gridZoom ?? 220));
  const defaultAddSceneId =
    (activeSceneFilter !== 'all' ? activeSceneFilter : selectedShot?.sceneId) ??
    activeProject.scenes[0]?.id ??
    '';

  // Resolve A/B compare versions for selectedShot
  const compareVersions = selectedShot?.frame.versions ?? [];
  const resolvedLeftVer =
    compareVersions.find((v) => v.id === compareLeftVersionId) ??
    compareVersions.find((v) => v.id === selectedShot?.frame.activeVersionId) ??
    compareVersions[0];
  const resolvedRightVer =
    compareVersions.find((v) => v.id === compareRightVersionId) ??
    compareVersions.find((v) => v.id !== resolvedLeftVer?.id) ??
    compareVersions[compareVersions.length - 1];

  const handleAcceptCompareVersion = (forceOverwrite = false) => {
    if (!selectedShot || !resolvedRightVer) return;
    const res = acceptFrameVersion(selectedShot.id, resolvedRightVer.id, forceOverwrite);
    if (!res.changed) {
      if (selectedShot.status === 'approved' && !forceOverwrite) {
        setConfirmApprovedOverwrite(true);
      }
      setCompareFeedback({
        kind: 'err',
        text: res.reason ?? 'Could not switch active frame.',
      });
      return;
    }
    setConfirmApprovedOverwrite(false);
    setCompareFeedback({
      kind: 'ok',
      text: `Accepted v${resolvedRightVer.versionNumber} as active frame for ${selectedShot.shotCode}.`,
    });
  };

  return (
    <section
      aria-label="Board Viewport"
      className="h-full bg-[var(--surface-panel)] flex flex-col min-h-0 overflow-hidden"
    >
      {/* Distinct Panel Header Bar */}
      <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center bg-[var(--surface-well)] border border-[var(--divider-dark)] rounded-[var(--radius-sm)] p-0.5">
            <button
              type="button"
              onClick={() => updateBoardLayout({ centerMode: 'viewer' })}
              title="Large Viewer (V)"
              className={`h-[19px] px-2 rounded-[2px] flex items-center gap-1 text-[11px] cursor-pointer active:translate-y-[0.5px] ${
                boardLayout.centerMode === 'viewer'
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Monitor size={12} />
              <span>Viewer</span>
            </button>
            <button
              type="button"
              onClick={() => updateBoardLayout({ centerMode: 'grid' })}
              title="Shot Grid (G)"
              className={`h-[19px] px-2 rounded-[2px] flex items-center gap-1 text-[11px] cursor-pointer active:translate-y-[0.5px] ${
                boardLayout.centerMode === 'grid'
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Grid size={12} />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCompareFeedback(null);
                setConfirmApprovedOverwrite(false);
                updateBoardLayout({ centerMode: 'compare' });
              }}
              title="Side-by-Side Frame Compare"
              className={`h-[19px] px-2 rounded-[2px] flex items-center gap-1 text-[11px] cursor-pointer active:translate-y-[0.5px] ${
                boardLayout.centerMode === 'compare'
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Columns2 size={12} />
              <span>Compare</span>
            </button>
            <button
              type="button"
              onClick={() => updateBoardLayout({ centerMode: 'previz' })}
              title="3D Pre-Viz Camera Blocking Stage"
              className={`h-[19px] px-2 rounded-[2px] flex items-center gap-1 text-[11px] cursor-pointer active:translate-y-[0.5px] ${
                boardLayout.centerMode === 'previz'
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Box size={12} />
              <span>Pre-Viz</span>
            </button>
          </div>

          {activeScene && (
            <span className="text-[11px] text-[var(--text-label)] truncate hidden lg:inline">
              Sc {activeScene.sceneNumber}: {activeScene.slugline}
            </span>
          )}

          {activeSceneFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveSceneFilter('all')}
              className="h-[20px] px-1.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] text-[10px] font-mono-tech text-[var(--accent-amber-strong)] cursor-pointer shrink-0"
            >
              Clear Filter
            </button>
          )}
        </div>

        {/* Viewer Overlays & Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canEdit || !defaultAddSceneId}
            onClick={() => defaultAddSceneId && addShot(defaultAddSceneId, selectedShotId ?? undefined)}
            title="Add Shot to Scene"
            className="h-[22px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] hover:border-[var(--accent-amber)] disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus size={12} className="text-[var(--accent-amber)]" />
            <span className="hidden xl:inline">Add Shot</span>
          </button>

          {boardLayout.centerMode === 'viewer' && (
            <>
              <button
                type="button"
                onClick={() => updateBoardLayout({ showSafeGuides: !boardLayout.showSafeGuides })}
                title="Toggle Safe Area Guides"
                className={`h-[22px] px-2 rounded-[var(--radius-sm)] border text-[11px] font-mono-tech flex items-center gap-1 cursor-pointer active:bg-[var(--bg-active)] ${
                  boardLayout.showSafeGuides
                    ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                    : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Crosshair size={13} />
                <span className="hidden md:inline">Safe</span>
              </button>

              <div className="w-[104px]">
                <CustomSelect<BoardLayoutState['letterboxRatio']>
                  ariaLabel="Letterbox Overlay"
                  compact
                  value={boardLayout.letterboxRatio}
                  options={[
                    { value: 'auto', label: `Auto (${activeProject.aspectRatio})` },
                    { value: '2.39:1', label: '2.39:1' },
                    { value: '1.85:1', label: '1.85:1' },
                    { value: '16:9', label: '16:9 Full' },
                  ]}
                  onChange={(letterboxRatio) => updateBoardLayout({ letterboxRatio })}
                />
              </div>

              <div className="w-[88px]">
                <CustomSelect<string>
                  ariaLabel="Viewer Zoom"
                  compact
                  value={String(boardLayout.viewerZoom)}
                  options={[
                    { value: '75', label: '75%' },
                    { value: '100', label: 'Fit 100%' },
                    { value: '125', label: '125%' },
                  ]}
                  onChange={(val) => updateBoardLayout({ viewerZoom: Number(val) })}
                />
              </div>
            </>
          )}

          {selectedShot?.frame.generationState === 'failed' && (
            <button
              type="button"
              disabled={!canRun || selectedShot.status === 'locked'}
              onClick={() => triggerShotFrameJob(selectedShot)}
              title="Retry Failed Frame"
              className="h-[22px] px-2 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-35"
            >
              <RefreshCw size={12} />
              <span>Retry Frame</span>
            </button>
          )}

          <button
            type="button"
            disabled={!canEdit || !selectedShot || selectedShot.status === 'locked'}
            onClick={() => selectedShot && duplicateShot(selectedShot.id)}
            title="Duplicate Selected Shot (⌘D)"
            className="h-[22px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-label)] hover:text-[var(--text-primary)] hover:border-[var(--border-bold)] active:bg-[var(--bg-active)] disabled:opacity-35 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
          >
            <Copy size={13} />
            <span className="hidden xl:inline">Dup</span>
          </button>
        </div>
      </div>

      {/* GRID MODE */}
      {boardLayout.centerMode === 'grid' && (
        <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-well)] overflow-hidden">
          {/* Smart Collections + Card Size Zoom + Bulk Toolbar */}
          <div className="shrink-0 px-3 py-1.5 bg-[var(--surface-chrome)] border-b border-[var(--divider-dark)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1 flex-wrap">
              {SMART_FILTER_OPTIONS.map((f) => {
                const active = smartFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSmartFilter(f.id)}
                    className={`h-[22px] px-2 rounded-[var(--radius-sm)] border font-mono-tech text-[10px] cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)] font-semibold'
                        : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 font-mono-tech text-[10px] text-[var(--text-muted)]">
                <span>SIZE</span>
                <input
                  type="range"
                  aria-label="Grid card zoom"
                  min={150}
                  max={360}
                  step={10}
                  value={gridZoomPx}
                  onChange={(e) => updateBoardLayout({ gridZoom: Number(e.target.value) })}
                  className="w-[88px] accent-[var(--accent-amber)] cursor-pointer"
                />
                <span className="w-[34px] text-right text-[var(--text-label)]">{gridZoomPx}px</span>
              </label>
            </div>
          </div>

          {selectedShotIds.length > 1 && (
            <div className="shrink-0 px-3 py-1.5 bg-[var(--bg-raised)] border-b border-[var(--accent-amber-border)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="font-mono-tech text-[11px] font-semibold text-[var(--accent-amber)]">
                  {selectedShotIds.length} SHOTS SELECTED
                </span>
                <button
                  type="button"
                  onClick={clearShotSelection}
                  className="text-[10px] font-mono-tech text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer underline"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!canApp && !canEdit}
                  onClick={() => bulkSetStatus(selectedShotIds, 'approved')}
                  className="h-[22px] px-2 rounded-[2px] bg-[var(--status-approved-dim)] border border-[rgba(89,179,110,0.5)] text-[var(--status-approved)] font-mono-tech text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <CheckCircle2 size={11} />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  disabled={!canLk}
                  onClick={() => bulkSetStatus(selectedShotIds, 'locked')}
                  className="h-[22px] px-2 rounded-[2px] bg-[var(--status-locked-dim)] border border-[rgba(123,163,204,0.5)] text-[var(--status-locked)] font-mono-tech text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Lock size={11} />
                  <span>Lock</span>
                </button>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    aria-label="Bulk duration seconds"
                    min={0.5}
                    max={30}
                    step={0.5}
                    value={bulkDurationInput}
                    onChange={(e) => setBulkDurationInput(e.target.value)}
                    className="h-[22px] w-[52px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => {
                      const val = Number.parseFloat(bulkDurationInput);
                      if (Number.isFinite(val)) bulkSetDuration(selectedShotIds, val);
                    }}
                    className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-primary)] hover:border-[var(--accent-amber)] cursor-pointer disabled:opacity-40"
                  >
                    Set Dur
                  </button>
                </div>

                {!confirmBulkDelete ? (
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setConfirmBulkDelete(true)}
                    className="h-[22px] px-2 rounded-[2px] bg-[var(--status-failed-dim)] border border-[rgba(217,100,94,0.45)] text-[var(--status-failed)] font-mono-tech text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 size={11} />
                    <span>Delete</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        bulkDeleteShots(selectedShotIds);
                        setConfirmBulkDelete(false);
                      }}
                      className="h-[22px] px-2 rounded-[2px] bg-[var(--status-failed)] text-[#111113] font-semibold text-[10px] cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkDelete(false)}
                      className="h-[22px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] text-[var(--text-label)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto p-3">
            {displayedShots.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[var(--text-muted)]">
                No shots match the active scene and smart collection filters.
              </div>
            ) : (
              <div
                className="grid gap-2.5 items-start"
                style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${gridZoomPx}px, 1fr))` }}
              >
                {displayedShots.map((shot) => {
                  const selected = selectedShotIds.includes(shot.id);
                  const isPrimary = shot.id === selectedShotId;
                  const isLocked = shot.status === 'locked';
                  const isFailed = shot.frame.generationState === 'failed';
                  const versionAsset = shot.frame.versions.find(
                    (v) => v.id === shot.frame.activeVersionId
                  );
                  const commentCount = commentCountByShot.get(shot.id) ?? 0;
                  const notesExpanded = Boolean(expandedNotesIds[shot.id]);
                  const isDropTarget = dragOverShotId === shot.id;

                  return (
                    <div
                      key={shot.id}
                      role="button"
                      tabIndex={0}
                      draggable={canEdit && !isLocked}
                      onDragStart={(e) => {
                        if (!canEdit || isLocked) {
                          e.preventDefault();
                          return;
                        }
                        const payloadIds = selectedShotIds.includes(shot.id)
                          ? selectedShotIds
                          : [shot.id];
                        setDraggedIds(payloadIds);
                        e.dataTransfer.setData('text/plain', JSON.stringify(payloadIds));
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (!canEdit) return;
                        e.preventDefault();
                        setDragOverShotId(shot.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverShotId === shot.id) setDragOverShotId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverShotId(null);
                        let ids = draggedIds;
                        if (ids.length === 0) {
                          try {
                            const raw = e.dataTransfer.getData('text/plain');
                            const parsed = JSON.parse(raw);
                            if (Array.isArray(parsed)) ids = parsed;
                          } catch {
                            ids = [];
                          }
                        }
                        if (ids.length > 0) {
                          reorderShots(ids, shot.id, shot.sceneId);
                        }
                        setDraggedIds([]);
                      }}
                      onDragEnd={() => {
                        setDraggedIds([]);
                        setDragOverShotId(null);
                      }}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          toggleShotSelection(shot.id, 'range', visibleOrderIds);
                        } else if (e.metaKey || e.ctrlKey) {
                          toggleShotSelection(shot.id, 'toggle', visibleOrderIds);
                        } else {
                          toggleShotSelection(shot.id, 'single', visibleOrderIds);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectShot(shot.id, true);
                        }
                      }}
                      onDoubleClick={() => {
                        selectShot(shot.id, true);
                        updateBoardLayout({ centerMode: 'viewer' });
                      }}
                      onContextMenu={(e) => openShotMenu(e, shot)}
                      className={`rounded-[var(--radius-md)] border bg-[var(--surface-panel)] p-1.5 flex flex-col gap-1.5 cursor-pointer transition-colors ${
                        isDropTarget
                          ? 'ring-2 ring-[var(--accent-amber)] border-[var(--accent-amber)]'
                          : isPrimary
                            ? 'border-[var(--accent-amber)] bg-[var(--surface-header)]'
                            : selected
                              ? 'border-[var(--accent-amber-border)] bg-[var(--surface-header)]/70'
                              : 'border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                      }`}
                    >
                      <CinemaFrame
                        asset={activeProject.assets.find((a) => a.id === versionAsset?.assetId)}
                        assetId={versionAsset?.assetId}
                        shotCode={shot.shotCode}
                        shotType={shot.type}
                        lens={`${shot.lens} ${shot.aperture}`}
                        failed={isFailed}
                        failureReason={shot.frame.failureReason}
                        letterboxRatio="none"
                        showSafeGuides={false}
                        compact
                      />

                      <div className="flex items-center justify-between gap-1.5 px-0.5 text-[11px] font-mono-tech">
                        <span className="text-[var(--text-primary)] truncate flex items-center gap-1">
                          {isLocked && <Lock size={10} className="text-[var(--status-locked)] shrink-0" />}
                          <span>
                            {shot.shotCode} · {shot.type} · {shot.lens}
                          </span>
                        </span>
                        <span
                          className={
                            isFailed
                              ? 'text-[var(--status-failed)]'
                              : shot.status === 'locked'
                                ? 'text-[var(--status-locked)]'
                                : shot.status === 'approved'
                                  ? 'text-[var(--status-approved)]'
                                  : shot.status === 'in_review'
                                    ? 'text-[var(--accent-amber)]'
                                    : 'text-[var(--text-label)]'
                          }
                        >
                          {isFailed ? 'FAILED' : shot.status.replace('_', ' ').toUpperCase()}
                        </span>
                      </div>

                      {shot.affectedByReferenceChange && (
                        <div className="px-1 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[9px] text-[var(--accent-amber-strong)]">
                          REF CHANGED · SYNC NEEDED
                        </div>
                      )}

                      <p
                        className={`px-0.5 text-[11px] text-[var(--text-label)] leading-snug ${
                          notesExpanded ? '' : 'line-clamp-2'
                        }`}
                      >
                        {shot.scriptPassage}
                      </p>

                      {notesExpanded && (
                        <div className="px-1.5 py-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1 text-[10px]">
                          {shot.dialogue && (
                            <div className="text-[var(--accent-amber-strong)]">
                              <span className="font-mono-tech text-[9px] uppercase mr-1">DLG:</span>
                              {shot.dialogue}
                            </div>
                          )}
                          <div className="text-[var(--text-primary)]">
                            <span className="font-mono-tech text-[9px] text-[var(--text-muted)] mr-1">
                              CAM:
                            </span>
                            {shot.cameraNote} ({shot.movement})
                          </div>
                          <div className="text-[var(--text-label)]">
                            <span className="font-mono-tech text-[9px] text-[var(--text-muted)] mr-1">
                              NOTE:
                            </span>
                            {shot.aiRationale}
                          </div>
                        </div>
                      )}

                      <div className="pt-0.5 border-t border-[var(--divider-dark)] flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!canEdit && !canApp}
                            title={shot.needsDirectorReview ? 'Clear review flag' : 'Flag needs review'}
                            aria-label={`Toggle review flag ${shot.shotCode}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleShotNeedsReview(shot.id);
                            }}
                            className={`h-[20px] px-1.5 rounded-[2px] border font-mono-tech text-[9px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                              shot.needsDirectorReview
                                ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                                : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Flag size={10} />
                            <span>{shot.needsDirectorReview ? 'Flagged' : 'Flag'}</span>
                          </button>

                          <button
                            type="button"
                            title="Open shot comments in Review"
                            aria-label={`Open review comments for ${shot.shotCode}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openReviewForShot(shot.id);
                            }}
                            className={`h-[20px] px-1.5 rounded-[2px] border font-mono-tech text-[9px] inline-flex items-center gap-1 cursor-pointer ${
                              commentCount > 0
                                ? 'bg-[var(--surface-header)] border-[var(--divider-light)] text-[var(--text-primary)] hover:border-[var(--accent-amber)]'
                                : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <MessageSquare size={10} />
                            <span>{commentCount}</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedNotesIds((prev) => ({
                              ...prev,
                              [shot.id]: !prev[shot.id],
                            }));
                          }}
                          className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] font-mono-tech text-[9px] text-[var(--text-label)] hover:text-[var(--text-primary)] inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>{notesExpanded ? 'Less' : 'Notes'}</span>
                          {notesExpanded ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* COMPARE MODE (A/B Frame Versions) */}
      {boardLayout.centerMode === 'compare' && (
        <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-3 space-y-3">
          {!selectedShot ? (
            <div className="p-6 text-center text-[12px] text-[var(--text-muted)]">
              Select a shot to compare frame versions.
            </div>
          ) : (
            <>
              <div className="p-2.5 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono-tech text-[11px]">
                  <span className="font-semibold text-[var(--accent-amber)]">
                    COMPARE · {selectedShot.shotCode} {selectedShot.type}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    {compareVersions.length} VERSION{compareVersions.length === 1 ? '' : 'S'}
                  </span>
                  <span className="uppercase px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[10px] text-[var(--text-label)]">
                    {selectedShot.status}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canRun || selectedShot.status === 'locked'}
                    onClick={() => triggerShotFrameJob(selectedShot)}
                    className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Sparkles size={12} className="text-[var(--accent-amber)]" />
                    <span>Generate New Variation</span>
                  </button>
                </div>
              </div>

              {compareFeedback && (
                <div
                  className={`px-3 py-2 rounded-[var(--radius-sm)] border text-[11px] flex items-center justify-between gap-2 ${
                    compareFeedback.kind === 'ok'
                      ? 'bg-[var(--status-approved-dim)] border-[rgba(89,179,110,0.45)] text-[var(--status-approved)]'
                      : 'bg-[var(--status-failed-dim)] border-[rgba(217,100,94,0.45)] text-[var(--status-failed)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle size={13} />
                    <span>{compareFeedback.text}</span>
                  </div>
                  {confirmApprovedOverwrite && selectedShot.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleAcceptCompareVersion(true)}
                      className="h-[22px] px-2.5 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] cursor-pointer shrink-0"
                    >
                      Confirm Overwrite Approved Frame
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {/* Side A */}
                <div className="p-2.5 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)]">
                      A · CURRENT / BASELINE
                    </span>
                    <div className="w-[180px]">
                      <CustomSelect<string>
                        ariaLabel="Compare Version A"
                        compact
                        value={resolvedLeftVer?.id ?? ''}
                        options={compareVersions.map((v) => ({
                          value: v.id,
                          label: `v${v.versionNumber} · ${v.id === selectedShot.frame.activeVersionId ? 'ACTIVE' : v.modelName}`,
                        }))}
                        onChange={setCompareLeftVersionId}
                      />
                    </div>
                  </div>

                  {resolvedLeftVer && (
                    <>
                      <CinemaFrame
                        asset={activeProject.assets.find((a) => a.id === resolvedLeftVer.assetId)}
                        assetId={resolvedLeftVer.assetId}
                        shotCode={`${selectedShot.shotCode} v${resolvedLeftVer.versionNumber}`}
                        shotType={selectedShot.type}
                        lens={`${selectedShot.lens} ${selectedShot.aperture}`}
                        failed={selectedShot.frame.generationState === 'failed'}
                        failureReason={selectedShot.frame.failureReason}
                      />
                      <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] space-y-1">
                        <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                          {resolvedLeftVer.modelName} · {resolvedLeftVer.promptVersion} ·{' '}
                          {resolvedLeftVer.createdAt.slice(0, 10)}
                        </div>
                        <div className="text-[var(--text-primary)]">{resolvedLeftVer.note}</div>
                      </div>
                    </>
                  )}
                </div>

                {/* Side B */}
                <div className="p-2.5 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--accent-amber-border)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-semibold text-[var(--accent-amber)]">
                      B · CANDIDATE VARIATION
                    </span>
                    <div className="w-[180px]">
                      <CustomSelect<string>
                        ariaLabel="Compare Version B"
                        compact
                        value={resolvedRightVer?.id ?? ''}
                        options={compareVersions.map((v) => ({
                          value: v.id,
                          label: `v${v.versionNumber} · ${v.id === selectedShot.frame.activeVersionId ? 'ACTIVE' : v.modelName}`,
                        }))}
                        onChange={(id) => {
                          setCompareRightVersionId(id);
                          setCompareFeedback(null);
                          setConfirmApprovedOverwrite(false);
                        }}
                      />
                    </div>
                  </div>

                  {resolvedRightVer && (
                    <>
                      <CinemaFrame
                        asset={activeProject.assets.find((a) => a.id === resolvedRightVer.assetId)}
                        assetId={resolvedRightVer.assetId}
                        shotCode={`${selectedShot.shotCode} v${resolvedRightVer.versionNumber}`}
                        shotType={selectedShot.type}
                        lens={`${selectedShot.lens} ${selectedShot.aperture}`}
                      />
                      <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                            {resolvedRightVer.modelName} · {resolvedRightVer.promptVersion} ·{' '}
                            {resolvedRightVer.createdAt.slice(0, 10)}
                          </div>
                          <div className="text-[var(--text-primary)] truncate">
                            {resolvedRightVer.note}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={
                            selectedShot.status === 'locked' ||
                            resolvedRightVer.id === selectedShot.frame.activeVersionId
                          }
                          onClick={() => handleAcceptCompareVersion(false)}
                          className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {resolvedRightVer.id === selectedShot.frame.activeVersionId
                            ? 'Active Frame'
                            : 'Accept as Current'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* PRE-VIZ MODE (Lazy Three.js Stage) */}
      {boardLayout.centerMode === 'previz' && (
        <ErrorBoundary label="3D Pre-Viz Stage">
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center bg-[#101114] font-mono-tech text-[12px] text-[var(--text-muted)]">
                Loading 3D Pre-Viz Camera Stage…
              </div>
            }
          >
            <LazyPreVizViewport
              shot={selectedShot}
              asset={activeProject.assets.find((a) => a.id === activeVersion?.assetId)}
              onStepShot={stepShot}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* VIEWER MODE */}
      {boardLayout.centerMode === 'viewer' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div
            ref={stageRef}
            className="flex-1 min-h-0 overflow-auto p-1.5 flex items-center justify-center bg-[var(--surface-well)]"
          >
            {selectedShot ? (
              <div
                style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
                className="shrink-0 relative"
                onContextMenu={(e) => openShotMenu(e, selectedShot)}
              >
                <CinemaFrame
                  asset={activeProject.assets.find((a) => a.id === activeVersion?.assetId)}
                  assetId={activeVersion?.assetId}
                  shotCode={selectedShot.shotCode}
                  shotType={selectedShot.type}
                  lens={`${selectedShot.lens} ${selectedShot.aperture} · ${selectedShot.movement}`}
                  timecode={secondsToTimecode(playheadSec, 24)}
                  failed={selectedShot.frame.generationState === 'failed'}
                  failureReason={selectedShot.frame.failureReason}
                  showSafeGuides={boardLayout.showSafeGuides}
                  letterboxRatio={viewerLetterbox}
                  largeOverlays
                  className="w-full h-full"
                />
              </div>
            ) : (
              <div className="text-[12px] text-[var(--text-label)]">No shot selected.</div>
            )}
          </div>

          {/* Dedicated Compact Dialogue / Action Strip under Viewer */}
          {selectedShot && dialogueStrip && (
            <div className="h-[30px] shrink-0 px-3 bg-[var(--surface-panel)] border-t border-[var(--divider-dark)] flex items-center gap-2.5 overflow-hidden">
              {dialogueStrip.speaker ? (
                <>
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[10px] font-semibold text-[var(--accent-amber-strong)] shrink-0">
                    {dialogueStrip.speaker}
                  </span>
                  <span className="text-[12px] text-[var(--text-primary)] font-medium truncate">
                    &ldquo;{dialogueStrip.line}&rdquo;
                  </span>
                  <span className="text-[11px] text-[var(--text-label)] truncate hidden xl:inline">
                    · {dialogueStrip.action}
                  </span>
                </>
              ) : (
                <>
                  <span className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--surface-header)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-label)] shrink-0">
                    ACTION
                  </span>
                  <span className="text-[12px] text-[var(--text-primary)] truncate">
                    {dialogueStrip.action}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Transport Bar */}
          <div className="h-[34px] shrink-0 px-3 bg-[var(--surface-chrome)] border-t border-[var(--divider-dark)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 font-mono-tech text-[12px] text-[var(--text-primary)]">
              <span>{secondsToTimecode(playheadSec, 24)}</span>
              <span className="text-[var(--text-muted)]">/</span>
              <span className="text-[var(--text-label)]">
                {secondsToTimecode(totalDurationSec, 24)}
              </span>
              {shuttleRate !== 0 && (
                <span className="ml-1.5 text-[11px] text-[var(--accent-amber)]">
                  {shuttleRate}x
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => jumpToEdge('start')}
                title="Go to Start (Home)"
                aria-label="Go to Start"
                className="h-[24px] w-[26px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
              >
                <SkipBack size={16} />
              </button>
              <button
                type="button"
                onClick={() => stepShot(-1)}
                title="Previous Shot (← / ↑)"
                aria-label="Previous Shot"
                className="h-[24px] w-[26px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                title="Play / Pause (Space / K)"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className={`h-[26px] w-[34px] flex items-center justify-center rounded-[var(--radius-sm)] cursor-pointer active:translate-y-[0.5px] ${
                  isPlaying
                    ? 'bg-[var(--accent-amber)] text-[#111113]'
                    : 'bg-[var(--surface-header)] border border-[var(--divider-light)] text-[var(--text-primary)] hover:border-[var(--accent-amber)]'
                }`}
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <button
                type="button"
                onClick={() => stepShot(1)}
                title="Next Shot (→ / ↓)"
                aria-label="Next Shot"
                className="h-[24px] w-[26px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
              <button
                type="button"
                onClick={() => jumpToEdge('end')}
                title="Go to End (End)"
                aria-label="Go to End"
                className="h-[24px] w-[26px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
              >
                <SkipForward size={16} />
              </button>
            </div>

            <div className="flex items-center gap-1 font-mono-tech text-[11px]">
              <button
                type="button"
                onClick={markIn}
                title="Mark In (I)"
                className={`h-[22px] px-1.5 rounded-[2px] border cursor-pointer active:bg-[var(--bg-active)] ${
                  inSec !== null
                    ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                    : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
                }`}
              >
                IN {inSec !== null ? secondsToTimecode(inSec, 24).slice(3) : '--:--:--'}
              </button>
              <button
                type="button"
                onClick={markOut}
                title="Mark Out (O)"
                className={`h-[22px] px-1.5 rounded-[2px] border cursor-pointer active:bg-[var(--bg-active)] ${
                  outSec !== null
                    ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                    : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
                }`}
              >
                OUT {outSec !== null ? secondsToTimecode(outSec, 24).slice(3) : '--:--:--'}
              </button>
              {(inSec !== null || outSec !== null) && (
                <button
                  type="button"
                  onClick={clearMarks}
                  title="Clear In/Out"
                  className="h-[22px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Clr
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {menuState && (
        <ContextMenu
          x={menuState.x}
          y={menuState.y}
          items={menuState.items}
          onClose={() => setMenuState(null)}
        />
      )}
    </section>
  );
};
