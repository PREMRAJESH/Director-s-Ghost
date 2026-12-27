import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createCleanProductionDatabase, DEFAULT_BOARD_LAYOUT } from '../data/productionSeed';
import { BrandLogo, BrandMark } from '../components/ui/BrandLogo';
import { ClapperboardLoaderScreen } from '../components/ui/ClapperboardLoader';
import { StudioContext, type StudioContextValue } from '../state/useStudio';
import { BoardControllerProvider } from '../state/BoardControllerContext';
import { LandingPage } from '../pages/LandingPage';
import { WorkspaceDashboardPage } from '../pages/WorkspaceDashboardPage';
import { StageContent } from '../App';
import { parseScriptText } from '../lib/scriptParser';
import { getProjectStill } from '../lib/demoStills';

function makeProductionContext(overrides: Partial<StudioContextValue> = {}): StudioContextValue {
  const db = createCleanProductionDatabase();
  const owner = db.workspace.members[0]!;
  return {
    db,
    activeProject: null,
    currentUser: owner,
    isAuthenticated: false,
    authDialogOpen: false,
    setAuthDialogOpen: () => undefined,
    signIn: () => undefined,
    signOut: () => undefined,
    availableRoles: ['Owner', 'Director', 'Cinematographer', 'Producer', 'Reviewer', 'Viewer'],
    loading: false,
    loadError: null,
    saveState: 'saved',
    storageBackend: 'memory',
    route: { name: 'landing' },
    navigate: () => undefined,
    canUndo: false,
    canRedo: false,
    undo: () => undefined,
    redo: () => undefined,
    boardLayout: db.layoutPreferences?.board ?? DEFAULT_BOARD_LAYOUT,
    updateBoardLayout: () => undefined,
    resetBoardLayout: () => undefined,
    applyLayoutPreset: () => undefined,
    switchRole: () => undefined,
    updateDb: () => undefined,
    resetDemoData: async () => undefined,
    projectManagerOpen: false,
    setProjectManagerOpen: () => undefined,
    commandPaletteOpen: false,
    setCommandPaletteOpen: () => undefined,
    shortcutsOpen: false,
    setShortcutsOpen: () => undefined,
    jobsDrawerOpen: false,
    setJobsDrawerOpen: () => undefined,
    walkthroughOpen: false,
    walkthroughStep: 0,
    openWalkthrough: () => undefined,
    closeWalkthrough: () => undefined,
    setWalkthroughStep: () => undefined,
    loadSampleScene: () => 'proj-glass-meridian',
    enqueueJob: () => null,
    cancelJob: () => false,
    retryJob: () => null,
    clearCompletedJobs: () => undefined,
    consumeNextJobFailure: () => false,
    failureToasts: [],
    dismissFailureToast: () => undefined,
    demoControls: {
      drawerOpen: false,
      forceNextJobFailure: false,
      injectInvalidAIOutput: false,
      invalidAIRule: 'CHAR_NOT_IN_CONFIRMED_CAST',
      jobSpeed: 'fast',
      simulateOffline: false,
      localOnlyAI: true,
    },
    setDemoControlsOpen: () => undefined,
    toggleForceNextJobFailure: () => undefined,
    toggleInjectInvalidAIOutput: () => undefined,
    setInvalidAIRule: () => undefined,
    setJobSpeed: () => undefined,
    toggleSimulateOffline: () => undefined,
    toggleLocalOnlyAI: () => undefined,
    ...overrides,
  };
}

describe('Production Launch Readiness', () => {
  it('initializes a clean production database with zero dummy projects, notifications, or fake crew', () => {
    const db = createCleanProductionDatabase();
    const serialized = JSON.stringify(db);

    expect(db.workspace.demoMode).toBe(false);
    expect(db.projects).toEqual([]);
    expect(db.notifications).toEqual([]);
    expect(db.auditLog).toEqual([]);
    expect(db.usageLedger).toEqual([]);
    expect(db.workspace.members).toHaveLength(1);
    expect(db.workspace.members[0]?.role).toBe('Owner');
    expect(db.workspace.members[0]?.name).toBe('Studio Owner');

    for (const banned of [
      'The Lighthouse',
      'Harbor Fog',
      'Night Dispatch',
      'Alex Rivera',
      'Maya Lin',
      'Jordan Hale',
      'Samira Patel',
      'Elena Brooks',
      'Demo Studio',
      'proj-the-lighthouse',
    ]) {
      expect(serialized).not.toContain(banned);
    }
  });

  it('renders BrandMark, BrandLogo, and ClapperboardLoaderScreen cleanly', () => {
    const markHtml = renderToStaticMarkup(<BrandMark size={28} />);
    expect(markHtml).toContain('<svg');

    const logoHtml = renderToStaticMarkup(<BrandLogo markSize={24} />);
    expect(logoHtml).toContain("Director&#x27;s Ghost");

    const loaderHtml = renderToStaticMarkup(
      <ClapperboardLoaderScreen label="Director's Ghost" sublabel="Starting studio" />
    );
    expect(loaderHtml).toContain('role="status"');
    expect(loaderHtml).toContain('Scene');
    expect(loaderHtml).toContain('Take');
    expect(loaderHtml).toContain('Roll');
  });

  it('renders LandingPage with launch-ready copy, new logo, and zero dummy references', () => {
    const ctx = makeProductionContext({ route: { name: 'landing' } });
    const html = renderToStaticMarkup(
      <StudioContext.Provider value={ctx}>
        <BoardControllerProvider>
          <LandingPage onReplayClap={() => undefined} />
        </BoardControllerProvider>
      </StudioContext.Provider>
    );

    expect(html).toContain("Director&#x27;s Ghost");
    expect(html).toContain('Launch Studio');
    expect(html).toContain('Create First Project');
    expect(html).toContain('Start your first production.');
    expect(html).toContain('Replay Intro Clap');

    for (const banned of [
      'The Lighthouse',
      'Harbor Fog',
      'Night Dispatch',
      'Demo mode active',
      'Pick demo account',
      'Demo Asset Registry',
      'Demo Accounts',
      'Alex Rivera',
    ]) {
      expect(html).not.toContain(banned);
    }
  });

  it('renders WorkspaceDashboardPage empty state cleanly when no projects exist', () => {
    const ctx = makeProductionContext({ route: { name: 'workspace' } });
    const html = renderToStaticMarkup(
      <StudioContext.Provider value={ctx}>
        <BoardControllerProvider>
          <WorkspaceDashboardPage />
        </BoardControllerProvider>
      </StudioContext.Provider>
    );

    expect(html).toContain('Start your first production');
    expect(html).toContain('Create First Production');
    expect(html).toContain('No activity yet');
    expect(html).not.toContain('Demo Assets');
  });

  it('renders MissingProjectView cleanly when visiting a project route with no active project', () => {
    const ctx = makeProductionContext({
      route: { name: 'project', projectId: 'missing-id', stage: 'board' },
      activeProject: null,
    });
    const html = renderToStaticMarkup(
      <StudioContext.Provider value={ctx}>
        <BoardControllerProvider>
          <StageContent />
        </BoardControllerProvider>
      </StudioContext.Provider>
    );

    expect(html).toContain('No production open');
    expect(html).toContain('Create New Project');
    expect(html).toContain('Back to Dashboard');
  });

  it('provides deterministic photography stills for arbitrary user projects', () => {
    const a = getProjectStill('proj-user-alpha', 'Alpha');
    const b = getProjectStill('proj-user-alpha', 'Alpha');
    expect(a.src).toBeTruthy();
    expect(a.src).toBe(b.src);
    expect(a.alt).toContain('Alpha');
  });

  it('parses inline Fountain screenplay content into scenes and cast', () => {
    const sample = `Title: First Slate\n\nINT. STUDIO STAGE - NIGHT\n\nCLARA\nRoll sound.\n`;
    const parsed = parseScriptText(sample, 'fountain', 'First Slate');
    expect(parsed.detectedScenes.length).toBeGreaterThanOrEqual(1);
    expect(parsed.detectedCast).toContain('CLARA');
  });
});
