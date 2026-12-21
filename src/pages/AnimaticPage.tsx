import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Flag,
  Volume2,
  VolumeX,
  Plus,
  Copy,
  RefreshCw,
  Trash2,
  Download,
  Repeat,
  Film,
  MessageSquare,
  Sliders,
  Scissors,
  X,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { canEditShots, canExport } from '../lib/permissions';
import { secondsToTimecode } from '../lib/timecode';
import { CinemaFrame } from '../components/ui/CinemaFrame';
import { CustomSelect, CustomTextInput } from '../components/ui/NleControls';
import { ScrubNumberField } from '../components/ui/ScrubNumberField';
import {
  addAudioClipToTrack,
  addMarkerToCut,
  createCutFromBoard,
  deleteClipFromCut,
  deleteMarkerFromCut,
  duplicateAnimaticCut,
  generateCmx3600Edl,
  getCutDuration,
  getVideoCutPoints,
  insertShotClipIntoCut,
  reorderVideoClip,
  rippleUpdateVideoClipDuration,
  syncCutVideoFromBoard,
  updateAudioClipTiming,
} from '../lib/animatic/cutOperations';
import {
  AnimaticAudioEngine,
  computeEffectiveTrackLevels,
} from '../lib/animatic/audioEngine';
import {
  canRenderWebmInBrowser,
  renderAnimaticToWebm,
} from '../lib/animatic/renderAnimatic';
import type { AnimaticCut, TimelineClip } from '../types/studio';

function buildWaveformPath(seedStr: string, width = 120, height = 22): string {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) % 997;
  }
  const bars = 28;
  const step = width / bars;
  const parts: string[] = [];
  for (let i = 0; i < bars; i++) {
    const val = ((seed + i * 37 + (i % 3) * 19) % 100) / 100;
    const amp = Math.max(2, val * (height * 0.44));
    const x = (i * step + step * 0.3).toFixed(1);
    const y1 = (height / 2 - amp).toFixed(1);
    const y2 = (height / 2 + amp).toFixed(1);
    parts.push(`M${x},${y1} L${x},${y2}`);
  }
  return parts.join(' ');
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const AnimaticPage: React.FC = () => {
  const { activeProject, currentUser, updateDb, navigate } = useStudio();
  const cuts = useMemo(() => activeProject?.animaticCuts ?? [], [activeProject?.animaticCuts]);

  const [selectedCutId, setSelectedCutId] = useState<string>(() => cuts[0]?.id ?? '');
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [shuttleSpeed, setShuttleSpeed] = useState<number>(1);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [burnInHud, setBurnInHud] = useState(true);
  const [safeGuides, setSafeGuides] = useState(false);
  const [timelineZoom, setTimelineZoom] = useState(1);

  const [rightTab, setRightTab] = useState<'mixer' | 'inspector'>('mixer');
  const [selectedClipRef, setSelectedClipRef] = useState<{
    trackId: string;
    clipId: string;
  } | null>(null);

  const [renamingCutId, setRenamingCutId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteCut, setConfirmDeleteCut] = useState(false);

  const [newMarkerLabel, setNewMarkerLabel] = useState('');
  const [newCueTrackId, setNewCueTrackId] = useState('');
  const [newCueLabel, setNewCueLabel] = useState('');
  const [newCueDuration, setNewCueDuration] = useState(3);
  const [insertShotId, setInsertShotId] = useState('');

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportBurnIn, setExportBurnIn] = useState(true);
  const [renderBusy, setRenderBusy] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);
  const [exportErrorMsg, setExportErrorMsg] = useState<string | null>(null);
  const renderCancelRef = useRef(false);

  const audioEngineRef = useRef<AnimaticAudioEngine | null>(null);
  const timelineLaneRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRulerRef = useRef(false);

  const activeCut = cuts.find((c) => c.id === selectedCutId) ?? cuts[0] ?? null;
  const totalDuration = useMemo(() => getCutDuration(activeCut), [activeCut]);
  const cutPoints = useMemo(() => getVideoCutPoints(activeCut), [activeCut]);

  // Lazy-init WebAudio engine and clean up on unmount
  useEffect(() => {
    const engine = new AnimaticAudioEngine();
    audioEngineRef.current = engine;
    return () => {
      engine.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioEngineRef.current?.setEnabled(audioEnabled);
  }, [audioEnabled]);

  // Real-time RAF playback loop + WebAudio sync
  const playheadRef = useRef(playheadSec);
  useEffect(() => {
    playheadRef.current = playheadSec;
  }, [playheadSec]);

  useEffect(() => {
    if (!isPlaying || !activeCut || totalDuration <= 0) {
      audioEngineRef.current?.silenceAll();
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      let next = playheadRef.current + dt * shuttleSpeed;
      if (next >= totalDuration) {
        if (loopEnabled) {
          next = 0;
          audioEngineRef.current?.resetTriggers();
        } else {
          playheadRef.current = 0;
          setPlayheadSec(0);
          setIsPlaying(false);
          setShuttleSpeed(1);
          audioEngineRef.current?.silenceAll();
          return;
        }
      } else if (next < 0) {
        if (loopEnabled) {
          next = Math.max(0, totalDuration - 0.05);
          audioEngineRef.current?.resetTriggers();
        } else {
          playheadRef.current = 0;
          setPlayheadSec(0);
          setIsPlaying(false);
          setShuttleSpeed(1);
          audioEngineRef.current?.silenceAll();
          return;
        }
      }

      playheadRef.current = next;
      setPlayheadSec(next);
      audioEngineRef.current?.updatePlaybackFrame(activeCut, next, true);
      rafId = requestAnimationFrame(step);
    };

    audioEngineRef.current?.ensureContext();
    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      audioEngineRef.current?.silenceAll();
    };
  }, [isPlaying, activeCut, totalDuration, shuttleSpeed, loopEnabled]);

  const commitActiveCutUpdate = useCallback(
    (updater: (cut: AnimaticCut) => AnimaticCut) => {
      if (!activeProject || !activeCut) return;
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                updatedAt: new Date().toISOString(),
                animaticCuts: p.animaticCuts.map((c) =>
                  c.id === activeCut.id ? updater(c) : c
                ),
              }
            : p
        ),
      }));
    },
    [activeProject, activeCut, updateDb]
  );

  const togglePlay = useCallback(() => {
    if (!activeCut || totalDuration <= 0) return;
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        setShuttleSpeed((s) => (s === 0 ? 1 : s));
        audioEngineRef.current?.resetTriggers();
        audioEngineRef.current?.ensureContext();
      }
      return next;
    });
  }, [activeCut, totalDuration]);

  const stepFrame = useCallback(
    (deltaFrames: number) => {
      if (totalDuration <= 0) return;
      setIsPlaying(false);
      setPlayheadSec((prev) =>
        Math.max(0, Math.min(totalDuration, Number((prev + deltaFrames / 24).toFixed(3))))
      );
    },
    [totalDuration]
  );

  const jumpToAdjacentCut = useCallback(
    (dir: -1 | 1) => {
      const curr = playheadRef.current;
      if (dir < 0) {
        const prevPt = [...cutPoints].reverse().find((pt) => pt < curr - 0.06) ?? 0;
        setPlayheadSec(prevPt);
      } else {
        const nextPt = cutPoints.find((pt) => pt > curr + 0.06) ?? totalDuration;
        setPlayheadSec(Math.min(totalDuration, nextPt));
      }
    },
    [cutPoints, totalDuration]
  );

  const canEdit = canEditShots(currentUser.role);
  const canExp = canExport(currentUser.role);

  const dropMarkerAtPlayhead = useCallback(
    (customLabel?: string) => {
      if (!canEdit || !activeCut) return;
      const label =
        customLabel?.trim() ||
        newMarkerLabel.trim() ||
        `Note @ ${secondsToTimecode(playheadRef.current, activeCut.fps).slice(3)}`;
      commitActiveCutUpdate((cut) => addMarkerToCut(cut, playheadRef.current, label));
      setNewMarkerLabel('');
    },
    [canEdit, activeCut, newMarkerLabel, commitActiveCutUpdate]
  );

  // Resolve-style keyboard shortcuts while Animatic page is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        setIsPlaying(true);
        setShuttleSpeed((s) => (s <= -1 ? Math.max(-4, s * 2) : -1));
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        setIsPlaying(false);
        setShuttleSpeed(1);
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setIsPlaying(true);
        setShuttleSpeed((s) => (s >= 1 ? Math.min(4, s * 2) : 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepFrame(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepFrame(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        jumpToAdjacentCut(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        jumpToAdjacentCut(1);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        dropMarkerAtPlayhead();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, stepFrame, jumpToAdjacentCut, dropMarkerAtPlayhead]);

  if (!activeProject) return null;

  const videoTrack = activeCut?.tracks.find((t) => t.kind === 'video');
  const dialogueTrack = activeCut?.tracks.find((t) => t.kind === 'dialogue');
  const audioTracks = activeCut?.tracks.filter((t) => t.kind !== 'video') ?? [];

  const activeVideoClip =
    videoTrack?.clips.find(
      (c) => playheadSec >= c.startSec && playheadSec < c.startSec + c.durationSec
    ) ?? videoTrack?.clips[0];

  const activeDialogueClip = dialogueTrack?.clips.find(
    (c) => playheadSec >= c.startSec && playheadSec < c.startSec + c.durationSec
  );

  const activeShot = activeVideoClip?.shotId
    ? activeProject.shots.find((s) => s.id === activeVideoClip.shotId)
    : undefined;
  const activeVersion = activeShot?.frame.versions.find(
    (v) => v.id === activeShot.frame.activeVersionId
  );
  const activeAssetObj = activeVersion
    ? activeProject.assets.find((a) => a.id === activeVersion.assetId)
    : undefined;

  const failedClipCount = (videoTrack?.clips ?? []).filter((clip) => {
    const sh = clip.shotId ? activeProject.shots.find((s) => s.id === clip.shotId) : undefined;
    return sh?.frame.generationState === 'failed';
  }).length;

  const trackLevels = activeCut
    ? computeEffectiveTrackLevels(activeCut.tracks, playheadSec, isPlaying)
    : new Map();

  // Resolve currently selected clip in inspector
  const selectedTrack = selectedClipRef
    ? activeCut?.tracks.find((t) => t.id === selectedClipRef.trackId)
    : undefined;
  const selectedClip: TimelineClip | undefined = selectedTrack?.clips.find(
    (c) => c.id === selectedClipRef?.clipId
  );

  const effectiveCueTrackId =
    newCueTrackId && audioTracks.some((t) => t.id === newCueTrackId)
      ? newCueTrackId
      : audioTracks[0]?.id ?? '';
  const effectiveInsertShotId =
    insertShotId && activeProject.shots.some((s) => s.id === insertShotId)
      ? insertShotId
      : activeProject.shots[0]?.id ?? '';

  const handleCreateCutFromBoard = () => {
    if (!canEdit) return;
    const created = createCutFromBoard(
      activeProject,
      `Cut ${String(cuts.length + 1).padStart(2, '0')} — Board Pass`
    );
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              updatedAt: new Date().toISOString(),
              animaticCuts: [...p.animaticCuts, created],
            }
          : p
      ),
    }));
    setSelectedCutId(created.id);
    setPlayheadSec(0);
    setIsPlaying(false);
  };

  const handleDuplicateCut = () => {
    if (!canEdit || !activeCut) return;
    const dup = duplicateAnimaticCut(activeCut);
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              updatedAt: new Date().toISOString(),
              animaticCuts: [...p.animaticCuts, dup],
            }
          : p
      ),
    }));
    setSelectedCutId(dup.id);
    setPlayheadSec(0);
    setIsPlaying(false);
  };

  const handleSyncFromBoard = () => {
    if (!canEdit || !activeCut) return;
    commitActiveCutUpdate((cut) => syncCutVideoFromBoard(cut, activeProject));
    setPlayheadSec(0);
    setIsPlaying(false);
  };

  const handleDeleteCut = () => {
    if (!canEdit || !activeCut || cuts.length <= 1) return;
    const remaining = cuts.filter((c) => c.id !== activeCut.id);
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              updatedAt: new Date().toISOString(),
              animaticCuts: remaining,
            }
          : p
      ),
    }));
    setSelectedCutId(remaining[0]?.id ?? '');
    setConfirmDeleteCut(false);
    setPlayheadSec(0);
    setIsPlaying(false);
  };

  const handleCommitRenameCut = () => {
    if (!renamingCutId || !renameDraft.trim()) {
      setRenamingCutId(null);
      return;
    }
    const clean = renameDraft.trim();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              animaticCuts: p.animaticCuts.map((c) =>
                c.id === renamingCutId ? { ...c, name: clean } : c
              ),
            }
          : p
      ),
    }));
    setRenamingCutId(null);
  };

  const toggleTrackFlag = (trackId: string, field: 'muted' | 'solo') => {
    if (!canEdit || !activeCut) return;
    commitActiveCutUpdate((cut) => ({
      ...cut,
      tracks: cut.tracks.map((tr) =>
        tr.id === trackId ? { ...tr, [field]: !tr[field] } : tr
      ),
    }));
  };

  const setTrackVolume = (trackId: string, volume: number) => {
    if (!canEdit || !activeCut) return;
    commitActiveCutUpdate((cut) => ({
      ...cut,
      tracks: cut.tracks.map((tr) => (tr.id === trackId ? { ...tr, volume } : tr)),
    }));
  };

  const scrubTimelineFromClientX = (clientX: number) => {
    const lane = timelineLaneRef.current;
    if (!lane || totalDuration <= 0) return;
    const rect = lane.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const nextSec = Number((ratio * totalDuration).toFixed(2));
    setPlayheadSec(nextSec);
    audioEngineRef.current?.resetTriggers();
  };

  const handleExportEdl = () => {
    if (!activeCut || !canExp) return;
    setExportErrorMsg(null);
    const edlText = generateCmx3600Edl(activeProject, activeCut);
    const safeTitle = activeProject.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const safeCut = activeCut.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const fileName = `${safeTitle}-${safeCut}.edl`;
    downloadBlob(new Blob([edlText], { type: 'text/plain;charset=utf-8' }), fileName);

    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              exports: [
                {
                  id: `exp-${Date.now()}`,
                  projectId: activeProject.id,
                  kind: 'animatic_edl',
                  fileName,
                  createdBy: currentUser.id,
                  createdAt: new Date().toISOString(),
                  shotCount: videoTrack?.clips.length ?? 0,
                  boardRevision: activeProject.boardRevision,
                },
                ...p.exports,
              ],
              activities: [
                {
                  id: `act-${Date.now()}`,
                  projectId: activeProject.id,
                  actorId: currentUser.id,
                  action: 'exported CMX 3600 EDL',
                  targetLabel: fileName,
                  createdAt: new Date().toISOString(),
                },
                ...p.activities,
              ],
            }
          : p
      ),
    }));

    setExportStatusMsg(`Exported ${fileName} (${videoTrack?.clips.length ?? 0} EDL events).`);
  };

  const handleRenderWebm = async () => {
    if (!activeCut || !canExp || renderBusy) return;
    setExportErrorMsg(null);
    setExportStatusMsg(null);
    setRenderProgress(0);
    setRenderBusy(true);
    renderCancelRef.current = false;

    try {
      const { blob, fileName } = await renderAnimaticToWebm({
        project: activeProject,
        cut: activeCut,
        burnInOverlay: exportBurnIn,
        onProgress: setRenderProgress,
        isCancelled: () => renderCancelRef.current,
      });

      downloadBlob(blob, fileName);
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                exports: [
                  {
                    id: `exp-${Date.now()}`,
                    projectId: activeProject.id,
                    kind: 'animatic_webm',
                    fileName,
                    createdBy: currentUser.id,
                    createdAt: new Date().toISOString(),
                    shotCount: videoTrack?.clips.length ?? 0,
                    boardRevision: activeProject.boardRevision,
                  },
                  ...p.exports,
                ],
                activities: [
                  {
                    id: `act-${Date.now()}`,
                    projectId: activeProject.id,
                    actorId: currentUser.id,
                    action: 'rendered WebM animatic',
                    targetLabel: fileName,
                    createdAt: new Date().toISOString(),
                  },
                  ...p.activities,
                ],
              }
            : p
        ),
      }));
      setExportStatusMsg(
        `Rendered ${fileName} (${Math.max(1, Math.round(blob.size / 1024))} KB).`
      );
    } catch (err) {
      setExportErrorMsg(err instanceof Error ? err.message : 'Animatic WebM render failed.');
    } finally {
      setRenderBusy(false);
    }
  };

  const viewerLetterbox =
    activeProject.aspectRatio === '16:9' ? 'none' : activeProject.aspectRatio;
  const webmSupported = canRenderWebmInBrowser();

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Cut Tabs & Master Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 min-w-0">
          <Clapperboard size={14} className="text-[var(--accent-amber)] shrink-0" />
          <div className="flex items-center gap-1 overflow-x-auto">
            {cuts.length === 0 ? (
              <span className="text-[11px] text-[var(--text-muted)]">No animatic cuts yet</span>
            ) : (
              cuts.map((cut) => {
                const active = cut.id === activeCut?.id;
                if (renamingCutId === cut.id) {
                  return (
                    <input
                      key={cut.id}
                      type="text"
                      autoFocus
                      aria-label="Rename cut"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={handleCommitRenameCut}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCommitRenameCut();
                        if (e.key === 'Escape') setRenamingCutId(null);
                      }}
                      className="h-[22px] w-[160px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] outline-none"
                    />
                  );
                }
                return (
                  <button
                    key={cut.id}
                    type="button"
                    onClick={() => {
                      setSelectedCutId(cut.id);
                      setPlayheadSec(0);
                      setIsPlaying(false);
                      setSelectedClipRef(null);
                      setConfirmDeleteCut(false);
                    }}
                    onDoubleClick={() => {
                      if (!canEdit) return;
                      setRenamingCutId(cut.id);
                      setRenameDraft(cut.name);
                    }}
                    title="Click to switch cut · Double-click to rename"
                    className={`h-[24px] px-2.5 rounded-[var(--radius-sm)] text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                        : 'bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {cut.name}
                  </button>
                );
              })
            )}
          </div>

          <button
            type="button"
            disabled={!canEdit || activeProject.shots.length === 0}
            onClick={handleCreateCutFromBoard}
            title="Create new cut from Board sequence"
            className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] font-mono-tech text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
          >
            <Plus size={11} />
            <span>New Cut</span>
          </button>

          {activeCut && (
            <>
              <button
                type="button"
                disabled={!canEdit}
                onClick={handleDuplicateCut}
                title="Duplicate active cut"
                className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] font-mono-tech text-[var(--text-label)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Copy size={11} />
                <span className="hidden lg:inline">Duplicate</span>
              </button>

              <button
                type="button"
                disabled={!canEdit || activeProject.shots.length === 0}
                onClick={handleSyncFromBoard}
                title="Rebuild V1 & A1 Dialogue from current Board order while preserving audio beds & markers"
                className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] font-mono-tech text-[var(--text-label)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
              >
                <RefreshCw size={11} />
                <span className="hidden xl:inline">Sync Board</span>
              </button>

              {cuts.length > 1 &&
                (!confirmDeleteCut ? (
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setConfirmDeleteCut(true)}
                    title="Delete active cut"
                    aria-label="Delete Active Cut"
                    className="h-[22px] w-[22px] rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--status-failed)] text-[var(--text-muted)] hover:text-[var(--status-failed)] inline-flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    <Trash2 size={11} />
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleDeleteCut}
                      className="h-[22px] px-2 rounded-[2px] bg-[var(--status-failed)] text-[#111113] font-semibold text-[10px] cursor-pointer"
                    >
                      Delete Cut
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCut(false)}
                      className="h-[22px] px-1.5 rounded-[2px] bg-[var(--surface-well)] text-[10px] text-[var(--text-label)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 font-mono-tech text-[11px]">
          {failedClipCount > 0 && (
            <span
              title={`${failedClipCount} shot(s) in this cut have failed frames`}
              className="px-1.5 py-0.5 rounded-[2px] bg-[var(--status-failed-dim)] border border-[rgba(224,108,102,0.45)] text-[10px] text-[var(--status-failed)] inline-flex items-center gap-1"
            >
              <AlertTriangle size={10} />
              <span>{failedClipCount} FAILED</span>
            </span>
          )}
          <span className="text-[var(--accent-amber)]">
            {secondsToTimecode(playheadSec, 24)}
          </span>
          <span className="text-[var(--text-muted)]">/</span>
          <span className="text-[var(--text-label)]">
            {secondsToTimecode(totalDuration, 24)} · 24 FPS
          </span>

          <button
            type="button"
            disabled={!activeCut || !canExp}
            onClick={() => {
              setExportStatusMsg(null);
              setExportErrorMsg(null);
              setExportModalOpen(true);
            }}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] inline-flex items-center gap-1 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-40"
          >
            <Download size={11} />
            <span>Render / EDL</span>
          </button>
        </div>
      </div>

      {!activeCut ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[var(--surface-well)] text-[12px] text-[var(--text-muted)] p-6 text-center">
          <div>
            {activeProject.shots.length > 0
              ? 'No animatic sequence created yet. Assemble one directly from your Board shots.'
              : 'This project has no storyboard shots yet. Build shots in Director’s Desk or Board, then assemble an animatic.'}
          </div>
          {activeProject.shots.length > 0 && canEdit && (
            <button
              type="button"
              onClick={handleCreateCutFromBoard}
              className="h-[28px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={13} />
              <span>Assemble Cut 01 from Board ({activeProject.shots.length} shots)</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Upper Half: Program Monitor + Right Mixer / Clip Inspector */}
          <div className="flex-1 min-h-[230px] flex overflow-hidden border-b border-[var(--divider-dark)]">
            {/* Program Monitor */}
            <div className="flex-1 min-w-0 bg-[var(--surface-well)] flex flex-col overflow-hidden">
              {/* Monitor Overlay Options Bar */}
              <div className="h-[26px] shrink-0 px-3 bg-[var(--surface-chrome)] border-b border-[var(--divider-dark)] flex items-center justify-between text-[10px] font-mono-tech">
                <div className="flex items-center gap-2">
                  <span className="text-[var(--text-muted)] uppercase">Program Monitor</span>
                  {activeShot && (
                    <span className="text-[var(--accent-amber)]">
                      {activeShot.shotCode} · {activeShot.type} · {activeShot.lens}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBurnInHud((v) => !v)}
                    className={`h-[18px] px-1.5 rounded-[2px] border cursor-pointer ${
                      burnInHud
                        ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                        : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-muted)]'
                    }`}
                  >
                    TC Burn-In
                  </button>
                  <button
                    type="button"
                    onClick={() => setSafeGuides((v) => !v)}
                    className={`h-[18px] px-1.5 rounded-[2px] border cursor-pointer ${
                      safeGuides
                        ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                        : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-muted)]'
                    }`}
                  >
                    Safe Guides
                  </button>
                  {activeShot && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          navigate({
                            name: 'project',
                            projectId: activeProject.id,
                            stage: 'board',
                          })
                        }
                        className="h-[18px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[var(--text-label)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink size={9} />
                        <span>Board</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigate({
                            name: 'project',
                            projectId: activeProject.id,
                            stage: 'review',
                            focusShotId: activeShot.id,
                          })
                        }
                        className="h-[18px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[var(--text-label)] hover:text-[var(--accent-amber)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare size={9} />
                        <span>Review</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Monitor Frame Canvas */}
              <div className="flex-1 min-h-0 p-2.5 flex items-center justify-center relative">
                <div className="w-full max-w-[680px] aspect-video relative">
                  <CinemaFrame
                    asset={activeAssetObj}
                    assetId={activeVersion?.assetId}
                    shotCode={burnInHud ? activeShot?.shotCode ?? activeVideoClip?.label : undefined}
                    shotType={activeShot?.type ?? 'WIDE'}
                    lens={
                      burnInHud && activeShot
                        ? `${activeShot.lens} ${activeShot.aperture}`
                        : undefined
                    }
                    timecode={burnInHud ? secondsToTimecode(playheadSec, 24) : undefined}
                    failed={activeShot?.frame.generationState === 'failed'}
                    failureReason={activeShot?.frame.failureReason}
                    letterboxRatio={viewerLetterbox}
                    showSafeGuides={safeGuides}
                    largeOverlays
                    className="w-full h-full"
                  />

                  {/* Active Dialogue Subtitle Overlay */}
                  {(activeDialogueClip || activeShot?.dialogue) && (
                    <div className="absolute left-8 right-8 bottom-3 flex justify-center pointer-events-none">
                      <div className="px-3 py-1 rounded-[2px] bg-black/80 border border-white/15 text-[12px] text-[#f5f5f7] text-center max-w-[90%] truncate">
                        {activeShot?.dialogue || activeDialogueClip?.label}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Resolve Transport & Shuttle Bar */}
              <div className="h-[32px] shrink-0 px-3 bg-[var(--surface-chrome)] border-t border-[var(--divider-dark)] flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[11px] text-[var(--text-label)] truncate max-w-[260px]">
                  {activeShot
                    ? `${activeShot.shotCode} · ${activeShot.type} · ${activeShot.scriptPassage}`
                    : activeVideoClip?.label ?? 'Program Output'}
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setPlayheadSec(0);
                    }}
                    aria-label="Rewind to Start"
                    title="Rewind to Start"
                    className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <SkipBack size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepFrame(-1)}
                    aria-label="Step Back 1 Frame"
                    title="Previous Frame (←)"
                    className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(true);
                      setShuttleSpeed((s) => (s <= -1 ? Math.max(-4, s * 2) : -1));
                    }}
                    title="Shuttle Reverse (J)"
                    className={`h-[22px] px-1.5 rounded-[var(--radius-sm)] font-mono-tech text-[10px] cursor-pointer ${
                      isPlaying && shuttleSpeed < 0
                        ? 'bg-[var(--accent-amber)] text-[#111113] font-bold'
                        : 'text-[var(--text-label)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    J
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause Animatic' : 'Play Animatic'}
                    title="Play / Pause (Space)"
                    className={`h-[24px] w-[32px] flex items-center justify-center rounded-[var(--radius-sm)] cursor-pointer ${
                      isPlaying
                        ? 'bg-[var(--accent-amber)] text-[#111113]'
                        : 'bg-[var(--surface-header)] border border-[var(--divider-light)] text-[var(--text-primary)]'
                    }`}
                  >
                    {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(true);
                      setShuttleSpeed((s) => (s >= 1 ? Math.min(4, s * 2) : 1));
                    }}
                    title="Shuttle Forward (L)"
                    className={`h-[22px] px-1.5 rounded-[var(--radius-sm)] font-mono-tech text-[10px] cursor-pointer ${
                      isPlaying && shuttleSpeed > 1
                        ? 'bg-[var(--accent-amber)] text-[#111113] font-bold'
                        : 'text-[var(--text-label)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    L
                  </button>
                  <button
                    type="button"
                    onClick={() => stepFrame(1)}
                    aria-label="Step Forward 1 Frame"
                    title="Next Frame (→)"
                    className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <ChevronRight size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setPlayheadSec(Math.max(0, totalDuration - 0.05));
                    }}
                    aria-label="Jump to End"
                    title="Jump to End"
                    className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <SkipForward size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoopEnabled((v) => !v)}
                    aria-label="Toggle Loop Playback"
                    title="Loop Playback"
                    className={`h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] cursor-pointer ${
                      loopEnabled
                        ? 'bg-[var(--accent-amber-dim)] text-[var(--accent-amber)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Repeat size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudioEnabled((v) => !v)}
                    aria-label={audioEnabled ? 'Mute Synth Audio' : 'Unmute Synth Audio'}
                    title={audioEnabled ? 'WebAudio Synth ON' : 'WebAudio Synth OFF'}
                    className={`h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] cursor-pointer ${
                      audioEnabled
                        ? 'text-[var(--accent-amber)]'
                        : 'text-[var(--status-failed)]'
                    }`}
                  >
                    {audioEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
                  </button>
                </div>

                <span className="font-mono-tech text-[10px] text-[var(--text-muted)] shrink-0">
                  {isPlaying ? `${shuttleSpeed.toFixed(1)}x` : 'STOP'} ·{' '}
                  {videoTrack?.clips.length ?? 0} CLIPS · {activeCut.markers.length} MK
                </span>
              </div>
            </div>

            {/* Right Panel: Audio Mixer | Clip & Cue Inspector */}
            <aside
              aria-label="Audio Mixer"
              className="w-[320px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0"
            >
              <div className="h-[28px] shrink-0 px-2 panel-header-bar flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRightTab('mixer')}
                    className={`h-[20px] px-2 rounded-[2px] text-[10px] font-semibold uppercase tracking-wide inline-flex items-center gap-1 cursor-pointer ${
                      rightTab === 'mixer'
                        ? 'bg-[var(--accent-amber)] text-[#111113]'
                        : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Sliders size={10} />
                    <span>Audio Mixer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('inspector')}
                    className={`h-[20px] px-2 rounded-[2px] text-[10px] font-semibold uppercase tracking-wide inline-flex items-center gap-1 cursor-pointer ${
                      rightTab === 'inspector'
                        ? 'bg-[var(--accent-amber)] text-[#111113]'
                        : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Scissors size={10} />
                    <span>Clip / Cues</span>
                  </button>
                </div>
                <span className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                  {rightTab === 'mixer' ? 'dBFS' : 'NLE'}
                </span>
              </div>

              {rightTab === 'mixer' ? (
                <div className="flex-1 min-h-0 p-2 flex gap-1.5 overflow-x-auto">
                  {audioTracks.map((tr) => {
                    const lvl = trackLevels.get(tr.id);
                    const levelPct = lvl?.meterPct ?? 4;
                    const dbLabel =
                      tr.muted || tr.volume === 0 || (lvl && lvl.activeGain === 0)
                        ? '-∞'
                        : `${Math.round((tr.volume - 1) * 36)} dB`;
                    return (
                      <div
                        key={tr.id}
                        className="flex-1 min-w-[60px] p-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] flex flex-col items-center justify-between gap-1.5"
                      >
                        <span className="font-mono-tech text-[10px] font-semibold text-[var(--text-primary)] truncate w-full text-center">
                          {tr.label.split(' ')[0]}
                        </span>

                        {/* Dual Meter Bars */}
                        <div className="flex-1 min-h-[70px] w-full flex items-end justify-center gap-1 px-1 py-1 bg-[#0e0e10] rounded-[2px] border border-[var(--divider-dark)]">
                          {[0, 1].map((ch) => (
                            <div
                              key={ch}
                              className="w-2 h-full bg-[#1a1a1f] rounded-[1px] flex flex-col justify-end overflow-hidden"
                            >
                              <div
                                style={{ height: `${Math.max(4, levelPct - ch * 5)}%` }}
                                className={`w-full transition-all duration-75 ${
                                  levelPct > 85
                                    ? 'bg-[var(--status-failed)]'
                                    : levelPct > 65
                                      ? 'bg-[var(--accent-amber)]'
                                      : 'bg-[var(--status-approved)]'
                                }`}
                              />
                            </div>
                          ))}
                        </div>

                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          disabled={!canEdit}
                          aria-label={`${tr.label} volume`}
                          value={tr.volume}
                          onChange={(e) => setTrackVolume(tr.id, Number(e.target.value))}
                          className="w-full accent-[#e8a33d] cursor-pointer"
                        />

                        <span className="font-mono-tech text-[9px] text-[var(--text-label)]">
                          {dbLabel}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => toggleTrackFlag(tr.id, 'muted')}
                            className={`h-[18px] w-[20px] rounded-[2px] font-mono-tech text-[10px] border cursor-pointer ${
                              tr.muted
                                ? 'bg-[var(--status-failed-dim)] border-[rgba(224,108,102,0.5)] text-[var(--status-failed)]'
                                : 'bg-[var(--surface-panel)] border-[var(--divider-dark)] text-[var(--text-muted)]'
                            }`}
                          >
                            M
                          </button>
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => toggleTrackFlag(tr.id, 'solo')}
                            className={`h-[18px] w-[20px] rounded-[2px] font-mono-tech text-[10px] border cursor-pointer ${
                              tr.solo
                                ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber)] text-[var(--accent-amber-strong)]'
                                : 'bg-[var(--surface-panel)] border-[var(--divider-dark)] text-[var(--text-muted)]'
                            }`}
                          >
                            S
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3 text-[11px]">
                  {/* Selected Clip Editor */}
                  {selectedClip && selectedTrack ? (
                    <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--accent-amber-border)] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-[10px] font-semibold text-[var(--accent-amber)] truncate">
                          {selectedTrack.kind === 'video' ? 'V1 CLIP' : selectedTrack.label} ·{' '}
                          {selectedClip.label}
                        </span>
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => {
                            commitActiveCutUpdate((cut) =>
                              deleteClipFromCut(cut, selectedTrack.id, selectedClip.id)
                            );
                            setSelectedClipRef(null);
                          }}
                          title="Delete selected clip"
                          className="text-[var(--status-failed)] hover:underline font-mono-tech text-[10px] cursor-pointer disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>

                      {selectedTrack.kind === 'video' ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                            <span className="text-[var(--text-label)]">Ripple Dur</span>
                            <ScrubNumberField
                              ariaLabel="Selected Clip Duration"
                              value={selectedClip.durationSec}
                              min={0.5}
                              max={30}
                              step={0.5}
                              decimals={1}
                              unit="s"
                              disabled={!canEdit}
                              onChange={(dur) =>
                                commitActiveCutUpdate((cut) =>
                                  rippleUpdateVideoClipDuration(cut, selectedClip.id, dur)
                                )
                              }
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                commitActiveCutUpdate((cut) =>
                                  reorderVideoClip(cut, selectedClip.id, -1)
                                )
                              }
                              className="flex-1 h-[22px] rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] text-[10px] text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                            >
                              ← Move Earlier
                            </button>
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                commitActiveCutUpdate((cut) =>
                                  reorderVideoClip(cut, selectedClip.id, 1)
                                )
                              }
                              className="flex-1 h-[22px] rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] text-[10px] text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                            >
                              Move Later →
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                            <span className="text-[var(--text-label)]">Start Time</span>
                            <ScrubNumberField
                              ariaLabel="Audio Clip Start"
                              value={selectedClip.startSec}
                              min={0}
                              max={Math.max(60, totalDuration)}
                              step={0.5}
                              decimals={1}
                              unit="s"
                              disabled={!canEdit}
                              onChange={(st) =>
                                commitActiveCutUpdate((cut) =>
                                  updateAudioClipTiming(
                                    cut,
                                    selectedTrack.id,
                                    selectedClip.id,
                                    st,
                                    selectedClip.durationSec
                                  )
                                )
                              }
                            />
                          </div>
                          <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                            <span className="text-[var(--text-label)]">Duration</span>
                            <ScrubNumberField
                              ariaLabel="Audio Clip Duration"
                              value={selectedClip.durationSec}
                              min={0.5}
                              max={180}
                              step={0.5}
                              decimals={1}
                              unit="s"
                              disabled={!canEdit}
                              onChange={(dur) =>
                                commitActiveCutUpdate((cut) =>
                                  updateAudioClipTiming(
                                    cut,
                                    selectedTrack.id,
                                    selectedClip.id,
                                    selectedClip.startSec,
                                    dur
                                  )
                                )
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[var(--text-muted)]">
                      Click any V1 or Audio clip in the timeline below to trim duration or reorder.
                    </div>
                  )}

                  {/* Insert Board Shot into V1 */}
                  {activeProject.shots.length > 0 && (
                    <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1.5">
                      <span className="font-mono-tech text-[10px] text-[var(--text-label)] uppercase block">
                        Insert Board Shot into V1
                      </span>
                      <div className="flex gap-1.5">
                        <div className="flex-1 min-w-0">
                          <CustomSelect<string>
                            ariaLabel="Select Shot to Insert"
                            compact
                            disabled={!canEdit}
                            value={effectiveInsertShotId}
                            options={activeProject.shots.map((sh) => ({
                              value: sh.id,
                              label: `${sh.shotCode} · ${sh.type} (${sh.duration}s)`,
                            }))}
                            onChange={setInsertShotId}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!canEdit || !effectiveInsertShotId}
                          onClick={() => {
                            const shot = activeProject.shots.find(
                              (s) => s.id === effectiveInsertShotId
                            );
                            if (!shot) return;
                            commitActiveCutUpdate((cut) =>
                              insertShotClipIntoCut(
                                cut,
                                shot,
                                selectedTrack?.kind === 'video' ? selectedClip?.id : undefined
                              )
                            );
                          }}
                          className="h-[24px] px-2 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[10px] text-[var(--text-primary)] cursor-pointer disabled:opacity-40 shrink-0"
                        >
                          + Insert
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Add Audio Cue at Playhead */}
                  {audioTracks.length > 0 && (
                    <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1.5">
                      <span className="font-mono-tech text-[10px] text-[var(--text-label)] uppercase block">
                        Add Audio Cue @ {secondsToTimecode(playheadSec, 24).slice(3)}
                      </span>
                      <div className="grid grid-cols-[1fr_72px] gap-1.5">
                        <CustomSelect<string>
                          ariaLabel="Audio Cue Track"
                          compact
                          disabled={!canEdit}
                          value={effectiveCueTrackId}
                          options={audioTracks.map((tr) => ({
                            value: tr.id,
                            label: tr.label,
                          }))}
                          onChange={setNewCueTrackId}
                        />
                        <ScrubNumberField
                          ariaLabel="New Audio Cue Duration"
                          value={newCueDuration}
                          min={0.5}
                          max={60}
                          step={0.5}
                          decimals={1}
                          unit="s"
                          disabled={!canEdit}
                          onChange={setNewCueDuration}
                        />
                      </div>
                      <div className="flex gap-1.5">
                        <CustomTextInput
                          ariaLabel="New Audio Cue Label"
                          disabled={!canEdit}
                          placeholder="Cue label (e.g. Foghorn Blast)…"
                          value={newCueLabel}
                          onChange={setNewCueLabel}
                        />
                        <button
                          type="button"
                          disabled={!canEdit || !effectiveCueTrackId}
                          onClick={() => {
                            commitActiveCutUpdate((cut) =>
                              addAudioClipToTrack(
                                cut,
                                effectiveCueTrackId,
                                newCueLabel || 'Audio Cue',
                                playheadSec,
                                newCueDuration
                              )
                            );
                            setNewCueLabel('');
                          }}
                          className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] cursor-pointer disabled:opacity-40 shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Drop Marker at Playhead */}
                  <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1.5">
                    <span className="font-mono-tech text-[10px] text-[var(--text-label)] uppercase block">
                      Sequence Marker (Shortcut: M)
                    </span>
                    <div className="flex gap-1.5">
                      <CustomTextInput
                        ariaLabel="Marker Label"
                        disabled={!canEdit}
                        placeholder="Beat / sound cue marker…"
                        value={newMarkerLabel}
                        onChange={setNewMarkerLabel}
                      />
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => dropMarkerAtPlayhead()}
                        className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] font-mono-tech text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                      >
                        <Flag size={10} className="text-[var(--accent-amber)]" />
                        <span>Mark</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </aside>
          </div>

          {/* Lower Half: Zoomable Multi-Track NLE Timeline */}
          <div className="h-[258px] shrink-0 bg-[var(--surface-panel)] flex flex-col overflow-hidden">
            {/* Timeline Ruler & Zoom Controls */}
            <div className="h-[26px] shrink-0 flex border-b border-[var(--divider-dark)] bg-[var(--surface-header)]">
              <div className="w-[144px] shrink-0 px-2 border-r border-[var(--divider-dark)] flex items-center justify-between gap-1 font-mono-tech text-[10px] text-[var(--text-label)]">
                <span>TIMELINE</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTimelineZoom(1)}
                    className={`px-1 rounded-[2px] text-[9px] cursor-pointer ${
                      timelineZoom === 1
                        ? 'bg-[var(--accent-amber-dim)] text-[var(--accent-amber)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    FIT
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                    aria-label="Zoom In Timeline"
                    className="px-1 rounded-[2px] bg-[var(--surface-well)] text-[var(--text-primary)] cursor-pointer"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimelineZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                    aria-label="Zoom Out Timeline"
                    className="px-1 rounded-[2px] bg-[var(--surface-well)] text-[var(--text-primary)] cursor-pointer"
                  >
                    −
                  </button>
                </div>
              </div>

              {/* Scrubbable Timecode Ruler & Markers */}
              <div
                className="flex-1 overflow-x-auto overflow-y-hidden relative select-none"
                onMouseDown={(e) => {
                  scrubbingRulerRef.current = true;
                  scrubTimelineFromClientX(e.clientX);
                }}
                onMouseMove={(e) => {
                  if (scrubbingRulerRef.current) {
                    scrubTimelineFromClientX(e.clientX);
                  }
                }}
                onMouseUp={() => {
                  scrubbingRulerRef.current = false;
                }}
                onMouseLeave={() => {
                  scrubbingRulerRef.current = false;
                }}
              >
                <div
                  style={{ width: `${timelineZoom * 100}%` }}
                  className="h-full relative cursor-ew-resize"
                >
                  {/* Ruler Ticks */}
                  {totalDuration > 0 &&
                    [0, 0.25, 0.5, 0.75, 1].map((frac) => (
                      <span
                        key={frac}
                        style={{ left: `${frac * 100}%` }}
                        className="absolute top-0.5 -translate-x-1/2 font-mono-tech text-[9px] text-[var(--text-muted)] pointer-events-none"
                      >
                        {secondsToTimecode(totalDuration * frac, 24).slice(3, 8)}
                      </span>
                    ))}

                  {/* Markers */}
                  {activeCut.markers.map((mk) => {
                    const pct = totalDuration > 0 ? (mk.timeSec / totalDuration) * 100 : 0;
                    return (
                      <div
                        key={mk.id}
                        style={{ left: `${Math.min(92, pct)}%` }}
                        className="absolute bottom-0.5 px-1.5 h-[16px] rounded-[2px] bg-[var(--surface-well)] border border-[var(--accent-amber-border)] font-mono-tech text-[9px] text-[var(--accent-amber-strong)] inline-flex items-center gap-1 hover:bg-[var(--accent-amber-dim)] z-10"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPlayheadSec(mk.timeSec);
                          }}
                          className="inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Flag size={8} />
                          <span className="truncate max-w-[96px]">{mk.label}</span>
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            aria-label={`Delete marker ${mk.label}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              commitActiveCutUpdate((cut) => deleteMarkerFromCut(cut, mk.id));
                            }}
                            className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Tracks Scroll Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto bg-[var(--surface-well)] relative">
              <div
                style={{ width: `${timelineZoom * 100}%`, minWidth: '100%' }}
                className="relative"
              >
                {activeCut.tracks.map((track) => {
                  const isVideo = track.kind === 'video';
                  return (
                    <div
                      key={track.id}
                      className={`flex border-b border-[var(--divider-dark)] ${
                        isVideo ? 'h-[54px]' : 'h-[36px]'
                      }`}
                    >
                      {/* Sticky Left Track Header */}
                      <div className="w-[144px] shrink-0 px-2 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex items-center justify-between gap-1 sticky left-0 z-20">
                        <span className="font-mono-tech text-[10px] font-semibold text-[var(--text-primary)] truncate">
                          {track.label}
                        </span>
                        {!isVideo && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => toggleTrackFlag(track.id, 'muted')}
                              aria-label={`Mute ${track.label}`}
                              className={`cursor-pointer ${
                                track.muted
                                  ? 'text-[var(--status-failed)]'
                                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {track.muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Track Lane */}
                      <div
                        ref={isVideo ? timelineLaneRef : undefined}
                        className="flex-1 relative py-1"
                      >
                        {track.clips.map((clip) => {
                          const leftPct =
                            totalDuration > 0 ? (clip.startSec / totalDuration) * 100 : 0;
                          const widthPct =
                            totalDuration > 0
                              ? Math.max(1.5, (clip.durationSec / totalDuration) * 100)
                              : 10;
                          const active =
                            playheadSec >= clip.startSec &&
                            playheadSec < clip.startSec + clip.durationSec;
                          const selected =
                            selectedClipRef?.trackId === track.id &&
                            selectedClipRef?.clipId === clip.id;
                          const clipShot =
                            isVideo && clip.shotId
                              ? activeProject.shots.find((s) => s.id === clip.shotId)
                              : undefined;
                          const clipFailed = clipShot?.frame.generationState === 'failed';

                          return (
                            <button
                              key={clip.id}
                              type="button"
                              onClick={() => {
                                setPlayheadSec(clip.startSec);
                                setSelectedClipRef({ trackId: track.id, clipId: clip.id });
                                setRightTab('inspector');
                              }}
                              style={{
                                left: `${leftPct}%`,
                                width: `calc(${widthPct}% - 2px)`,
                              }}
                              title={`${clip.label} (${clip.durationSec}s)`}
                              className={`absolute top-1 bottom-1 px-1.5 rounded-[2px] border text-left overflow-hidden flex items-center justify-between gap-1 cursor-pointer ${
                                selected
                                  ? 'ring-1 ring-[var(--accent-amber)]'
                                  : ''
                              } ${
                                isVideo
                                  ? clipFailed
                                    ? 'bg-[var(--status-failed-dim)] border-[var(--status-failed)]'
                                    : active
                                      ? 'bg-[var(--bg-active)] border-[var(--accent-amber)]'
                                      : 'bg-[var(--surface-panel)] border-[var(--divider-light)] hover:border-[var(--border-bold)]'
                                  : track.kind === 'dialogue'
                                    ? 'bg-[#1f2933] border-[#486888]'
                                    : track.kind === 'sfx'
                                      ? 'bg-[#2a241d] border-[#82643d]'
                                      : track.kind === 'ambience'
                                        ? 'bg-[#1b2824] border-[#3d6b58]'
                                        : 'bg-[#272030] border-[#664e88]'
                              }`}
                            >
                              {!isVideo && (
                                <svg
                                  viewBox="0 0 120 22"
                                  preserveAspectRatio="none"
                                  aria-hidden="true"
                                  className="absolute inset-0 w-full h-full opacity-45 pointer-events-none"
                                >
                                  <path
                                    d={buildWaveformPath(clip.id)}
                                    stroke={
                                      track.kind === 'dialogue'
                                        ? '#7ba3cc'
                                        : track.kind === 'sfx'
                                          ? '#e8a33d'
                                          : track.kind === 'ambience'
                                            ? '#59b36e'
                                            : '#b08ee0'
                                    }
                                    strokeWidth="1.5"
                                  />
                                </svg>
                              )}
                              <span className="relative z-10 font-mono-tech text-[10px] text-[var(--text-primary)] truncate">
                                {clip.label}
                              </span>
                              {isVideo && (
                                <span className="relative z-10 font-mono-tech text-[9px] text-[var(--text-muted)] shrink-0">
                                  {clip.durationSec.toFixed(1)}s
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Playhead Needle across tracks */}
                {totalDuration > 0 && (
                  <div
                    aria-hidden="true"
                    style={{
                      left: `calc(144px + (100% - 144px) * ${Math.min(1, playheadSec / totalDuration)})`,
                    }}
                    className="absolute top-0 bottom-0 w-px bg-[var(--accent-amber)] pointer-events-none z-10"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Client-Side Render & CMX 3600 EDL Modal */}
      {exportModalOpen && activeCut && (
        <div
          role="dialog"
          aria-label="Animatic Render and EDL Export"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-[460px] rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--border-bold)] shadow-2xl overflow-hidden">
            <div className="h-[34px] px-3 panel-header-bar flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                <Film size={13} className="text-[var(--accent-amber)]" />
                <span>Animatic Export · {activeCut.name}</span>
              </div>
              <button
                type="button"
                disabled={renderBusy}
                onClick={() => setExportModalOpen(false)}
                aria-label="Close Animatic Export"
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-4 space-y-3 text-[12px]">
              <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-label)] flex items-center justify-between">
                <span>DURATION: {secondsToTimecode(totalDuration, 24)}</span>
                <span>24 FPS · {activeProject.aspectRatio}</span>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportBurnIn}
                  disabled={renderBusy}
                  onChange={(e) => setExportBurnIn(e.target.checked)}
                  className="accent-[#e8a33d]"
                />
                <span>Burn-in timecode, shot code, and dialogue captions in video render</span>
              </label>

              {renderBusy && (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--accent-amber-border)] space-y-1.5">
                  <div className="flex items-center justify-between font-mono-tech text-[10px] text-[var(--accent-amber)]">
                    <span>ENCODING WEBM TIMELINE…</span>
                    <span>{renderProgress}%</span>
                  </div>
                  <div className="h-[5px] rounded-full bg-[var(--bg-app)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent-amber)] transition-all"
                      style={{ width: `${renderProgress}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      renderCancelRef.current = true;
                    }}
                    className="h-[22px] px-2 rounded-[2px] bg-[var(--status-failed-dim)] text-[10px] text-[var(--status-failed)] cursor-pointer"
                  >
                    Cancel Render
                  </button>
                </div>
              )}

              {exportErrorMsg && (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[rgba(224,108,102,0.45)] text-[11px] text-[var(--status-failed)] flex items-center gap-1.5">
                  <AlertTriangle size={12} className="shrink-0" />
                  <span>{exportErrorMsg}</span>
                </div>
              )}

              {exportStatusMsg && (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--status-approved-dim)] border border-[rgba(89,179,110,0.4)] text-[11px] text-[var(--status-approved)] flex items-center gap-1.5">
                  <CheckCircle2 size={12} className="shrink-0" />
                  <span>{exportStatusMsg}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={renderBusy}
                  onClick={handleExportEdl}
                  className="flex-1 h-[30px] px-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Download size={12} />
                  <span>Export CMX 3600 EDL</span>
                </button>

                <button
                  type="button"
                  disabled={renderBusy || !webmSupported}
                  onClick={() => void handleRenderWebm()}
                  title={
                    webmSupported
                      ? 'Render WebM animatic offline via Canvas + MediaRecorder'
                      : 'WebM MediaRecorder is unavailable in this headless/browser environment'
                  }
                  className="flex-1 h-[30px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Film size={12} />
                  <span>{webmSupported ? 'Render WebM Video' : 'WebM Unavailable'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
