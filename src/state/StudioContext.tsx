import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  BoardLayoutState,
  GenerationJob,
  JobSpeed,
  LayoutPreset,
  Role,
  SaveState,
  StudioDatabase,
} from '../types/studio';
import { createAuthProvider, type DemoSignInInput } from '../providers/auth';
import { IndexedDBRepository, type StorageBackend } from '../repositories/studioRepository';
import { useUndoRedo } from '../hooks/useUndoRedo';
import {
  createCleanProductionDatabase,
  DEFAULT_BOARD_LAYOUT,
} from '../data/productionSeed';
import {
  createSampleSceneProject,
  SAMPLE_SCENE_PROJECT_ID,
} from '../data/sampleScene';
import { buildHashRoute, parseHashRoute, type AppRoute } from '../router/hashRouter';
import { MockAIProvider } from '../lib/ai/mockAiProvider';
import type { ValidationRuleCode } from '../lib/ai/validators';
import { StudioJobRunner, type EnqueueJobRequest } from '../lib/jobs/jobEngine';
import {
  StudioContext,
  type DemoControlsState,
  type JobFailureToast,
  type StudioContextValue,
} from './useStudio';

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authProvider] = useState(() => createAuthProvider());
  const [repo] = useState(() => new IndexedDBRepository());

  const [session, setSession] = useState(() => authProvider.getSession());
  const [db, setDb] = useState<StudioDatabase | null>(null);
  const dbRef = useRef<StudioDatabase | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [storageBackend, setStorageBackend] = useState<StorageBackend>('memory');
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : { name: 'landing' }
  );

  const [demoControls, setDemoControls] = useState<DemoControlsState>({
    drawerOpen: false,
    forceNextJobFailure: false,
    injectInvalidAIOutput: false,
    invalidAIRule: 'CHAR_NOT_IN_CONFIRMED_CAST',
    jobSpeed: 'normal',
    simulateOffline: false,
    localOnlyAI: true,
  });
  const demoControlsRef = useRef<DemoControlsState>(demoControls);

  const [projectManagerOpen, setProjectManagerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [jobsDrawerOpen, setJobsDrawerOpen] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [walkthroughStep, setWalkthroughStep] = useState(0);
  const [failureToasts, setFailureToasts] = useState<JobFailureToast[]>([]);

  const sessionUserRef = useRef(session.user);
  useEffect(() => {
    sessionUserRef.current = session.user;
  }, [session.user]);

  const {
    canUndo,
    canRedo,
    recordBeforeChange,
    undo: undoStack,
    redo: redoStack,
    clear: clearUndoStack,
  } = useUndoRedo<StudioDatabase>(40);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    const targetHash = buildHashRoute(nextRoute);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute(nextRoute);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await repo.load(() =>
          createCleanProductionDatabase(sessionUserRef.current)
        );
        if (!cancelled) {
          dbRef.current = loaded;
          setDb(loaded);
          setStorageBackend(repo.getStorageBackend());
          setSaveState('saved');
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load studio workspace');
          setSaveState('error');
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [repo]);

  const persistDb = useCallback(
    async (nextDb: StudioDatabase) => {
      if (demoControlsRef.current.simulateOffline) {
        setSaveState('offline');
        return;
      }
      setSaveState('saving');
      try {
        await repo.save(nextDb);
        setStorageBackend(repo.getStorageBackend());
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    },
    [repo]
  );

  const updateDb = useCallback(
    (updater: (prev: StudioDatabase) => StudioDatabase, recordUndo = true) => {
      const prev = dbRef.current;
      if (!prev) return;
      if (recordUndo) {
        recordBeforeChange(prev);
      }
      const next = updater(prev);
      dbRef.current = next;
      setDb(next);
      void persistDb(next);
    },
    [persistDb, recordBeforeChange]
  );

  const consumeNextJobFailure = useCallback(() => {
    if (!demoControlsRef.current.forceNextJobFailure) {
      return false;
    }
    const nextControls = { ...demoControlsRef.current, forceNextJobFailure: false };
    demoControlsRef.current = nextControls;
    setDemoControls(nextControls);
    return true;
  }, []);

  const consumeInvalidRuleOverride = useCallback((): ValidationRuleCode | null => {
    if (!demoControlsRef.current.injectInvalidAIOutput) {
      return null;
    }
    const rule = demoControlsRef.current.invalidAIRule;
    const nextControls = { ...demoControlsRef.current, injectInvalidAIOutput: false };
    demoControlsRef.current = nextControls;
    setDemoControls(nextControls);
    return rule;
  }, []);

  const pushFailureToast = useCallback((job: GenerationJob) => {
    const toast: JobFailureToast = {
      id: `toast-${job.id}-${Date.now()}`,
      jobId: job.id,
      projectId: job.projectId,
      title: job.label ?? `${job.kind.replace(/_/g, ' ')} failed`,
      message: job.errorMessage ?? 'Job failed — retry from here or open Jobs drawer.',
      validationErrors: job.validationErrors,
      createdAt: new Date().toISOString(),
    };
    setFailureToasts((prev) => [toast, ...prev.filter((t) => t.jobId !== job.id)].slice(0, 4));
  }, []);

  const dismissFailureToast = useCallback((id: string) => {
    setFailureToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const jobRunnerRef = useRef<StudioJobRunner | null>(null);

  useEffect(() => {
    const runner = new StudioJobRunner(new MockAIProvider(), {
      getDb: () => dbRef.current,
      updateDb: (updater) => updateDb(updater, false),
      getSpeed: () => demoControlsRef.current.jobSpeed,
      isOffline: () => demoControlsRef.current.simulateOffline,
      isLocalOnlyAI: () => demoControlsRef.current.localOnlyAI,
      consumeForcedFailure: consumeNextJobFailure,
      consumeInvalidRuleOverride,
      onFailureToast: pushFailureToast,
    });
    jobRunnerRef.current = runner;
    return () => {
      runner.dispose();
      jobRunnerRef.current = null;
    };
  }, [updateDb, consumeNextJobFailure, consumeInvalidRuleOverride, pushFailureToast]);

  const enqueueJob = useCallback(
    (req: Omit<EnqueueJobRequest, 'actorId'>): GenerationJob | null => {
      return (
        jobRunnerRef.current?.enqueueJob({
          ...req,
          actorId: sessionUserRef.current.id,
        }) ?? null
      );
    },
    []
  );

  const retryJob = useCallback((jobId: string): GenerationJob | null => {
    setFailureToasts((prev) => prev.filter((t) => t.jobId !== jobId));
    return jobRunnerRef.current?.retryJob(jobId, sessionUserRef.current.id, false) ?? null;
  }, []);

  const cancelJob = useCallback((jobId: string): boolean => {
    return jobRunnerRef.current?.cancelJob(jobId) ?? false;
  }, []);

  const clearCompletedJobs = useCallback(
    (projectId?: string) => {
      updateDb(
        (prev) => ({
          ...prev,
          projects: prev.projects.map((p) => {
            if (projectId && p.id !== projectId) return p;
            return {
              ...p,
              jobs: p.jobs.filter((j) => j.status === 'queued' || j.status === 'running' || j.status === 'failed'),
            };
          }),
        }),
        false
      );
    },
    [updateDb]
  );

  const boardLayout: BoardLayoutState = useMemo(() => {
    return {
      ...DEFAULT_BOARD_LAYOUT,
      ...(db?.layoutPreferences?.board ?? {}),
    };
  }, [db?.layoutPreferences?.board]);

  const updateBoardLayout = useCallback(
    (partial: Partial<BoardLayoutState>) => {
      updateDb(
        (prev) => ({
          ...prev,
          layoutPreferences: {
            board: {
              ...DEFAULT_BOARD_LAYOUT,
              ...(prev.layoutPreferences?.board ?? {}),
              ...partial,
            },
          },
        }),
        false
      );
    },
    [updateDb]
  );

  const resetBoardLayout = useCallback(() => {
    updateBoardLayout({ ...DEFAULT_BOARD_LAYOUT });
  }, [updateBoardLayout]);

  const applyLayoutPreset = useCallback(
    (preset: LayoutPreset) => {
      if (preset === 'viewer_focus') {
        updateBoardLayout({
          ...DEFAULT_BOARD_LAYOUT,
          centerMode: 'viewer',
          showMediaPool: false,
          showInspector: true,
          showTimeline: true,
          inspectorWidth: 280,
          timelineHeight: 140,
        });
      } else if (preset === 'grid_review') {
        updateBoardLayout({
          ...DEFAULT_BOARD_LAYOUT,
          centerMode: 'grid',
          showMediaPool: true,
          showInspector: true,
          showTimeline: false,
          mediaPoolWidth: 240,
          inspectorWidth: 300,
        });
      } else {
        updateBoardLayout({ ...DEFAULT_BOARD_LAYOUT });
      }
    },
    [updateBoardLayout]
  );

  const undo = useCallback(() => {
    const prev = dbRef.current;
    if (!prev) return;
    const restored = undoStack(prev);
    if (!restored) return;
    const preservedAudit = prev.auditLog ?? [];
    const nextWithAudit: StudioDatabase = {
      ...restored,
      auditLog: [
        ...preservedAudit,
        {
          id: `aud-undo-${Date.now().toString(36)}`,
          sequence: preservedAudit.length + 1,
          projectId: restored.projects[0]?.id ?? 'workspace',
          actorId: sessionUserRef.current.id,
          actorName: sessionUserRef.current.name,
          actorRole: sessionUserRef.current.role,
          category: 'system',
          action: 'undid workspace edit',
          entityType: 'workspace',
          entityId: restored.workspace.id,
          entityLabel: restored.workspace.name,
          beforeSummary: `Saved ${prev.lastSavedAt}`,
          afterSummary: 'Reverted 1 step (audit log preserved)',
          createdAt: new Date().toISOString(),
        },
      ],
    };
    dbRef.current = nextWithAudit;
    setDb(nextWithAudit);
    void persistDb(nextWithAudit);
  }, [persistDb, undoStack]);

  const redo = useCallback(() => {
    const prev = dbRef.current;
    if (!prev) return;
    const restored = redoStack(prev);
    if (!restored) return;
    const preservedAudit = prev.auditLog ?? [];
    const nextWithAudit: StudioDatabase = {
      ...restored,
      auditLog: [
        ...preservedAudit,
        {
          id: `aud-redo-${Date.now().toString(36)}`,
          sequence: preservedAudit.length + 1,
          projectId: restored.projects[0]?.id ?? 'workspace',
          actorId: sessionUserRef.current.id,
          actorName: sessionUserRef.current.name,
          actorRole: sessionUserRef.current.role,
          category: 'system',
          action: 'redid workspace edit',
          entityType: 'workspace',
          entityId: restored.workspace.id,
          entityLabel: restored.workspace.name,
          beforeSummary: `Saved ${prev.lastSavedAt}`,
          afterSummary: 'Reapplied 1 step (audit log preserved)',
          createdAt: new Date().toISOString(),
        },
      ],
    };
    dbRef.current = nextWithAudit;
    setDb(nextWithAudit);
    void persistDb(nextWithAudit);
  }, [persistDb, redoStack]);

  const switchRole = useCallback(
    (role: Role) => {
      const nextSession = authProvider.switchRole(role);
      sessionUserRef.current = nextSession.user;
      setSession(nextSession);
    },
    [authProvider]
  );

  const signIn = useCallback(
    (input?: DemoSignInInput, nextRoute?: AppRoute) => {
      const nextSession = authProvider.signIn(input);
      sessionUserRef.current = nextSession.user;
      setSession(nextSession);
      setAuthDialogOpen(false);
      updateDb((prev) => {
        const audit = prev.auditLog ?? [];
        return {
          ...prev,
          auditLog: [
            ...audit,
            {
              id: `aud-signin-${Date.now().toString(36)}`,
              sequence: audit.length + 1,
              projectId: prev.projects[0]?.id ?? 'workspace',
              actorId: nextSession.user.id,
              actorName: nextSession.user.name,
              actorRole: nextSession.user.role,
              category: 'system',
              action: 'signed in (demo)',
              entityType: 'workspace',
              entityId: prev.workspace.id,
              entityLabel: prev.workspace.name,
              beforeSummary: 'Signed out',
              afterSummary: `${nextSession.user.name} (${nextSession.user.role})`,
              createdAt: new Date().toISOString(),
            },
          ],
        };
      }, false);
      if (nextRoute) {
        navigate(nextRoute);
      }
    },
    [authProvider, navigate, updateDb]
  );

  const signOut = useCallback(() => {
    const actor = sessionUserRef.current;
    const nextSession = authProvider.signOut();
    sessionUserRef.current = nextSession.user;
    setSession(nextSession);
    setProjectManagerOpen(false);
    setCommandPaletteOpen(false);
    setShortcutsOpen(false);
    setJobsDrawerOpen(false);
    setAuthDialogOpen(false);
    setWalkthroughOpen(false);
    setDemoControls((prev) => {
      const next = { ...prev, drawerOpen: false };
      demoControlsRef.current = next;
      return next;
    });
    updateDb((prev) => {
      const audit = prev.auditLog ?? [];
      return {
        ...prev,
        auditLog: [
          ...audit,
          {
            id: `aud-signout-${Date.now().toString(36)}`,
            sequence: audit.length + 1,
            projectId: prev.projects[0]?.id ?? 'workspace',
            actorId: actor.id,
            actorName: actor.name,
            actorRole: actor.role,
            category: 'system',
            action: 'signed out (demo)',
            entityType: 'workspace',
            entityId: prev.workspace.id,
            entityLabel: prev.workspace.name,
            beforeSummary: `${actor.name} (${actor.role})`,
            afterSummary: 'Signed out to landing page',
            createdAt: new Date().toISOString(),
          },
        ],
      };
    }, false);
    navigate({ name: 'landing' });
  }, [authProvider, navigate, updateDb]);

  const resetDemoData = useCallback(async () => {
    jobRunnerRef.current?.dispose();
    setFailureToasts([]);
    setSaveState('saving');
    try {
      const fresh = await repo.reset(() =>
        createCleanProductionDatabase(sessionUserRef.current)
      );
      clearUndoStack();
      dbRef.current = fresh;
      setDb(fresh);
      setStorageBackend(repo.getStorageBackend());
      setSaveState(demoControlsRef.current.simulateOffline ? 'offline' : 'saved');
    } catch {
      setSaveState('error');
    }
  }, [repo, clearUndoStack]);

  const setDemoControlsOpen = useCallback((open: boolean) => {
    setDemoControls((prev) => {
      const next = { ...prev, drawerOpen: open };
      demoControlsRef.current = next;
      return next;
    });
  }, []);

  const toggleForceNextJobFailure = useCallback(() => {
    setDemoControls((prev) => {
      const next = { ...prev, forceNextJobFailure: !prev.forceNextJobFailure };
      demoControlsRef.current = next;
      return next;
    });
  }, []);

  const toggleInjectInvalidAIOutput = useCallback(() => {
    setDemoControls((prev) => {
      const next = { ...prev, injectInvalidAIOutput: !prev.injectInvalidAIOutput };
      demoControlsRef.current = next;
      return next;
    });
  }, []);

  const setInvalidAIRule = useCallback((invalidAIRule: ValidationRuleCode) => {
    setDemoControls((prev) => {
      const next = { ...prev, invalidAIRule };
      demoControlsRef.current = next;
      return next;
    });
  }, []);

  const setJobSpeed = useCallback((jobSpeed: JobSpeed) => {
    setDemoControls((prev) => {
      const next = { ...prev, jobSpeed };
      demoControlsRef.current = next;
      return next;
    });
  }, []);

  const toggleSimulateOffline = useCallback(() => {
    setDemoControls((prev) => {
      const nextOffline = !prev.simulateOffline;
      const next = { ...prev, simulateOffline: nextOffline };
      demoControlsRef.current = next;
      setSaveState(nextOffline ? 'offline' : 'saved');
      return next;
    });
  }, []);

  const toggleLocalOnlyAI = useCallback(() => {
    setDemoControls((prev) => {
      const next = { ...prev, localOnlyAI: !prev.localOnlyAI };
      demoControlsRef.current = next;
      return next;
    });
  }, []);

  const openWalkthrough = useCallback((startStep = 0) => {
    setWalkthroughStep(Math.max(0, startStep));
    setWalkthroughOpen(true);
  }, []);

  const closeWalkthrough = useCallback(() => {
    setWalkthroughOpen(false);
    try {
      window.localStorage.setItem('dg_walkthrough_done_v1', '1');
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, []);

  const loadSampleScene = useCallback((): string => {
    const currentDb = dbRef.current;
    if (!currentDb) {
      return SAMPLE_SCENE_PROJECT_ID;
    }
    if (currentDb.projects.some((p) => p.id === SAMPLE_SCENE_PROJECT_ID)) {
      return SAMPLE_SCENE_PROJECT_ID;
    }
    const { project, notification } = createSampleSceneProject(
      currentDb.workspace.id,
      sessionUserRef.current
    );
    updateDb(
      (prev) => {
        if (prev.projects.some((p) => p.id === SAMPLE_SCENE_PROJECT_ID)) {
          return prev;
        }
        const audit = prev.auditLog ?? [];
        return {
          ...prev,
          projects: [project, ...prev.projects],
          notifications: [notification, ...prev.notifications].slice(0, 100),
          auditLog: [
            ...audit,
            {
              id: `aud-sample-${Date.now().toString(36)}`,
              sequence: audit.length + 1,
              projectId: project.id,
              actorId: sessionUserRef.current.id,
              actorName: sessionUserRef.current.name,
              actorRole: sessionUserRef.current.role,
              category: 'system',
              action: 'loaded sample scene',
              entityType: 'project',
              entityId: project.id,
              entityLabel: project.title,
              beforeSummary: `${prev.projects.length} projects`,
              afterSummary: `Added ${project.title} (${project.shots.length} shots)`,
              createdAt: new Date().toISOString(),
            },
          ],
          lastSavedAt: new Date().toISOString(),
        };
      },
      false
    );
    return SAMPLE_SCENE_PROJECT_ID;
  }, [updateDb]);

  const activeProject = useMemo(() => {
    if (!db) return null;
    if (route.name === 'project') {
      return db.projects.find((p) => p.id === route.projectId) ?? db.projects[0] ?? null;
    }
    return db.projects[0] ?? null;
  }, [db, route]);

  const availableRoles = useMemo(() => authProvider.getAvailableRoles(), [authProvider]);

  const value: StudioContextValue = {
    db,
    loading,
    loadError,
    saveState: demoControls.simulateOffline ? 'offline' : saveState,
    storageBackend,
    currentUser: session.user,
    isAuthenticated: session.isAuthenticated,
    authDialogOpen,
    availableRoles,
    route,
    activeProject,
    boardLayout,
    demoControls,
    projectManagerOpen,
    commandPaletteOpen,
    shortcutsOpen,
    jobsDrawerOpen,
    walkthroughOpen,
    walkthroughStep,
    failureToasts,
    canUndo,
    canRedo,
    navigate,
    switchRole,
    setAuthDialogOpen,
    signIn,
    signOut,
    updateDb,
    updateBoardLayout,
    resetBoardLayout,
    applyLayoutPreset,
    undo,
    redo,
    resetDemoData,
    setDemoControlsOpen,
    setProjectManagerOpen,
    setCommandPaletteOpen,
    setShortcutsOpen,
    setJobsDrawerOpen,
    openWalkthrough,
    closeWalkthrough,
    setWalkthroughStep,
    loadSampleScene,
    toggleForceNextJobFailure,
    toggleInjectInvalidAIOutput,
    setInvalidAIRule,
    setJobSpeed,
    toggleSimulateOffline,
    toggleLocalOnlyAI,
    consumeNextJobFailure,
    enqueueJob,
    retryJob,
    cancelJob,
    clearCompletedJobs,
    dismissFailureToast,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};
