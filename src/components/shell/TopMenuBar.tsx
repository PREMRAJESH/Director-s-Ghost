import React, { useState, useEffect } from 'react';
import {
  Undo2,
  Redo2,
  Sliders,
  Maximize2,
  Minimize2,
  Download,
  ChevronDown,
  RotateCcw,
  FolderOpen,
  Bell,
  CheckCheck,
  SlidersHorizontal,
  Home,
  LogOut,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { useBoardController } from '../../state/useBoardController';
import { ALL_ROLES, canApprove, canEditShots, canLock, getRoleDescription } from '../../lib/permissions';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { parseHashRoute } from '../../router/hashRouter';
import {
  getSimulatedPresenceForStage,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../lib/collaboration/auditAndMembers';
import { BrandMark } from '../ui/BrandLogo';

interface MenuEntry {
  id: string;
  label: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

type MenuKey = 'File' | 'Edit' | 'View' | 'Scene' | 'Shot' | 'Playback' | 'Workspace' | 'Help';

export const TopMenuBar: React.FC = () => {
  const {
    db,
    route,
    activeProject,
    currentUser,
    saveState,
    storageBackend,
    canUndo,
    canRedo,
    undo,
    redo,
    boardLayout,
    updateBoardLayout,
    resetBoardLayout,
    applyLayoutPreset,
    navigate,
    switchRole,
    signOut,
    updateDb,
    resetDemoData,
    setDemoControlsOpen,
    setProjectManagerOpen,
    setCommandPaletteOpen,
    setShortcutsOpen,
    setJobsDrawerOpen,
    openWalkthrough,
    loadSampleScene,
  } = useStudio();

  const {
    selectedShot,
    stepShot,
    stepScene,
    togglePlay,
    shuttleReverse,
    shuttlePause,
    shuttleForward,
    markIn,
    markOut,
    clearMarks,
    jumpToEdge,
    duplicateShot,
    setShotStatus,
    toggleShotNeedsReview,
    setActiveSceneFilter,
  } = useBoardController();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'mention' | 'approval' | 'job_export'>('all');
  const [iosHelpOpen, setIosHelpOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const notifications = db?.notifications ?? [];
  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const filteredNotifications = notifications.filter((n) => {
    if (notifFilter === 'unread') return !n.read;
    if (notifFilter === 'mention') return n.category === 'mention' || n.category === 'reply';
    if (notifFilter === 'approval') return n.category === 'approval_request';
    if (notifFilter === 'job_export') return n.category === 'failed_job' || n.category === 'stale_export';
    return true;
  });

  const activeStageKey = route.name === 'project' ? route.stage : route.name;
  const presenceEntries = db
    ? getSimulatedPresenceForStage(db.workspace.members, currentUser.id, activeStageKey)
    : [];

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked by iframe policy
    }
  };

  const canEdit = canEditShots(currentUser.role);
  const canApp = canApprove(currentUser.role);
  const canLk = canLock(currentUser.role);

  const menus: Record<MenuKey, MenuEntry[]> = {
    File: [
      {
        id: 'file-projects',
        label: 'Projects…',
        shortcut: '⌘O',
        onSelect: () => setProjectManagerOpen(true),
      },
      {
        id: 'file-workspace',
        label: 'Workspace Dashboard',
        onSelect: () => navigate({ name: 'workspace' }),
      },
      {
        id: 'file-overview',
        label: 'Project Overview',
        disabled: !activeProject,
        onSelect: () => {
          if (!activeProject) {
            navigate({ name: 'workspace' });
            return;
          }
          navigate({
            name: 'project',
            projectId: activeProject.id,
            stage: 'overview',
          });
        },
      },
      {
        id: 'file-demo-controls',
        label: 'Local Diagnostics…',
        onSelect: () => setDemoControlsOpen(true),
      },
      {
        id: 'file-landing',
        label: 'Back to Landing Page',
        dividerBefore: true,
        onSelect: () => navigate({ name: 'landing' }),
      },
      {
        id: 'file-signout',
        label: 'Sign Out to Landing Page',
        onSelect: signOut,
      },
      {
        id: 'file-reset',
        label: 'Reset Demo Workspace',
        dividerBefore: true,
        onSelect: () => void resetDemoData(),
      },
    ],
    Edit: [
      {
        id: 'edit-undo',
        label: 'Undo',
        shortcut: '⌘Z',
        disabled: !canUndo,
        onSelect: undo,
      },
      {
        id: 'edit-redo',
        label: 'Redo',
        shortcut: '⇧⌘Z',
        disabled: !canRedo,
        onSelect: redo,
      },
      {
        id: 'edit-dup-shot',
        label: 'Duplicate Selected Shot',
        shortcut: '⌘D',
        dividerBefore: true,
        disabled: !canEdit || !selectedShot || selectedShot.status === 'locked',
        onSelect: () => {
          if (selectedShot) duplicateShot(selectedShot.id);
        },
      },
      {
        id: 'edit-cmd',
        label: 'Command Palette…',
        shortcut: '⌘K',
        dividerBefore: true,
        onSelect: () => setCommandPaletteOpen(true),
      },
    ],
    View: [
      {
        id: 'view-grid',
        label: 'Shot Grid Mode',
        shortcut: 'G',
        checked: boardLayout.centerMode === 'grid',
        onSelect: () => updateBoardLayout({ centerMode: 'grid' }),
      },
      {
        id: 'view-viewer',
        label: 'Large Viewer Mode',
        shortcut: 'V',
        checked: boardLayout.centerMode === 'viewer',
        onSelect: () => updateBoardLayout({ centerMode: 'viewer' }),
      },
      {
        id: 'view-compare',
        label: 'Compare Versions Mode',
        checked: boardLayout.centerMode === 'compare',
        onSelect: () => updateBoardLayout({ centerMode: 'compare' }),
      },
      {
        id: 'view-previz',
        label: 'Pre-Viz 3D Stage',
        checked: boardLayout.centerMode === 'previz',
        onSelect: () => updateBoardLayout({ centerMode: 'previz' }),
      },
      {
        id: 'view-pool',
        label: 'Media Pool',
        dividerBefore: true,
        checked: boardLayout.showMediaPool,
        onSelect: () => updateBoardLayout({ showMediaPool: !boardLayout.showMediaPool }),
      },
      {
        id: 'view-inspector',
        label: 'Inspector',
        checked: boardLayout.showInspector,
        onSelect: () => updateBoardLayout({ showInspector: !boardLayout.showInspector }),
      },
      {
        id: 'view-timeline',
        label: 'Timeline',
        checked: boardLayout.showTimeline,
        onSelect: () => updateBoardLayout({ showTimeline: !boardLayout.showTimeline }),
      },
      {
        id: 'view-safe',
        label: 'Safe Area Guides',
        dividerBefore: true,
        checked: boardLayout.showSafeGuides,
        onSelect: () => updateBoardLayout({ showSafeGuides: !boardLayout.showSafeGuides }),
      },
      {
        id: 'view-jobs',
        label: 'Jobs & Queue…',
        onSelect: () => setJobsDrawerOpen(true),
      },
      {
        id: 'view-fs',
        label: isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen',
        shortcut: 'F11',
        dividerBefore: true,
        onSelect: () => void toggleFullscreen(),
      },
    ],
    Scene: [
      {
        id: 'sc-prev',
        label: 'Previous Scene',
        shortcut: '[',
        onSelect: () => stepScene(-1),
      },
      {
        id: 'sc-next',
        label: 'Next Scene',
        shortcut: ']',
        onSelect: () => stepScene(1),
      },
      {
        id: 'sc-all',
        label: 'Show All Scenes',
        dividerBefore: true,
        onSelect: () => setActiveSceneFilter('all'),
      },
    ],
    Shot: [
      {
        id: 'sh-prev',
        label: 'Previous Shot',
        shortcut: '↑',
        onSelect: () => stepShot(-1),
      },
      {
        id: 'sh-next',
        label: 'Next Shot',
        shortcut: '↓',
        onSelect: () => stepShot(1),
      },
      {
        id: 'sh-approve',
        label: 'Mark Approved',
        dividerBefore: true,
        disabled: !selectedShot || (!canApp && !canEdit) || selectedShot.status === 'locked',
        onSelect: () => {
          if (selectedShot) setShotStatus(selectedShot.id, 'approved');
        },
      },
      {
        id: 'sh-lock',
        label: 'Lock Shot',
        disabled: !selectedShot || !canLk,
        onSelect: () => {
          if (selectedShot) setShotStatus(selectedShot.id, 'locked');
        },
      },
      {
        id: 'sh-flag',
        label: 'Toggle Needs Review',
        disabled: !selectedShot || (!canEdit && !canApp),
        onSelect: () => {
          if (selectedShot) toggleShotNeedsReview(selectedShot.id);
        },
      },
    ],
    Playback: [
      {
        id: 'pb-toggle',
        label: 'Play / Pause',
        shortcut: 'Space',
        onSelect: togglePlay,
      },
      {
        id: 'pb-rev',
        label: 'Shuttle Reverse',
        shortcut: 'J',
        onSelect: shuttleReverse,
      },
      {
        id: 'pb-pause',
        label: 'Pause',
        shortcut: 'K',
        onSelect: shuttlePause,
      },
      {
        id: 'pb-fwd',
        label: 'Shuttle Forward',
        shortcut: 'L',
        onSelect: shuttleForward,
      },
      {
        id: 'pb-in',
        label: 'Mark In',
        shortcut: 'I',
        dividerBefore: true,
        onSelect: markIn,
      },
      {
        id: 'pb-out',
        label: 'Mark Out',
        shortcut: 'O',
        onSelect: markOut,
      },
      {
        id: 'pb-clear',
        label: 'Clear In / Out',
        onSelect: clearMarks,
      },
      {
        id: 'pb-home',
        label: 'Go to Start',
        shortcut: 'Home',
        dividerBefore: true,
        onSelect: () => jumpToEdge('start'),
      },
    ],
    Workspace: [
      {
        id: 'ws-default',
        label: 'Preset: Default Board',
        onSelect: () => applyLayoutPreset('default'),
      },
      {
        id: 'ws-viewer',
        label: 'Preset: Viewer Focus',
        onSelect: () => applyLayoutPreset('viewer_focus'),
      },
      {
        id: 'ws-grid',
        label: 'Preset: Grid Review',
        onSelect: () => applyLayoutPreset('grid_review'),
      },
      {
        id: 'ws-reset',
        label: 'Reset Layout',
        dividerBefore: true,
        onSelect: resetBoardLayout,
      },
    ],
    Help: [
      {
        id: 'help-walkthrough',
        label: 'First-Time Walkthrough…',
        onSelect: () => openWalkthrough(0),
      },
      {
        id: 'help-sample-scene',
        label: 'Load Sample Scene (Glass Meridian)',
        onSelect: () => {
          const pid = loadSampleScene();
          navigate({ name: 'project', projectId: pid, stage: 'board' });
        },
      },
      {
        id: 'help-shortcuts',
        label: 'Keyboard Shortcuts…',
        shortcut: '?',
        dividerBefore: true,
        onSelect: () => setShortcutsOpen(true),
      },
      {
        id: 'help-cmd',
        label: 'Command Palette…',
        shortcut: '⌘K',
        onSelect: () => setCommandPaletteOpen(true),
      },
    ],
  };

  const menuKeys: MenuKey[] = [
    'File',
    'Edit',
    'View',
    'Scene',
    'Shot',
    'Playback',
    'Workspace',
    'Help',
  ];

  const renderSavedLabel = () => {
    if (saveState === 'saving') return 'SAVING';
    if (saveState === 'offline') return 'OFFLINE';
    if (saveState === 'error') return 'SAVE ERR';
    return storageBackend === 'indexeddb' ? 'SAVED · IDB' : 'SAVED · MEM';
  };

  return (
    <header className="h-[34px] shrink-0 bg-[var(--bg-panel)] border-b border-[var(--divider-dark)] px-2 flex items-center justify-between gap-2 relative z-30">
      {/* Left: App Icon + Native-Style Menus */}
      <div className="flex items-center gap-0.5 min-w-0">
        <button
          type="button"
          onClick={() => setProjectManagerOpen(true)}
          title="Open Project Manager (⌘O)"
          aria-label="Open Project Manager"
          className="h-[24px] w-[24px] flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] mr-1 cursor-pointer shrink-0"
        >
          <BrandMark size={17} />
        </button>

        <nav aria-label="Application Menu" className="hidden md:flex items-center">
          {menuKeys.map((key) => {
            const active = openMenu === key;
            return (
              <div key={key} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(active ? null : key)}
                  onMouseEnter={() => {
                    if (openMenu && openMenu !== key) setOpenMenu(key);
                  }}
                  className={`h-[24px] px-2 rounded-[var(--radius-sm)] text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--bg-active)] text-[var(--accent-amber)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {key}
                </button>

                {active && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setOpenMenu(null)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute left-0 top-[26px] z-40 w-56 bg-[var(--bg-raised)] border border-[var(--divider-dark)] rounded-[var(--radius-md)] shadow-lg py-1"
                    >
                      {menus[key].map((entry) => (
                        <React.Fragment key={entry.id}>
                          {entry.dividerBefore && (
                            <div className="my-1 border-t border-[var(--divider-dark)]" />
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            disabled={entry.disabled}
                            onClick={() => {
                              entry.onSelect();
                              setOpenMenu(null);
                            }}
                            className="w-full h-[26px] px-2.5 flex items-center justify-between gap-2 text-left text-[11px] text-[var(--text-primary)] hover:bg-[var(--accent-amber-dim)] hover:text-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <span className="w-3 text-[var(--accent-amber)] font-mono-tech text-[10px]">
                                {entry.checked ? '✓' : ''}
                              </span>
                              <span className="truncate">{entry.label}</span>
                            </span>
                            {entry.shortcut && (
                              <span className="font-mono-tech text-[10px] text-[var(--text-muted)] shrink-0">
                                {entry.shortcut}
                              </span>
                            )}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setProjectManagerOpen(true)}
          className="md:hidden h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--bg-raised)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
        >
          <FolderOpen size={16} />
          <span>Projects</span>
        </button>
      </div>

      {/* Center: Project Title */}
      <button
        type="button"
        onClick={() => setProjectManagerOpen(true)}
        title="Switch Project (⌘O)"
        className="px-2.5 h-[24px] rounded-[var(--radius-sm)] hover:bg-[var(--bg-raised)] flex items-center gap-2 min-w-0 cursor-pointer transition-colors"
      >
        <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
          {activeProject?.title ?? db?.workspace.name ?? "Director's Ghost"}
        </span>
        {activeProject && (
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)] hidden sm:inline">
            {activeProject.aspectRatio} · Rev {activeProject.boardRevision}
          </span>
        )}
      </button>

      {/* Right Toolbar */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          disabled={!canUndo}
          onClick={undo}
          title="Undo (⌘Z)"
          aria-label="Undo"
          className="h-[24px] w-[24px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={redo}
          title="Redo (⇧⌘Z)"
          aria-label="Redo"
          className="h-[24px] w-[24px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Redo2 size={16} />
        </button>

        <span
          className={`hidden lg:inline-flex items-center h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--bg-input)] border border-[var(--divider-dark)] font-mono-tech text-[10px] ${
            saveState === 'offline'
              ? 'text-[var(--accent-amber)]'
              : saveState === 'error'
                ? 'text-[var(--status-failed)]'
                : 'text-[var(--text-muted)]'
          }`}
        >
          {renderSavedLabel()}
        </span>

        {!isInstalled && isInstallable && (
          <button
            type="button"
            onClick={() => void install()}
            title="Install desktop app"
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] flex items-center gap-1 hover:bg-[var(--accent-amber-strong)] cursor-pointer"
          >
            <Download size={16} />
            <span className="hidden sm:inline">Install</span>
          </button>
        )}

        {!isInstalled && !isInstallable && isIOS && (
          <button
            type="button"
            onClick={() => setIosHelpOpen(true)}
            title="Install on iOS"
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--bg-raised)] border border-[var(--divider-light)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
          >
            <Download size={16} />
            <span className="hidden sm:inline">Install</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title="Toggle Fullscreen (F11)"
          aria-label="Toggle Fullscreen"
          className="h-[24px] w-[24px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>

        {/* Simulated Presence-Lite Collaborator Chips */}
        {presenceEntries.length > 0 && (
          <div className="relative hidden xl:flex items-center">
            <button
              type="button"
              onClick={() => {
                setPresenceOpen((o) => !o);
                setNotifOpen(false);
              }}
              aria-label="Simulated active collaborators"
              title="Simulated active collaborators on this stage"
              className="h-[24px] px-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-input)] border border-[var(--divider-dark)] hover:border-[var(--border-bold)] flex items-center gap-1 cursor-pointer"
            >
              <span className="flex items-center -space-x-1">
                {presenceEntries.map((p) => (
                  <span
                    key={p.member.id}
                    className="w-4 h-4 rounded-[2px] border border-[var(--bg-panel)] font-mono-tech text-[8px] font-bold flex items-center justify-center text-[#111113]"
                    style={{ backgroundColor: p.member.avatarColor }}
                  >
                    {p.member.initials}
                  </span>
                ))}
              </span>
              <span className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                SIMULATED
              </span>
            </button>

            {presenceOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setPresenceOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 top-[28px] z-40 w-72 bg-[var(--bg-raised)] border border-[var(--divider-dark)] rounded-[var(--radius-md)] shadow-lg p-2 space-y-1.5">
                  <div className="flex items-center justify-between border-b border-[var(--divider-dark)] pb-1">
                    <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                      Active on Stage (Simulated)
                    </span>
                    <span className="font-mono-tech text-[9px] px-1 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] text-[var(--accent-amber-strong)]">
                      SIMULATED
                    </span>
                  </div>
                  {presenceEntries.map((p) => (
                    <div
                      key={p.member.id}
                      className="flex items-center gap-2 p-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)]"
                    >
                      <span
                        className="w-5 h-5 rounded-[2px] font-mono-tech text-[9px] font-bold flex items-center justify-center text-[#111113] shrink-0"
                        style={{ backgroundColor: p.member.avatarColor }}
                      >
                        {p.member.initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                          {p.member.name} · <span className="text-[var(--text-muted)]">{p.member.role}</span>
                        </div>
                        <div className="font-mono-tech text-[9px] text-[var(--text-muted)] truncate">
                          {p.stageLabel}: {p.activity}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Global Notifications Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setPresenceOpen(false);
            }}
            aria-label={`Notifications (${unreadNotifCount} unread)`}
            title="Notifications"
            className="h-[24px] px-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-raised)] border border-[var(--divider-light)] hover:border-[var(--border-bold)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 cursor-pointer relative"
          >
            <Bell size={14} />
            {unreadNotifCount > 0 && (
              <span className="min-w-[15px] h-[15px] px-1 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] font-mono-tech text-[9px] font-bold flex items-center justify-center">
                {unreadNotifCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setNotifOpen(false)}
                aria-hidden="true"
              />
              <div
                role="dialog"
                aria-label="Notifications Panel"
                className="absolute right-0 top-[28px] z-40 w-[340px] max-h-[420px] bg-[var(--bg-raised)] border border-[var(--divider-dark)] rounded-[var(--radius-md)] shadow-xl flex flex-col overflow-hidden"
              >
                <div className="px-2.5 py-2 border-b border-[var(--divider-dark)] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                    Notifications ({unreadNotifCount} unread)
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateDb((prev) => markAllNotificationsRead(prev), false)}
                      className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[9px] text-[var(--text-label)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck size={10} />
                      <span>Mark all read</span>
                    </button>
                    <button
                      type="button"
                      title="Notification preferences"
                      onClick={() => {
                        setNotifOpen(false);
                        if (!activeProject) {
                          navigate({ name: 'workspace' });
                          return;
                        }
                        navigate({
                          name: 'project',
                          projectId: activeProject.id,
                          stage: 'settings',
                        });
                      }}
                      className="h-[20px] w-[20px] rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[var(--text-label)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                    >
                      <SlidersHorizontal size={10} />
                    </button>
                  </div>
                </div>

                <div className="px-2 py-1.5 border-b border-[var(--divider-dark)] flex items-center gap-1 flex-wrap bg-[var(--surface-panel)]">
                  {(
                    [
                      ['all', 'All'],
                      ['unread', 'Unread'],
                      ['mention', 'Mentions'],
                      ['approval', 'Approvals'],
                      ['job_export', 'Jobs & Exports'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setNotifFilter(key)}
                      className={`px-1.5 py-0.5 rounded-[2px] font-mono-tech text-[9px] cursor-pointer ${
                        notifFilter === key
                          ? 'bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                          : 'bg-[var(--surface-well)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--divider-dark)]">
                  {filteredNotifications.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-[var(--text-muted)]">
                      No notifications match this filter.
                    </div>
                  ) : (
                    filteredNotifications.slice(0, 25).map((n) => (
                      <div
                        key={n.id}
                        className={`p-2.5 text-[11px] space-y-1 transition-colors ${
                          n.read ? 'bg-[var(--bg-raised)] opacity-75' : 'bg-[var(--surface-panel)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              updateDb((prev) => markNotificationRead(prev, n.id, true), false);
                              setNotifOpen(false);
                              navigate(parseHashRoute(n.routeHash));
                            }}
                            className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent-amber)] cursor-pointer flex-1"
                          >
                            {!n.read && (
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--accent-amber)] mr-1.5 align-middle" />
                            )}
                            {n.title}
                          </button>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => updateDb((prev) => markNotificationRead(prev, n.id, true), false)}
                              className="font-mono-tech text-[9px] text-[var(--accent-amber)] hover:underline shrink-0 cursor-pointer"
                            >
                              Read
                            </button>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--text-label)] leading-snug">
                          {n.detail}
                        </div>
                        <div className="font-mono-tech text-[9px] text-[var(--text-muted)] flex items-center justify-between">
                          <span>{(n.category ?? 'system').toUpperCase()}</span>
                          <span>{n.createdAt.slice(0, 16).replace('T', ' ')}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setDemoControlsOpen(true)}
          title="Demo Controls"
          aria-label="Demo Controls"
          className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--bg-raised)] border border-[var(--divider-light)] hover:border-[var(--border-bold)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sliders size={14} className="shrink-0" />
          <span className="hidden lg:inline">Demo Controls</span>
        </button>

        {/* User & Role Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setRoleMenuOpen((o) => !o)}
            aria-expanded={roleMenuOpen}
            aria-haspopup="menu"
            title="Switch Demo Role"
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--bg-raised)] border border-[var(--divider-light)] hover:border-[var(--border-bold)] flex items-center gap-1.5 cursor-pointer"
          >
            <span className="text-[11px] text-[var(--text-primary)] font-medium hidden sm:inline">
              {currentUser.name}
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
              {currentUser.role}
            </span>
            <ChevronDown size={14} className="text-[var(--text-muted)]" />
          </button>

          {roleMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setRoleMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                className="absolute right-0 top-[28px] z-40 w-64 bg-[var(--bg-raised)] border border-[var(--divider-dark)] rounded-[var(--radius-md)] shadow-lg p-1"
              >
                <div className="px-2 py-1.5 border-b border-[var(--divider-dark)]">
                  <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate">
                    {currentUser.email} · Demo session
                  </div>
                </div>
                {ALL_ROLES.map((role) => {
                  const active = currentUser.role === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        switchRole(role);
                        setRoleMenuOpen(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-[var(--radius-sm)] cursor-pointer transition-colors ${
                        active
                          ? 'bg-[var(--accent-amber-dim)] text-[var(--accent-amber-strong)]'
                          : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-medium">
                        <span>{role}</span>
                        {active && <span className="font-mono-tech text-[10px]">ACTIVE</span>}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] leading-tight mt-0.5">
                        {getRoleDescription(role)}
                      </div>
                    </button>
                  );
                })}
                <div className="mt-1 pt-1 border-t border-[var(--divider-dark)] space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setRoleMenuOpen(false);
                      navigate({ name: 'landing' });
                    }}
                    className="w-full h-[26px] px-2 rounded-[var(--radius-sm)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Home size={14} />
                    <span>Back to Landing Page</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setRoleMenuOpen(false);
                      signOut();
                    }}
                    className="w-full h-[26px] px-2 rounded-[var(--radius-sm)] text-[11px] text-[var(--accent-amber-strong)] hover:bg-[var(--accent-amber-dim)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut size={14} />
                    <span>Sign Out to Landing Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoleMenuOpen(false);
                      void resetDemoData();
                    }}
                    className="w-full h-[26px] px-2 rounded-[var(--radius-sm)] text-[11px] text-[var(--status-failed)] hover:bg-[var(--status-failed-dim)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={14} />
                    <span>Reset demo workspace</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={signOut}
          title="Sign out to Landing Page"
          aria-label="Sign out to Landing Page"
          className="h-[24px] w-[24px] rounded-[var(--radius-sm)] bg-[var(--bg-raised)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-secondary)] hover:text-[var(--accent-amber)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <LogOut size={13} />
        </button>
      </div>

      {/* iOS Safari Install Sheet */}
      {iosHelpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xs bg-[var(--bg-panel)] border border-[var(--divider-light)] rounded-[var(--radius-md)] p-4 space-y-3">
            <h3 className="text-[12px] font-semibold text-[var(--text-primary)]">
              Install Director&apos;s Ghost on iOS
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              1. Open Safari&apos;s Share sheet.
              <br />
              2. Choose Add to Home Screen for standalone desktop framing.
            </p>
            <button
              type="button"
              onClick={() => setIosHelpOpen(false)}
              className="w-full h-[28px] rounded-[var(--radius-sm)] bg-[var(--bg-raised)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
