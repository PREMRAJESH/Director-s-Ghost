import { createContext, useContext } from 'react';
import type {
  BoardLayoutState,
  GenerationJob,
  JobSpeed,
  LayoutPreset,
  Project,
  Role,
  SaveState,
  StudioDatabase,
  WorkspaceMember,
} from '../types/studio';
import type { StorageBackend } from '../repositories/studioRepository';
import type { AppRoute } from '../router/hashRouter';
import type { EnqueueJobRequest } from '../lib/jobs/jobEngine';
import type { ValidationRuleCode } from '../lib/ai/validators';
import type { DemoSignInInput } from '../providers/auth';

export interface DemoControlsState {
  drawerOpen: boolean;
  forceNextJobFailure: boolean;
  injectInvalidAIOutput: boolean;
  invalidAIRule: ValidationRuleCode;
  jobSpeed: JobSpeed;
  simulateOffline: boolean;
  localOnlyAI: boolean;
}

export interface JobFailureToast {
  id: string;
  jobId: string;
  projectId: string;
  title: string;
  message: string;
  validationErrors?: string[];
  createdAt: string;
}

export interface StudioContextValue {
  db: StudioDatabase | null;
  loading: boolean;
  loadError: string | null;
  saveState: SaveState;
  storageBackend: StorageBackend;
  currentUser: WorkspaceMember;
  isAuthenticated: boolean;
  authDialogOpen: boolean;
  availableRoles: ReadonlyArray<Role>;
  route: AppRoute;
  activeProject: Project | null;
  boardLayout: BoardLayoutState;
  demoControls: DemoControlsState;
  projectManagerOpen: boolean;
  commandPaletteOpen: boolean;
  shortcutsOpen: boolean;
  jobsDrawerOpen: boolean;
  walkthroughOpen: boolean;
  walkthroughStep: number;
  failureToasts: JobFailureToast[];
  canUndo: boolean;
  canRedo: boolean;
  navigate: (route: AppRoute) => void;
  switchRole: (role: Role) => void;
  setAuthDialogOpen: (open: boolean) => void;
  signIn: (input?: DemoSignInInput, nextRoute?: AppRoute) => void;
  signOut: () => void;
  updateDb: (updater: (prev: StudioDatabase) => StudioDatabase, recordUndo?: boolean) => void;
  updateBoardLayout: (partial: Partial<BoardLayoutState>) => void;
  resetBoardLayout: () => void;
  applyLayoutPreset: (preset: LayoutPreset) => void;
  undo: () => void;
  redo: () => void;
  resetDemoData: () => Promise<void>;
  setDemoControlsOpen: (open: boolean) => void;
  setProjectManagerOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  setJobsDrawerOpen: (open: boolean) => void;
  openWalkthrough: (startStep?: number) => void;
  closeWalkthrough: () => void;
  setWalkthroughStep: (step: number) => void;
  loadSampleScene: () => string;
  toggleForceNextJobFailure: () => void;
  toggleInjectInvalidAIOutput: () => void;
  setInvalidAIRule: (rule: ValidationRuleCode) => void;
  setJobSpeed: (speed: JobSpeed) => void;
  toggleSimulateOffline: () => void;
  toggleLocalOnlyAI: () => void;
  consumeNextJobFailure: () => boolean;
  enqueueJob: (req: Omit<EnqueueJobRequest, 'actorId'>) => GenerationJob | null;
  retryJob: (jobId: string) => GenerationJob | null;
  cancelJob: (jobId: string) => boolean;
  clearCompletedJobs: (projectId?: string) => void;
  dismissFailureToast: (id: string) => void;
}

export const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error('useStudio must be used inside StudioProvider');
  }
  return ctx;
}
