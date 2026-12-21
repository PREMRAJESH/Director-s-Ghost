import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ZoomIn,
  ZoomOut,
  PanelBottomClose,
  Plus,
  Lock,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { useBoardController } from '../../state/useBoardController';
import { canApprove, canEditShots, canLock } from '../../lib/permissions';
import { buildShotTimingMap, secondsToTimecode } from '../../lib/timecode';
import { CinemaFrame } from '../ui/CinemaFrame';
import { ContextMenu, type ContextMenuItem } from '../ui/ContextMenu';
import type { Shot } from '../../types/studio';

function parseClipDialogue(dialogue: string): { speaker: string | null; line: string } {
  const trimmed = dialogue.trim();
  if (!trimmed) return { speaker: null, line: '' };
  const idx = trimmed.indexOf(':');
  if (idx > 0 && idx < 24) {
    return {
      speaker: trimmed.slice(0, idx).trim(),
      line: trimmed.slice(idx + 1).trim(),
    };
  }
  return { speaker: null, line: trimmed };
}

export const TimelinePanel: React.FC = () => {
  const { activeProject, currentUser, updateBoardLayout } = useStudio();
  const {
    shots,
    selectedShotId,
    selectedShotIds,
    selectedShot,
    playheadSec,
    totalDurationSec,
    isPlaying,
    inSec,
    outSec,
    selectShot,
    toggleShotSelection,
    seekToSec,
    togglePlay,
    jumpToEdge,
    addShot,
    duplicateShot,
    setShotStatus,
    deleteShot,
    reorderShots,
  } = useBoardController();

  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [manualPxPerSec, setManualPxPerSec] = useState(26);
  const [viewportWidth, setViewportWidth] = useState(900);
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [dropShotId, setDropShotId] = useState<string | null>(null);
  const [menuState, setMenuState] = useState<{
    x: number;
    y: number;
    items: ContextMenuItem[];
  } | null>(null);

  const trackAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = trackAreaRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setViewportWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const timing = useMemo(() => buildShotTimingMap(shots), [shots]);

  const labelColW = 104;
  const availableTrackW = Math.max(320, viewportWidth - labelColW);
  const fitPxPerSec =
    totalDurationSec > 0 ? Math.max(6, (availableTrackW - 8) / totalDurationSec) : 24;
  const pxPerSec = zoomMode === 'fit' ? fitPxPerSec : manualPxPerSec;

  const trackWidthPx =
    zoomMode === 'fit'
      ? availableTrackW
      : Math.max(availableTrackW, Math.ceil(totalDurationSec * pxPerSec) + 28);

  const canEdit = canEditShots(currentUser.role);
  const canApp = canApprove(currentUser.role);
  const canLk = canLock(currentUser.role);

  const handleScrubPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !trackAreaRef.current) return;
    const rect = trackAreaRef.current.getBoundingClientRect();
    const updateFromClientX = (clientX: number) => {
      const localX = clientX - rect.left + trackAreaRef.current!.scrollLeft - labelColW;
      const sec = Math.max(0, Math.min(totalDurationSec, localX / pxPerSec));
      seekToSec(sec);
    };
    updateFromClientX(e.clientX);

    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const openClipMenu = (e: React.MouseEvent, shot: Shot) => {
    e.preventDefault();
    e.stopPropagation();
    selectShot(shot.id, true);
    const items: ContextMenuItem[] = [
      {
        id: 'jump',
        label: 'Jump Playhead to Clip',
        onSelect: () => selectShot(shot.id, true),
      },
      {
        id: 'dup',
        label: 'Duplicate Clip',
        shortcut: '⌘D',
        disabled: !canEdit || shot.status === 'locked',
        onSelect: () => duplicateShot(shot.id),
      },
      {
        id: 'app',
        label: 'Approve Shot',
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
        id: 'del',
        label: 'Delete Clip',
        danger: true,
        dividerBefore: true,
        disabled: !canEdit || shot.status === 'locked',
        onSelect: () => deleteShot(shot.id),
      },
    ];
    setMenuState({ x: e.clientX, y: e.clientY, items });
  };

  const tickStep = pxPerSec < 14 ? 10 : 5;
  const tickMarks: number[] = [];
  for (let s = 0; s <= Math.ceil(totalDurationSec) + tickStep; s += tickStep) {
    tickMarks.push(s);
  }

  // Real intensity curve derived from shot pacing scores (normalized across dramatic range)
  const pacingGraphHeight = 30;
  const pacingCoords = useMemo(() => {
    if (timing.entries.length === 0) return [];
    const scores = timing.entries.map((e) => {
      const sh = shots.find((s) => s.id === e.shotId);
      return sh?.pacingScore ?? 65;
    });
    const minScore = Math.min(40, ...scores);
    const maxScore = Math.max(96, ...scores);
    const span = Math.max(20, maxScore - minScore);

    return timing.entries.map((entry, idx) => {
      const score = scores[idx]!;
      const norm = (score - minScore) / span;
      const y = pacingGraphHeight - 4 - norm * (pacingGraphHeight - 8);
      const midX = (entry.startSec + entry.durationSec / 2) * pxPerSec;
      return { x: midX, y, score, shotId: entry.shotId };
    });
  }, [timing.entries, shots, pxPerSec]);

  const pacingPolyline = useMemo(() => {
    if (pacingCoords.length === 0) return '';
    const first = pacingCoords[0]!;
    const last = pacingCoords[pacingCoords.length - 1]!;
    const endX = Math.max(last.x, totalDurationSec * pxPerSec);
    return [
      `0,${first.y.toFixed(1)}`,
      ...pacingCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
      `${endX.toFixed(1)},${last.y.toFixed(1)}`,
    ].join(' ');
  }, [pacingCoords, totalDurationSec, pxPerSec]);

  const pacingAreaPoints = useMemo(() => {
    if (!pacingPolyline || pacingCoords.length === 0) return '';
    const endX = Math.max(
      pacingCoords[pacingCoords.length - 1]!.x,
      totalDurationSec * pxPerSec
    );
    return `0,${pacingGraphHeight} ${pacingPolyline} ${endX.toFixed(1)},${pacingGraphHeight}`;
  }, [pacingPolyline, pacingCoords, totalDurationSec, pxPerSec]);

  return (
    <section
      aria-label="Board Timeline"
      className="h-full bg-[var(--surface-panel)] flex flex-col min-h-0 overflow-hidden"
    >
      {/* Distinct Panel Header Bar */}
      <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
            Timeline
          </span>
          <span className="font-mono-tech text-[11px] text-[var(--accent-amber)]">
            {secondsToTimecode(playheadSec, 24)}
          </span>
          <span className="font-mono-tech text-[11px] text-[var(--text-label)] hidden sm:inline">
            DUR {secondsToTimecode(totalDurationSec, 24)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {activeProject && activeProject.scenes[0] && (
            <button
              type="button"
              disabled={!canEdit}
              onClick={() =>
                addShot(
                  selectedShot?.sceneId ?? activeProject.scenes[0]!.id,
                  selectedShotId ?? undefined
                )
              }
              title="Add Shot to Timeline"
              className="h-[22px] px-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-primary)] hover:border-[var(--accent-amber)] disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer mr-1"
            >
              <Plus size={11} className="text-[var(--accent-amber)]" />
              <span>Shot</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => jumpToEdge('start')}
            title="Start (Home)"
            aria-label="Timeline Start"
            className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
          >
            <SkipBack size={14} />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            title="Play / Pause (Space)"
            aria-label="Timeline Play Pause"
            className="h-[22px] w-[24px] flex items-center justify-center rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[var(--text-primary)] hover:border-[var(--accent-amber)] active:translate-y-[0.5px] cursor-pointer"
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            type="button"
            onClick={() => jumpToEdge('end')}
            title="End (End)"
            aria-label="Timeline End"
            className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
          >
            <SkipForward size={14} />
          </button>

          <div className="w-px h-3.5 bg-[var(--divider-dark)] mx-1" />

          <button
            type="button"
            onClick={() => {
              setZoomMode('manual');
              setManualPxPerSec(Math.max(8, Math.round(pxPerSec - 4)));
            }}
            title="Zoom Out Timeline"
            aria-label="Zoom Out Timeline"
            className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            onClick={() => setZoomMode('fit')}
            title="Zoom to Fit Timeline"
            aria-label="Zoom to Fit Timeline"
            className={`h-[22px] px-1.5 rounded-[var(--radius-sm)] font-mono-tech text-[10px] border cursor-pointer active:bg-[var(--bg-active)] ${
              zoomMode === 'fit'
                ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
            }`}
          >
            FIT
          </button>
          <button
            type="button"
            onClick={() => {
              setZoomMode('manual');
              setManualPxPerSec(Math.min(60, Math.round(pxPerSec + 4)));
            }}
            title="Zoom In Timeline"
            aria-label="Zoom In Timeline"
            className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            onClick={() => updateBoardLayout({ showTimeline: false })}
            title="Collapse Timeline"
            aria-label="Collapse Timeline"
            className="h-[22px] w-[22px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer ml-1"
          >
            <PanelBottomClose size={14} />
          </button>
        </div>
      </div>

      {/* Scrollable Ruler + V1 (Thumbnails) + A1 (Dialogue/VO) + Pacing Curve */}
      <div
        ref={trackAreaRef}
        className="flex-1 min-h-0 overflow-auto bg-[var(--surface-well)] relative"
      >
        <div
          style={{ width: `${trackWidthPx + labelColW}px` }}
          className="min-h-full relative"
        >
          {/* Ruler Row */}
          <div className="h-[22px] flex sticky top-0 z-20 bg-[var(--surface-panel)] border-b border-[var(--divider-dark)]">
            <div className="w-[104px] shrink-0 px-2 border-r border-[var(--divider-dark)] flex items-center font-mono-tech text-[10px] text-[var(--text-label)] bg-[var(--surface-panel)]">
              24 FPS
            </div>
            <div
              onPointerDown={handleScrubPointer}
              className="flex-1 relative cursor-ew-resize"
            >
              {tickMarks.map((sec) => {
                const x = sec * pxPerSec;
                if (x > trackWidthPx - 12) return null;
                return (
                  <div
                    key={sec}
                    style={{ left: `${x}px` }}
                    className="absolute top-0 bottom-0 border-l border-[var(--divider-light)] pl-1 font-mono-tech text-[10px] text-[var(--text-label)] pointer-events-none"
                  >
                    {secondsToTimecode(sec, 24).slice(3, 8)}
                  </div>
                );
              })}
            </div>
          </div>

          {/* In/Out Range Overlay */}
          {inSec !== null && outSec !== null && outSec > inSec && (
            <div
              aria-hidden="true"
              style={{
                left: `${labelColW + inSec * pxPerSec}px`,
                width: `${(outSec - inSec) * pxPerSec}px`,
              }}
              className="absolute top-[22px] bottom-0 bg-[var(--accent-amber-dim)] border-x border-[var(--accent-amber-border)] pointer-events-none z-10"
            />
          )}

          {/* V1 · BOARD Track with Frame Thumbnails */}
          <div className="h-[60px] flex border-b border-[var(--divider-dark)]">
            <div className="w-[104px] shrink-0 px-2 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col justify-center">
              <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)]">
                V1 · BOARD
              </span>
              <span className="font-mono-tech text-[10px] text-[var(--text-label)]">
                {shots.length} CLIPS
              </span>
            </div>

            <div className="flex-1 relative py-1">
              {timing.entries.map((entry) => {
                const shot = shots.find((s) => s.id === entry.shotId);
                if (!shot) return null;
                const selected = shot.id === selectedShotId;
                const multiSelected = selectedShotIds.includes(shot.id);
                const isLocked = shot.status === 'locked';
                const isFailed = shot.frame.generationState === 'failed';
                const left = entry.startSec * pxPerSec;
                const width = Math.max(24, entry.durationSec * pxPerSec - 2);
                const activeVer = shot.frame.versions.find(
                  (v) => v.id === shot.frame.activeVersionId
                );
                const liveAsset = activeProject?.assets.find((a) => a.id === activeVer?.assetId);

                const topStripe = isFailed
                  ? 'border-t-[var(--status-failed)]'
                  : shot.status === 'locked'
                    ? 'border-t-[var(--status-locked)]'
                    : shot.status === 'approved'
                      ? 'border-t-[var(--status-approved)]'
                      : 'border-t-[var(--accent-amber)]';

                return (
                  <button
                    key={shot.id}
                    type="button"
                    draggable={canEdit && !isLocked}
                    onDragStart={(e) => {
                      if (!canEdit || isLocked) {
                        e.preventDefault();
                        return;
                      }
                      const payload = selectedShotIds.includes(shot.id)
                        ? selectedShotIds
                        : [shot.id];
                      setDraggedIds(payload);
                      e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (!canEdit) return;
                      e.preventDefault();
                      setDropShotId(shot.id);
                    }}
                    onDragLeave={() => {
                      if (dropShotId === shot.id) setDropShotId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDropShotId(null);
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
                      setDropShotId(null);
                    }}
                    onClick={(e) => {
                      const orderIds = shots.map((s) => s.id);
                      if (e.shiftKey) {
                        toggleShotSelection(shot.id, 'range', orderIds);
                      } else if (e.metaKey || e.ctrlKey) {
                        toggleShotSelection(shot.id, 'toggle', orderIds);
                      } else {
                        toggleShotSelection(shot.id, 'single', orderIds);
                      }
                    }}
                    onContextMenu={(e) => openClipMenu(e, shot)}
                    style={{ left: `${left}px`, width: `${width}px` }}
                    title={`${shot.shotCode} · ${shot.type} · ${shot.duration}s${isLocked ? ' (LOCKED)' : ''}`}
                    className={`absolute top-1 bottom-1 px-1 rounded-[2px] border border-t-2 text-left flex items-center gap-1.5 overflow-hidden cursor-pointer ${topStripe} ${
                      dropShotId === shot.id
                        ? 'ring-2 ring-[var(--accent-amber)] bg-[var(--accent-amber-dim)]'
                        : selected
                          ? 'bg-[var(--bg-active)] border-x-[var(--accent-amber)] border-b-[var(--accent-amber)]'
                          : multiSelected
                            ? 'bg-[var(--accent-amber-dim)]/60 border-x-[var(--accent-amber-border)] border-b-[var(--accent-amber-border)]'
                            : 'bg-[var(--surface-panel)] border-x-[var(--divider-light)] border-b-[var(--divider-dark)] hover:border-x-[var(--border-bold)]'
                    }`}
                  >
                    {width >= 66 && (
                      <div className="w-[42px] shrink-0">
                        <CinemaFrame
                          asset={liveAsset}
                          assetId={activeVer?.assetId}
                          shotType={shot.type}
                          failed={isFailed}
                          tiny
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 flex flex-col justify-center leading-tight">
                      <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)] truncate flex items-center gap-0.5">
                        {isLocked && (
                          <Lock size={9} className="text-[var(--status-locked)] shrink-0" />
                        )}
                        <span className="truncate">
                          {shot.shotCode} {width >= 52 ? shot.type : ''}
                        </span>
                      </span>
                      {width >= 42 && (
                        <span className="font-mono-tech text-[11px] text-[var(--text-label)] truncate">
                          {shot.duration.toFixed(1)}s
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* A1 · DIALOGUE / VO Lane */}
          <div className="h-[34px] flex border-b border-[var(--divider-dark)]">
            <div className="w-[104px] shrink-0 px-2 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col justify-center">
              <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)]">
                A1 · DIALOGUE
              </span>
              <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                SYNC / VO
              </span>
            </div>

            <div className="flex-1 relative py-1">
              {timing.entries.map((entry) => {
                const shot = shots.find((s) => s.id === entry.shotId);
                if (!shot) return null;
                const left = entry.startSec * pxPerSec;
                const width = Math.max(20, entry.durationSec * pxPerSec - 2);
                const parsed = parseClipDialogue(shot.dialogue);
                const hasDialogue = Boolean(parsed.line);

                if (!hasDialogue) {
                  return (
                    <div
                      key={`a1-${shot.id}`}
                      style={{ left: `${left}px`, width: `${width}px` }}
                      className="absolute top-1.5 bottom-1.5 px-1 rounded-[2px] border border-dashed border-[var(--divider-dark)] bg-[var(--surface-chrome)]/60 flex items-center overflow-hidden pointer-events-none"
                    >
                      {width >= 46 && (
                        <span className="font-mono-tech text-[10px] text-[var(--text-faint)] truncate">
                          Amb
                        </span>
                      )}
                    </div>
                  );
                }

                return (
                  <button
                    key={`a1-${shot.id}`}
                    type="button"
                    onClick={() => selectShot(shot.id, true)}
                    style={{ left: `${left}px`, width: `${width}px` }}
                    title={shot.dialogue}
                    className="absolute top-1 bottom-1 px-1.5 rounded-[2px] border bg-[#212b36] border-[#4d6b88] text-left flex items-center gap-1 overflow-hidden cursor-pointer hover:border-[var(--accent-amber)]"
                  >
                    {parsed.speaker && (
                      <span className="font-mono-tech text-[10px] font-bold text-[var(--accent-amber-strong)] shrink-0">
                        {parsed.speaker}:
                      </span>
                    )}
                    <span className="text-[11px] text-[var(--text-primary)] truncate">
                      {parsed.line}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PACING Graph Strip */}
          <div className="h-[34px] flex border-b border-[var(--divider-dark)]">
            <div className="w-[104px] shrink-0 px-2 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col justify-center">
              <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-label)]">
                PACING
              </span>
              <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                INTENSITY
              </span>
            </div>

            <div className="flex-1 relative">
              <svg
                viewBox={`0 0 ${Math.max(100, trackWidthPx)} ${pacingGraphHeight}`}
                className="block w-full h-full"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="tl-pacing-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e8a33d" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#e8a33d" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line
                  x1="0"
                  y1={pacingGraphHeight / 2}
                  x2={trackWidthPx}
                  y2={pacingGraphHeight / 2}
                  stroke="#2c2c31"
                  strokeDasharray="3 3"
                />
                {pacingAreaPoints && (
                  <polygon fill="url(#tl-pacing-fill)" points={pacingAreaPoints} />
                )}
                {pacingPolyline && (
                  <polyline
                    fill="none"
                    stroke="#e8a33d"
                    strokeWidth="1.75"
                    points={pacingPolyline}
                  />
                )}
                {pacingCoords.map((pt) => (
                  <circle
                    key={pt.shotId}
                    cx={pt.x}
                    cy={pt.y}
                    r={pt.shotId === selectedShotId ? 3 : 2}
                    fill={pt.shotId === selectedShotId ? '#f2b454' : '#e8a33d'}
                  />
                ))}
              </svg>
            </div>
          </div>

          {/* Playhead Needle */}
          <div
            aria-hidden="true"
            style={{ left: `${labelColW + playheadSec * pxPerSec}px` }}
            className="absolute top-0 bottom-0 w-px bg-[var(--accent-amber)] z-30 pointer-events-none"
          >
            <div className="w-2.5 h-2.5 -ml-[4.5px] bg-[var(--accent-amber)] rounded-b-[2px]" />
          </div>
        </div>
      </div>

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
