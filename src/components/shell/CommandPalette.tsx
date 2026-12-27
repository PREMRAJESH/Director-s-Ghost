import React, { useState, useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { useBoardController } from '../../state/useBoardController';

interface PaletteAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    activeProject,
    commandPaletteOpen,
    setCommandPaletteOpen,
    boardLayout,
    updateBoardLayout,
    resetBoardLayout,
    applyLayoutPreset,
    navigate,
    setProjectManagerOpen,
    setDemoControlsOpen,
    setShortcutsOpen,
    openWalkthrough,
    loadSampleScene,
  } = useStudio();

  const {
    shots,
    selectShot,
    togglePlay,
    markIn,
    markOut,
    clearMarks,
    setActiveSceneFilter,
  } = useBoardController();

  const [query, setQuery] = useState('');
  const projectId = activeProject?.id ?? null;

  const actions = useMemo<PaletteAction[]>(() => {
    const projectActions: PaletteAction[] = projectId
      ? [
          {
            id: 'cmd-stage-overview',
            label: 'Go to Project Overview',
            category: 'Navigate',
            run: () => navigate({ name: 'project', projectId, stage: 'overview' }),
          },
          {
            id: 'cmd-stage-script',
            label: 'Go to Script Page',
            category: 'Navigate',
            run: () => navigate({ name: 'project', projectId, stage: 'script' }),
          },
          {
            id: 'cmd-stage-desk',
            label: "Go to Director's Desk",
            category: 'Navigate',
            run: () => navigate({ name: 'project', projectId, stage: 'desk' }),
          },
          {
            id: 'cmd-stage-develop',
            label: 'Go to Develop Bibles',
            category: 'Navigate',
            run: () =>
              navigate({
                name: 'project',
                projectId,
                stage: 'develop',
                developSection: 'characters',
              }),
          },
          {
            id: 'cmd-stage-board',
            label: 'Go to Board',
            category: 'Navigate',
            run: () => navigate({ name: 'project', projectId, stage: 'board' }),
          },
          {
            id: 'cmd-stage-animatic',
            label: 'Go to Animatic',
            category: 'Navigate',
            run: () => navigate({ name: 'project', projectId, stage: 'animatic' }),
          },
          {
            id: 'cmd-stage-handoff',
            label: 'Go to Handoff & Export',
            category: 'Navigate',
            run: () => navigate({ name: 'project', projectId, stage: 'handoff' }),
          },
          {
            id: 'cmd-stage-review',
            label: 'Go to Review & Comments',
            category: 'Navigate',
            run: () => navigate({ name: 'project', projectId, stage: 'review' }),
          },
          {
            id: 'cmd-stage-settings',
            label: 'Go to Project Settings',
            category: 'Navigate',
            run: () => navigate({ name: 'project', projectId, stage: 'settings' }),
          },
        ]
      : [];

    const base: PaletteAction[] = [
      {
        id: 'cmd-projects',
        label: 'Open Project Manager',
        category: 'File',
        shortcut: '⌘O',
        run: () => setProjectManagerOpen(true),
      },
      {
        id: 'cmd-workspace',
        label: 'Go to Workspace Dashboard',
        category: 'Navigate',
        run: () => navigate({ name: 'workspace' }),
      },
      ...projectActions,
      {
        id: 'cmd-grid',
        label: 'Switch to Shot Grid View',
        category: 'View',
        shortcut: 'G',
        run: () => updateBoardLayout({ centerMode: 'grid' }),
      },
      {
        id: 'cmd-viewer',
        label: 'Switch to Large Viewer',
        category: 'View',
        shortcut: 'V',
        run: () => updateBoardLayout({ centerMode: 'viewer' }),
      },
      {
        id: 'cmd-safe',
        label: boardLayout.showSafeGuides ? 'Hide Safe Area Guides' : 'Show Safe Area Guides',
        category: 'View',
        run: () => updateBoardLayout({ showSafeGuides: !boardLayout.showSafeGuides }),
      },
      {
        id: 'cmd-pool',
        label: boardLayout.showMediaPool ? 'Hide Media Pool' : 'Show Media Pool',
        category: 'Panels',
        run: () => updateBoardLayout({ showMediaPool: !boardLayout.showMediaPool }),
      },
      {
        id: 'cmd-insp',
        label: boardLayout.showInspector ? 'Hide Inspector' : 'Show Inspector',
        category: 'Panels',
        run: () => updateBoardLayout({ showInspector: !boardLayout.showInspector }),
      },
      {
        id: 'cmd-tl',
        label: boardLayout.showTimeline ? 'Hide Timeline' : 'Show Timeline',
        category: 'Panels',
        run: () => updateBoardLayout({ showTimeline: !boardLayout.showTimeline }),
      },
      {
        id: 'cmd-preset-default',
        label: 'Workspace Preset: Default Board',
        category: 'Workspace',
        run: () => applyLayoutPreset('default'),
      },
      {
        id: 'cmd-preset-focus',
        label: 'Workspace Preset: Viewer Focus',
        category: 'Workspace',
        run: () => applyLayoutPreset('viewer_focus'),
      },
      {
        id: 'cmd-preset-grid',
        label: 'Workspace Preset: Grid Review',
        category: 'Workspace',
        run: () => applyLayoutPreset('grid_review'),
      },
      {
        id: 'cmd-reset-layout',
        label: 'Reset Panel Layout',
        category: 'Workspace',
        run: resetBoardLayout,
      },
      {
        id: 'cmd-play',
        label: 'Toggle Play / Pause',
        category: 'Playback',
        shortcut: 'Space',
        run: togglePlay,
      },
      {
        id: 'cmd-in',
        label: 'Mark In at Playhead',
        category: 'Playback',
        shortcut: 'I',
        run: markIn,
      },
      {
        id: 'cmd-out',
        label: 'Mark Out at Playhead',
        category: 'Playback',
        shortcut: 'O',
        run: markOut,
      },
      {
        id: 'cmd-clear-io',
        label: 'Clear In / Out Marks',
        category: 'Playback',
        run: clearMarks,
      },
      {
        id: 'cmd-demo',
        label: 'Open Demo Controls',
        category: 'Tools',
        run: () => setDemoControlsOpen(true),
      },
      {
        id: 'cmd-walkthrough',
        label: 'Start First-Time Walkthrough',
        category: 'Help',
        run: () => openWalkthrough(0),
      },
      {
        id: 'cmd-load-sample',
        label: 'Load Sample Scene (Glass Meridian)',
        category: 'File',
        run: () => {
          const pid = loadSampleScene();
          navigate({ name: 'project', projectId: pid, stage: 'board' });
        },
      },
      {
        id: 'cmd-shortcuts',
        label: 'Show Keyboard Shortcuts',
        category: 'Help',
        shortcut: '?',
        run: () => setShortcutsOpen(true),
      },
    ];

    const shotActions: PaletteAction[] = shots.map((shot) => ({
      id: `jump-${shot.id}`,
      label: `Jump to Shot ${shot.shotCode} (${shot.type} · ${shot.lens})`,
      category: 'Shot',
      run: () => {
        setActiveSceneFilter('all');
        selectShot(shot.id, true);
      },
    }));

    return [...base, ...shotActions];
  }, [
    shots,
    projectId,
    boardLayout,
    updateBoardLayout,
    resetBoardLayout,
    applyLayoutPreset,
    navigate,
    setProjectManagerOpen,
    setDemoControlsOpen,
    setShortcutsOpen,
    openWalkthrough,
    loadSampleScene,
    togglePlay,
    markIn,
    markOut,
    clearMarks,
    selectShot,
    setActiveSceneFilter,
  ]);

  if (!commandPaletteOpen) return null;

  const q = query.trim().toLowerCase();
  const visible = actions.filter(
    (a) => !q || a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/60 p-4"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[var(--bg-panel)] border border-[var(--divider-light)] rounded-[var(--radius-md)] shadow-2xl overflow-hidden"
      >
        <div className="h-[36px] px-3 border-b border-[var(--divider-dark)] bg-[var(--bg-input)] flex items-center gap-2">
          <Search size={16} className="text-[var(--accent-amber)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setCommandPaletteOpen(false);
              if (e.key === 'Enter' && visible[0]) {
                visible[0].run();
                setCommandPaletteOpen(false);
                setQuery('');
              }
            }}
            placeholder="Type a command or shot number (e.g. 1/4, Viewer, Reset)…"
            className="flex-1 bg-transparent text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(false)}
            aria-label="Close Command Palette"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto py-1">
          {visible.length === 0 ? (
            <div className="px-3 py-4 text-[11px] text-[var(--text-muted)] text-center">
              No matching commands.
            </div>
          ) : (
            visible.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => {
                  action.run();
                  setCommandPaletteOpen(false);
                  setQuery('');
                }}
                className="w-full h-[28px] px-3 flex items-center justify-between gap-2 text-left text-[11px] text-[var(--text-primary)] hover:bg-[var(--accent-amber-dim)] hover:text-[var(--accent-amber-strong)] cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="font-mono-tech text-[10px] text-[var(--text-muted)] w-16 shrink-0">
                    {action.category}
                  </span>
                  <span className="truncate">{action.label}</span>
                </span>
                {action.shortcut && (
                  <span className="font-mono-tech text-[10px] text-[var(--text-muted)] shrink-0">
                    {action.shortcut}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
