import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createA15DemoDatabase, DEFAULT_BOARD_LAYOUT } from '../data/a15BoardSeed';
import { getManifestStats } from '../lib/assetManifest';
import { StudioContext, type StudioContextValue } from '../state/useStudio';
import { BoardControllerProvider } from '../state/BoardControllerContext';
import { StageContent } from '../App';
import { StatusBar } from '../components/shell/StatusBar';
import { BottomPageBar } from '../components/shell/BottomPageBar';
import { ALL_ROLES } from '../lib/permissions';
import type { AppRoute } from '../router/hashRouter';

function renderRouteHtml(route: AppRoute, projectId = 'proj-the-lighthouse'): string {
  const db = createA15DemoDatabase();
  const activeProject = db.projects.find((p) => p.id === projectId) ?? db.projects[0]!;

  const ctxValue: StudioContextValue = {
    db,
    loading: false,
    loadError: null,
    saveState: 'saved',
    storageBackend: 'memory',
    currentUser: db.workspace.members[0]!,
    isAuthenticated: true,
    authDialogOpen: false,
    availableRoles: ALL_ROLES,
    route,
    activeProject,
    boardLayout: { ...DEFAULT_BOARD_LAYOUT },
    demoControls: {
      drawerOpen: false,
      forceNextJobFailure: false,
      injectInvalidAIOutput: false,
      invalidAIRule: 'CHAR_NOT_IN_CONFIRMED_CAST',
      jobSpeed: 'normal',
      simulateOffline: false,
      localOnlyAI: true,
    },
    projectManagerOpen: false,
    commandPaletteOpen: false,
    shortcutsOpen: false,
    jobsDrawerOpen: false,
    walkthroughOpen: false,
    walkthroughStep: 0,
    failureToasts: [],
    canUndo: false,
    canRedo: false,
    navigate: () => undefined,
    switchRole: () => undefined,
    setAuthDialogOpen: () => undefined,
    signIn: () => undefined,
    signOut: () => undefined,
    updateDb: () => undefined,
    updateBoardLayout: () => undefined,
    resetBoardLayout: () => undefined,
    applyLayoutPreset: () => undefined,
    undo: () => undefined,
    redo: () => undefined,
    resetDemoData: async () => undefined,
    setDemoControlsOpen: () => undefined,
    setProjectManagerOpen: () => undefined,
    setCommandPaletteOpen: () => undefined,
    setShortcutsOpen: () => undefined,
    setJobsDrawerOpen: () => undefined,
    openWalkthrough: () => undefined,
    closeWalkthrough: () => undefined,
    setWalkthroughStep: () => undefined,
    loadSampleScene: () => 'proj-glass-meridian',
    toggleForceNextJobFailure: () => undefined,
    toggleInjectInvalidAIOutput: () => undefined,
    setInvalidAIRule: () => undefined,
    setJobSpeed: () => undefined,
    toggleSimulateOffline: () => undefined,
    toggleLocalOnlyAI: () => undefined,
    consumeNextJobFailure: () => false,
    enqueueJob: () => null,
    retryJob: () => null,
    cancelJob: () => false,
    clearCompletedJobs: () => undefined,
    dismissFailureToast: () => undefined,
  };

  return renderToString(
    <StudioContext.Provider value={ctxValue}>
      <BoardControllerProvider>
        <div className="flex flex-col">
          <StageContent />
          <BottomPageBar />
          <StatusBar />
        </div>
      </BoardControllerProvider>
    </StudioContext.Provider>
  );
}

describe('Slice A2b Route Rendering Smoke Tests', () => {

  it('renders Landing splash opening Project Manager without marketing copy', () => {
    const html = renderRouteHtml({ name: 'landing' });
    expect(html).toContain('Open Project Manager');
    expect(html).toContain('Workspace Dashboard');
    expect(html).toContain('The Lighthouse');
    expect(html).toContain('LOCAL WORKSPACE · INDEXEDDB');
  });

  it('renders Workspace Dashboard and Project Overview with diff viewer', () => {
    const wsHtml = renderRouteHtml({ name: 'workspace' });
    expect(wsHtml).toContain('Workspace Dashboard');
    expect(wsHtml).toContain('The Lighthouse');
    expect(wsHtml).toContain('New Project');

    const ovHtml = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'overview',
    });
    expect(ovHtml).toContain('Overview · The Lighthouse');
    expect(ovHtml).toContain('Script Text Diff');
    expect(ovHtml).toContain('Version Snapshots');
  });

  it('renders Demo Assets Registry page', () => {
    const { total: totalManifestAssets } = getManifestStats();
    const html = renderRouteHtml({ name: 'demo-assets' });
    expect(html).toContain('Demo Assets Registry');
    expect(html).toContain(`TOTAL ${totalManifestAssets}`);
  });

  it('renders Script page with formatted screenplay elements and Vera opening lines', () => {
    const html = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'script',
    });
    expect(html).toContain('Script · The Lighthouse');
    expect(html).toContain('She surveys the room');
    expect(html).toContain('Breakdown &amp; Elements');
  });

  it("renders Director's Desk with beats, script-fact vs AI-suggestion badges, and coverage proposals", () => {
    const html = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'desk',
    });
    expect(html).toContain('Scene Analysis');
    expect(html).toContain('SCRIPT FACT');
    expect(html).toContain('AI SUGGESTION');
    expect(html).toContain('Coverage Proposals');
  });

  it('renders all Develop Bible sections cleanly', () => {
    const chars = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'develop',
      developSection: 'characters',
    });
    expect(chars).toContain('Costume &amp; Anatomy Turnaround');
    expect(chars).toContain('Affected Shots');
    expect(chars).toContain('Reference images improve consistency, but do not guarantee identity; director review is required.');
    expect(chars).toContain('Concept Approved');

    const locs = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'develop',
      developSection: 'locations',
    });
    expect(locs).toContain('Abandoned Lighthouse');

    const props = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'develop',
      developSection: 'props',
    });
    expect(props).toContain('Damp Matchbook');

    const styleGuide = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'develop',
      developSection: 'style-guide',
    });
    expect(styleGuide).toContain('Show LUT Palette Swatches');

    const sceneState = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'develop',
      developSection: 'scene-state',
    });
    expect(sceneState).toContain('Dusk (17:45)');
  });

  it('renders Board, Animatic, Handoff, Review, and Settings pages', () => {
    const board = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'board',
    });
    expect(board).toContain('Media Pool');
    expect(board).toContain('Board Timeline');

    const animatic = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'animatic',
    });
    expect(animatic).toContain('Cut 01 — Board Assembly');
    expect(animatic).toContain('Audio Mixer');

    const handoff = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'handoff',
    });
    expect(handoff).toContain('Storyboard Contact Sheet (PDF)');
    expect(handoff).toContain('Export History');

    const review = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'review',
    });
    expect(review).toContain('Review &amp; Approvals');
    expect(review).toContain('Share Links');

    const settings = renderRouteHtml({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'settings',
    });
    expect(settings).toContain('Studio Collaborators');
    expect(settings).toContain('Alex Rivera');
  });

  it('renders Night Dispatch (script-only project) across every page without crashing', () => {
    const stages = ['script', 'desk', 'develop', 'board', 'animatic', 'handoff', 'review', 'settings'] as const;
    for (const stage of stages) {
      const html = renderRouteHtml({
        name: 'project',
        projectId: 'proj-night-dispatch',
        stage,
      });
      expect(html.length).toBeGreaterThan(100);
    }
  });
});
