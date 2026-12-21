import React from 'react';
import { useStudio } from '../../state/useStudio';
import { useBoardController } from '../../state/useBoardController';
import { secondsToTimecode } from '../../lib/timecode';
import { getManifestStats } from '../../lib/assetManifest';

export const StatusBar: React.FC = () => {
  const {
    db,
    activeProject,
    saveState,
    storageBackend,
    boardLayout,
    navigate,
    setJobsDrawerOpen,
  } = useStudio();
  const { playheadSec, isPlaying, shuttleRate } = useBoardController();

  const jobs = activeProject?.jobs ?? [];
  const activeJobs = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length;
  const failedJobs = jobs.filter((j) => j.status === 'failed').length;
  const assetStats = getManifestStats();

  const creditBalance = db?.workspace.creditBalance ?? 1420;
  const creditLimit = db?.workspace.creditLimit ?? 2000;

  const saveLabel =
    saveState === 'offline'
      ? 'OFFLINE'
      : saveState === 'saving'
        ? 'SAVING'
        : saveState === 'error'
          ? 'ERR'
          : storageBackend === 'indexeddb'
            ? 'SAVED · IDB'
            : 'SAVED · MEM';

  return (
    <footer className="h-[22px] shrink-0 bg-[var(--bg-app)] border-t border-[var(--divider-dark)] px-2.5 flex items-center justify-between font-mono-tech text-[10px] text-[var(--text-muted)]">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-[var(--accent-amber)] font-semibold">DEMO MODE</span>
        <span aria-hidden="true">|</span>
        <span className={saveState === 'offline' ? 'text-[var(--accent-amber)]' : ''}>
          {saveLabel}
        </span>
        <span aria-hidden="true">|</span>
        <button
          type="button"
          onClick={() => setJobsDrawerOpen(true)}
          aria-label="Open Jobs Drawer"
          title="Open Jobs & Generation Queue"
          className={`transition-colors cursor-pointer hover:text-[var(--accent-amber)] ${
            failedJobs > 0
              ? 'text-[var(--status-failed)] font-semibold'
              : activeJobs > 0
                ? 'text-[var(--accent-amber)]'
                : 'text-[var(--text-label)]'
          }`}
        >
          JOBS {activeJobs} ACTIVE
          {failedJobs > 0 ? ` · ${failedJobs} FAILED` : ''}
        </button>
        <span aria-hidden="true">|</span>
        <button
          type="button"
          onClick={() => navigate({ name: 'demo-assets' })}
          title="Open Demo Assets Registry (#/demo-assets)"
          className="text-[var(--text-label)] hover:text-[var(--accent-amber)] transition-colors cursor-pointer"
        >
          {`ASSETS ${assetStats.filled}/${assetStats.total}`}
        </button>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="hidden sm:inline">
          CREDITS {creditBalance}/{creditLimit}
        </span>
        <span className="hidden sm:inline" aria-hidden="true">
          |
        </span>
        <span className={isPlaying ? 'text-[var(--accent-amber)]' : 'text-[var(--text-primary)]'}>
          TC {secondsToTimecode(playheadSec, 24)}
          {shuttleRate !== 0 && shuttleRate !== 1 ? ` (${shuttleRate}x)` : ''}
        </span>
        <span aria-hidden="true">|</span>
        <span>ZOOM {boardLayout.viewerZoom}%</span>
      </div>
    </footer>
  );
};
