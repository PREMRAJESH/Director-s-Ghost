import React, { useState } from 'react';
import {
  Search,
  ChevronRight,
  ChevronDown,
  Clapperboard,
  Users,
  Box,
  MapPin,
  PanelLeftClose,
  ChevronsUpDown,
  Plus,
  Pencil,
  Check,
  X,
  Lock,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { useBoardController } from '../../state/useBoardController';
import { canApprove, canEditShots, canLock } from '../../lib/permissions';
import { CinemaFrame } from '../ui/CinemaFrame';
import { ContextMenu, type ContextMenuItem } from '../ui/ContextMenu';
import type { Shot } from '../../types/studio';

type StatusFilter = 'all' | 'draft' | 'in_review' | 'approved' | 'locked' | 'failed';

const STATUS_SHORT: Record<Shot['status'], string> = {
  draft: 'DRF',
  in_review: 'REV',
  approved: 'APP',
  locked: 'LCK',
};

const STATUS_COLOR: Record<Shot['status'], string> = {
  draft: 'text-[var(--text-label)]',
  in_review: 'text-[var(--accent-amber)]',
  approved: 'text-[var(--status-approved)]',
  locked: 'text-[var(--status-locked)]',
};

export const MediaPoolPanel: React.FC = () => {
  const { activeProject, currentUser, updateBoardLayout } = useStudio();
  const {
    shots,
    selectedShotId,
    selectedShotIds,
    activeSceneFilter,
    selectShot,
    toggleShotSelection,
    setActiveSceneFilter,
    addShot,
    duplicateShot,
    setShotStatus,
    toggleShotNeedsReview,
    deleteShot,
    reorderShots,
    renameScene,
  } = useBoardController();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [expandedScenes, setExpandedScenes] = useState<Record<string, boolean>>({});
  const [openGroups, setOpenGroups] = useState({
    scenes: true,
    characters: true,
    props: true,
    locations: true,
  });
  const [renamingSceneId, setRenamingSceneId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [draggedShotIds, setDraggedShotIds] = useState<string[]>([]);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [menuState, setMenuState] = useState<{
    x: number;
    y: number;
    items: ContextMenuItem[];
  } | null>(null);

  if (!activeProject) return null;

  const toggleGroup = (key: keyof typeof openGroups) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAllScenes = () => {
    const anyCollapsed = activeProject.scenes.some((sc) => expandedScenes[sc.id] === false);
    const next: Record<string, boolean> = {};
    for (const sc of activeProject.scenes) {
      next[sc.id] = anyCollapsed;
    }
    setExpandedScenes(next);
  };

  const q = search.trim().toLowerCase();
  const matchesShot = (s: Shot): boolean => {
    if (activeSceneFilter !== 'all' && s.sceneId !== activeSceneFilter) return false;
    if (statusFilter === 'failed' && s.frame.generationState !== 'failed') return false;
    if (statusFilter !== 'all' && statusFilter !== 'failed' && s.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      s.shotCode.toLowerCase().includes(q) ||
      s.type.toLowerCase().includes(q) ||
      s.lens.toLowerCase().includes(q) ||
      s.scriptPassage.toLowerCase().includes(q)
    );
  };

  const filteredShots = shots.filter(matchesShot);
  const visibleOrderIds = filteredShots.map((s) => s.id);

  const canEdit = canEditShots(currentUser.role);
  const canApp = canApprove(currentUser.role);
  const canLk = canLock(currentUser.role);

  const beginSceneRename = (sceneId: string, currentName: string) => {
    if (!canEdit) return;
    setRenamingSceneId(sceneId);
    setRenameDraft(currentName);
  };

  const commitSceneRename = (sceneId: string) => {
    if (renameDraft.trim()) {
      renameScene(sceneId, renameDraft);
    }
    setRenamingSceneId(null);
  };

  const extractDraggedIds = (e: React.DragEvent): string[] => {
    if (draggedShotIds.length > 0) return draggedShotIds;
    try {
      const raw = e.dataTransfer.getData('text/plain');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const openShotContextMenu = (e: React.MouseEvent, shot: Shot) => {
    e.preventDefault();
    selectShot(shot.id, true);
    const items: ContextMenuItem[] = [
      {
        id: 'open-viewer',
        label: 'Open in Viewer',
        shortcut: 'V',
        onSelect: () => {
          selectShot(shot.id, true);
          updateBoardLayout({ centerMode: 'viewer' });
        },
      },
      {
        id: 'dup',
        label: 'Duplicate Shot',
        shortcut: '⌘D',
        disabled: !canEdit || shot.status === 'locked',
        onSelect: () => duplicateShot(shot.id),
      },
      {
        id: 'approve',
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
        id: 'delete',
        label: 'Delete Shot',
        danger: true,
        dividerBefore: true,
        disabled: !canEdit || shot.status === 'locked',
        onSelect: () => deleteShot(shot.id),
      },
    ];
    setMenuState({ x: e.clientX, y: e.clientY, items });
  };

  const openSceneContextMenu = (e: React.MouseEvent, sceneId: string, locationName: string) => {
    e.preventDefault();
    const firstShot = shots.find((s) => s.sceneId === sceneId);
    const items: ContextMenuItem[] = [
      {
        id: 'add-sh',
        label: 'Add Shot to Scene',
        disabled: !canEdit,
        onSelect: () => addShot(sceneId),
      },
      {
        id: 'rename-sc',
        label: 'Rename Scene…',
        disabled: !canEdit,
        onSelect: () => beginSceneRename(sceneId, locationName),
      },
      {
        id: 'filter-sc',
        label: activeSceneFilter === sceneId ? 'Show All Scenes' : 'Filter Viewport to Scene',
        dividerBefore: true,
        onSelect: () =>
          setActiveSceneFilter(activeSceneFilter === sceneId ? 'all' : sceneId),
      },
      {
        id: 'jump-first',
        label: 'Select First Shot in Scene',
        disabled: !firstShot,
        onSelect: () => {
          if (firstShot) selectShot(firstShot.id, true);
        },
      },
    ];
    setMenuState({ x: e.clientX, y: e.clientY, items });
  };

  const filterChips: Array<{ id: StatusFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'in_review', label: 'Rev' },
    { id: 'approved', label: 'App' },
    { id: 'locked', label: 'Lock' },
    { id: 'failed', label: 'Err' },
  ];

  return (
    <aside
      aria-label="Media Pool"
      className="h-full bg-[var(--surface-panel)] flex flex-col min-h-0 overflow-hidden"
    >
      {/* Distinct Panel Header Bar with 1px top highlight + action buttons */}
      <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            Media Pool
          </span>
          <span className="font-mono-tech text-[10px] text-[var(--text-label)]">
            {filteredShots.length}/{shots.length}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={toggleAllScenes}
            title="Expand / Collapse All Scenes"
            aria-label="Expand or Collapse All Scenes"
            className="h-[20px] w-[20px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
          >
            <ChevronsUpDown size={14} />
          </button>
          <button
            type="button"
            onClick={() => updateBoardLayout({ showMediaPool: false })}
            title="Collapse Media Pool"
            aria-label="Collapse Media Pool"
            className="h-[20px] w-[20px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-label)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)] cursor-pointer"
          >
            <PanelLeftClose size={14} />
          </button>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="p-2 border-b border-[var(--divider-dark)] space-y-1.5 shrink-0 bg-[var(--surface-panel)]">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
          />
          <input
            type="text"
            aria-label="Search Media Pool"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search shots, lens, beat…"
            className="h-[26px] w-full pl-7 pr-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] hover:border-[var(--border-bold)] focus:outline-none focus:border-[var(--accent-amber)] selectable-text"
          />
        </div>

        <div className="flex items-center gap-1">
          {filterChips.map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`flex-1 h-[22px] rounded-[var(--radius-sm)] text-[10px] font-mono-tech border transition-colors cursor-pointer active:bg-[var(--bg-active)] ${
                  active
                    ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)] font-semibold'
                    : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)] hover:border-[var(--divider-light)]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tree: Scenes > Shots, Characters, Props, Locations */}
      <div className="flex-1 min-h-0 overflow-y-auto py-1 text-[12px]">
        {/* Scenes > Shots Tree */}
        <div>
          <button
            type="button"
            onClick={() => toggleGroup('scenes')}
            className="w-full h-[26px] px-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[var(--text-label)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              {openGroups.scenes ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <Clapperboard size={14} className="text-[var(--text-label)]" />
              <span>Scenes &amp; Shots</span>
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
              {activeProject.scenes.length} · {filteredShots.length}
            </span>
          </button>

          {openGroups.scenes && (
            <div className="pb-1">
              {activeProject.scenes.map((scene) => {
                const sceneShots = filteredShots.filter((s) => s.sceneId === scene.id);
                const isExpanded = expandedScenes[scene.id] !== false;
                const isFiltered = activeSceneFilter === scene.id;
                const isRenaming = renamingSceneId === scene.id;
                const isSceneDropTarget = dropTargetKey === `scene:${scene.id}`;

                return (
                  <div key={scene.id}>
                    <div
                      onContextMenu={(e) => openSceneContextMenu(e, scene.id, scene.locationName)}
                      onDragOver={(e) => {
                        if (!canEdit) return;
                        e.preventDefault();
                        setDropTargetKey(`scene:${scene.id}`);
                      }}
                      onDragLeave={() => {
                        if (dropTargetKey === `scene:${scene.id}`) setDropTargetKey(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDropTargetKey(null);
                        const ids = extractDraggedIds(e);
                        if (ids.length > 0) {
                          reorderShots(ids, null, scene.id);
                        }
                        setDraggedShotIds([]);
                      }}
                      className={`h-[26px] pl-2 pr-1.5 flex items-center justify-between gap-1 transition-colors ${
                        isSceneDropTarget
                          ? 'bg-[var(--accent-amber-dim)] ring-1 ring-[var(--accent-amber)]'
                          : isFiltered
                            ? 'bg-[var(--accent-amber-dim)] text-[var(--accent-amber-strong)]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedScenes((prev) => ({
                            ...prev,
                            [scene.id]: !isExpanded,
                          }))
                        }
                        aria-label={`Toggle Scene ${scene.sceneNumber}`}
                        className="p-0.5 text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                      >
                        {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>

                      {isRenaming ? (
                        <div className="flex-1 min-w-0 flex items-center gap-1">
                          <input
                            type="text"
                            aria-label={`Rename Scene ${scene.sceneNumber}`}
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitSceneRename(scene.id);
                              if (e.key === 'Escape') setRenamingSceneId(null);
                            }}
                            className="flex-1 min-w-0 h-[20px] px-1 rounded-[2px] bg-[var(--surface-well)] border border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Save scene name"
                            onClick={() => commitSceneRename(scene.id)}
                            className="p-0.5 text-[var(--status-approved)] cursor-pointer"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel rename"
                            onClick={() => setRenamingSceneId(null)}
                            className="p-0.5 text-[var(--text-muted)] cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSceneFilter(isFiltered ? 'all' : scene.id);
                              const first = shots.find((s) => s.sceneId === scene.id);
                              if (first) selectShot(first.id, true);
                            }}
                            onDoubleClick={() => beginSceneRename(scene.id, scene.locationName)}
                            className="flex-1 min-w-0 flex items-center justify-between gap-1 text-left cursor-pointer"
                          >
                            <span className="text-[11px] font-medium truncate">
                              Sc {scene.sceneNumber} · {scene.locationName}
                            </span>
                            <span className="font-mono-tech text-[10px] text-[var(--text-muted)] shrink-0">
                              {sceneShots.length}
                            </span>
                          </button>
                          {canEdit && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                title="Rename scene"
                                aria-label={`Rename scene ${scene.sceneNumber}`}
                                onClick={() => beginSceneRename(scene.id, scene.locationName)}
                                className="h-[18px] w-[18px] flex items-center justify-center rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <Pencil size={10} />
                              </button>
                              <button
                                type="button"
                                title={`Add shot to Sc ${scene.sceneNumber}`}
                                aria-label={`Add shot to scene ${scene.sceneNumber}`}
                                onClick={() => addShot(scene.id)}
                                className="h-[18px] w-[18px] flex items-center justify-center rounded-[2px] text-[var(--text-muted)] hover:text-[var(--accent-amber)] cursor-pointer"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="space-y-0.5 py-0.5">
                        {sceneShots.map((shot) => {
                          const isPrimary = shot.id === selectedShotId;
                          const isMultiSelected = selectedShotIds.includes(shot.id);
                          const isLocked = shot.status === 'locked';
                          const isFailed = shot.frame.generationState === 'failed';
                          const activeVer = shot.frame.versions.find(
                            (v) => v.id === shot.frame.activeVersionId
                          );
                          const liveAsset = activeProject.assets.find(
                            (a) => a.id === activeVer?.assetId
                          );
                          const isDropShot = dropTargetKey === `shot:${shot.id}`;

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
                                setDraggedShotIds(payload);
                                e.dataTransfer.setData('text/plain', JSON.stringify(payload));
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragOver={(e) => {
                                if (!canEdit) return;
                                e.preventDefault();
                                setDropTargetKey(`shot:${shot.id}`);
                              }}
                              onDragLeave={() => {
                                if (dropTargetKey === `shot:${shot.id}`) setDropTargetKey(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                setDropTargetKey(null);
                                const ids = extractDraggedIds(e);
                                if (ids.length > 0) {
                                  reorderShots(ids, shot.id, scene.id);
                                }
                                setDraggedShotIds([]);
                              }}
                              onDragEnd={() => {
                                setDraggedShotIds([]);
                                setDropTargetKey(null);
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
                              onDoubleClick={() => {
                                selectShot(shot.id, true);
                                updateBoardLayout({ centerMode: 'viewer' });
                              }}
                              onContextMenu={(e) => openShotContextMenu(e, shot)}
                              className={`w-full pl-5 pr-2 py-1 flex items-center gap-2 text-left cursor-pointer transition-colors border-l-2 ${
                                isDropShot
                                  ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber)] ring-1 ring-[var(--accent-amber)]'
                                  : isPrimary
                                    ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber)] text-[var(--text-primary)]'
                                    : isMultiSelected
                                      ? 'bg-[var(--accent-amber-dim)]/55 border-[var(--accent-amber-border)] text-[var(--text-primary)]'
                                      : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <div className="w-[48px] shrink-0">
                                <CinemaFrame
                                  asset={liveAsset}
                                  assetId={activeVer?.assetId}
                                  shotType={shot.type}
                                  failed={isFailed}
                                  tiny
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)] truncate flex items-center gap-1">
                                    {isLocked && (
                                      <Lock size={9} className="text-[var(--status-locked)] shrink-0" />
                                    )}
                                    <span>
                                      {shot.shotCode} · {shot.type}
                                    </span>
                                  </span>
                                  <span
                                    className={`font-mono-tech text-[10px] shrink-0 ${
                                      isFailed ? 'text-[var(--status-failed)]' : STATUS_COLOR[shot.status]
                                    }`}
                                  >
                                    {isFailed ? 'ERR' : STATUS_SHORT[shot.status]}
                                  </span>
                                </div>
                                <div className="font-mono-tech text-[10px] text-[var(--text-muted)] truncate">
                                  {shot.lens} · {shot.duration.toFixed(1)}s
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Characters */}
        <div className="border-t border-[var(--divider-dark)]">
          <button
            type="button"
            onClick={() => toggleGroup('characters')}
            className="w-full h-[26px] px-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[var(--text-label)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              {openGroups.characters ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <Users size={14} className="text-[var(--text-label)]" />
              <span>Characters</span>
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
              {activeProject.characters.length}
            </span>
          </button>
          {openGroups.characters &&
            activeProject.characters.map((ch) => (
              <div
                key={ch.id}
                className="h-[24px] pl-7 pr-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]"
              >
                <span className="truncate">{ch.name}</span>
                <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  {shots.filter((s) => s.characterIds.includes(ch.id)).length} sh
                </span>
              </div>
            ))}
        </div>

        {/* Props */}
        <div className="border-t border-[var(--divider-dark)]">
          <button
            type="button"
            onClick={() => toggleGroup('props')}
            className="w-full h-[26px] px-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[var(--text-label)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              {openGroups.props ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <Box size={14} className="text-[var(--text-label)]" />
              <span>Props</span>
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
              {activeProject.props.length}
            </span>
          </button>
          {openGroups.props &&
            activeProject.props.map((pr) => (
              <div
                key={pr.id}
                className="h-[24px] pl-7 pr-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]"
              >
                <span className="truncate">{pr.name}</span>
                <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  {shots.filter((s) => s.propIds.includes(pr.id)).length} sh
                </span>
              </div>
            ))}
        </div>

        {/* Locations */}
        <div className="border-t border-[var(--divider-dark)]">
          <button
            type="button"
            onClick={() => toggleGroup('locations')}
            className="w-full h-[26px] px-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[var(--text-label)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              {openGroups.locations ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <MapPin size={14} className="text-[var(--text-label)]" />
              <span>Locations</span>
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
              {activeProject.locations.length}
            </span>
          </button>
          {openGroups.locations &&
            activeProject.locations.map((loc) => (
              <div
                key={loc.id}
                className="h-[24px] pl-7 pr-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]"
              >
                <span className="truncate">{loc.name}</span>
                <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  {shots.filter((s) => s.locationId === loc.id).length} sh
                </span>
              </div>
            ))}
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
    </aside>
  );
};
