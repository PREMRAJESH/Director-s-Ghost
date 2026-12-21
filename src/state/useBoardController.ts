import { createContext, useContext } from 'react';
import type { ApprovalStatus, Shot } from '../types/studio';

export type ShuttleRate = -2 | -1 | 0 | 1 | 2;
export type InspectorSectionKey = 'shot' | 'camera' | 'story' | 'lighting' | 'continuity';
export type BoardSmartFilter = 'all' | 'needs_review' | 'approved' | 'failed' | 'affected_by_ref';
export type SelectionMode = 'single' | 'toggle' | 'range';

export interface BoardControllerValue {
  shots: Shot[];
  selectedShotId: string | null;
  selectedShotIds: string[];
  selectedShot: Shot | null;
  activeSceneFilter: string; // 'all' | sceneId
  smartFilter: BoardSmartFilter;
  playheadSec: number;
  totalDurationSec: number;
  isPlaying: boolean;
  shuttleRate: ShuttleRate;
  inSec: number | null;
  outSec: number | null;
  selectShot: (shotId: string, syncPlayhead?: boolean) => void;
  toggleShotSelection: (shotId: string, mode: SelectionMode, visibleOrderIds?: string[]) => void;
  clearShotSelection: () => void;
  setActiveSceneFilter: (sceneId: string) => void;
  setSmartFilter: (filter: BoardSmartFilter) => void;
  seekToSec: (sec: number) => void;
  togglePlay: () => void;
  shuttleReverse: () => void;
  shuttlePause: () => void;
  shuttleForward: () => void;
  markIn: () => void;
  markOut: () => void;
  clearMarks: () => void;
  stepShot: (delta: -1 | 1) => void;
  stepScene: (delta: -1 | 1) => void;
  jumpToEdge: (edge: 'start' | 'end') => void;
  addShot: (sceneId: string, afterShotId?: string) => string | null;
  duplicateShot: (shotId: string) => void;
  updateShot: (shotId: string, updater: (shot: Shot) => Shot) => void;
  resetShotSection: (shotId: string, section: InspectorSectionKey) => void;
  setShotStatus: (shotId: string, status: ApprovalStatus) => void;
  toggleShotNeedsReview: (shotId: string) => void;
  deleteShot: (shotId: string) => void;
  reorderShots: (draggedShotIds: string[], targetShotId: string | null, targetSceneId?: string) => void;
  moveShotToScene: (shotId: string, targetSceneId: string) => void;
  renameScene: (sceneId: string, newName: string) => void;
  bulkSetStatus: (shotIds: string[], status: ApprovalStatus) => void;
  bulkSetDuration: (shotIds: string[], duration: number) => void;
  bulkDeleteShots: (shotIds: string[]) => void;
  acceptFrameVersion: (
    shotId: string,
    versionId: string,
    forceOverwriteApproved?: boolean
  ) => { changed: boolean; reason?: string };
}

export const BoardControllerContext = createContext<BoardControllerValue | null>(null);

export function useBoardController(): BoardControllerValue {
  const ctx = useContext(BoardControllerContext);
  if (!ctx) {
    throw new Error('useBoardController must be used inside BoardControllerProvider');
  }
  return ctx;
}
