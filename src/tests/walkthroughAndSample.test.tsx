import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import {
  createSampleSceneProject,
  SAMPLE_SCENE_PROJECT_ID,
} from '../data/sampleScene';
import {
  createCleanProductionDatabase,
  DEFAULT_BOARD_LAYOUT,
} from '../data/productionSeed';
import { computeProjectMetrics } from '../lib/projectMetrics';
import { getProjectStill } from '../lib/demoStills';
import { StudioContext, type StudioContextValue } from '../state/useStudio';
import { WALKTHROUGH_STEPS } from '../data/walkthroughSteps';
import { WalkthroughOverlay } from '../components/shell/WalkthroughOverlay';

function makeContextValue(overrides: Partial<StudioContextValue> = {}): StudioContextValue {
  const db = createCleanProductionDatabase();
  const owner = db.workspace.members[0]!;
  return {
    db,
    loading: false,
    loadError: null,
    saveState: 'saved',
    storageBackend: 'memory',
    currentUser: owner,
    isAuthenticated: true,
    authDialogOpen: false,
    availableRoles: ['Owner', 'Director', 'Cinematographer', 'Producer', 'Reviewer', 'Viewer'],
    route: { name: 'workspace' },
    activeProject: null,
    boardLayout: DEFAULT_BOARD_LAYOUT,
    demoControls: {
      drawerOpen: false,
      forceNextJobFailure: false,
      injectInvalidAIOutput: false,
      invalidAIRule: 'CHAR_NOT_IN_CONFIRMED_CAST',
      jobSpeed: 'fast',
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
    loadSampleScene: () => SAMPLE_SCENE_PROJECT_ID,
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
    ...overrides,
  };
}

describe('First-Time Walkthrough & Glass Meridian Sample Scene', () => {
  it('builds a cohesive, fully bundled opt-in Glass Meridian sample scene with zero legacy dummy names', () => {
    const db = createCleanProductionDatabase();
    const owner = db.workspace.members[0]!;
    const bundle = createSampleSceneProject(db.workspace.id, owner);
    const { project, notification } = bundle;

    expect(project.id).toBe(SAMPLE_SCENE_PROJECT_ID);
    expect(project.scenes).toHaveLength(2);
    expect(project.shots).toHaveLength(6);
    expect(project.assets).toHaveLength(13);
    expect(project.characters).toHaveLength(2);
    expect(project.locations).toHaveLength(2);
    expect(project.props).toHaveLength(1);
    expect(project.animaticCuts).toHaveLength(1);
    expect(project.animaticCuts[0]?.tracks).toHaveLength(4);
    expect(project.comments).toHaveLength(2);
    expect(project.comments.some((c) => Boolean(c.annotation))).toBe(true);
    expect(project.approvals).toHaveLength(2);
    expect(notification.projectId).toBe(SAMPLE_SCENE_PROJECT_ID);

    // Every asset is bundled locally with isPlaceholder: false and non-empty publicPath
    for (const asset of project.assets) {
      expect(asset.isPlaceholder).toBe(false);
      expect(typeof asset.publicPath).toBe('string');
      expect((asset.publicPath ?? '').length).toBeGreaterThan(0);
    }

    // Every shot's active frameVersion resolves to a real asset record
    const assetIds = new Set(project.assets.map((a) => a.id));
    for (const shot of project.shots) {
      const activeVersion =
        shot.frame.versions.find((v) => v.id === shot.frame.activeVersionId) ??
        shot.frame.versions[0];
      expect(activeVersion).toBeDefined();
      expect(assetIds.has(activeVersion!.assetId)).toBe(true);
    }

    // Shot 1/2 carries an alternate version for A/B Compare testing
    const shot12 = project.shots.find((s) => s.shotCode === '1/2');
    expect(shot12?.frame.versions.length).toBeGreaterThanOrEqual(2);

    // Zero legacy dummy names appear anywhere in the sample bundle
    const serialized = JSON.stringify(bundle);
    for (const banned of ['The Lighthouse', 'Harbor Fog', 'Alex Rivera', 'Night Dispatch']) {
      expect(serialized).not.toContain(banned);
    }

    const metrics = computeProjectMetrics(project);
    expect(Number.isFinite(metrics.estRuntimeSec)).toBe(true);
    expect(metrics.estRuntimeSec).toBe(26);
    expect(metrics.completionPercent).toBeGreaterThan(0);
  });

  it('resolves the observatory courtyard image for the Glass Meridian project still', () => {
    const still = getProjectStill(SAMPLE_SCENE_PROJECT_ID, 'Glass Meridian');
    expect(still.src.length).toBeGreaterThan(0);
    expect(still.alt).toContain('Glass Meridian');
  });

  it('renders nothing when closed and step controls/actions when open', () => {
    const closedHtml = renderToString(
      <StudioContext.Provider value={makeContextValue({ walkthroughOpen: false })}>
        <WalkthroughOverlay />
      </StudioContext.Provider>
    );
    expect(closedHtml).toBe('');

    const step0Html = renderToString(
      <StudioContext.Provider
        value={makeContextValue({ walkthroughOpen: true, walkthroughStep: 0 })}
      >
        <WalkthroughOverlay />
      </StudioContext.Provider>
    );
    expect(step0Html).toContain('01 / 10');
    expect(step0Html).toContain('Load Sample Scene');
    expect(step0Html).toContain(WALKTHROUGH_STEPS[0]!.title);

    const step5Html = renderToString(
      <StudioContext.Provider
        value={makeContextValue({ walkthroughOpen: true, walkthroughStep: 5 })}
      >
        <WalkthroughOverlay />
      </StudioContext.Provider>
    );
    expect(step5Html).toContain('06 / 10');
    expect(step5Html).toContain('Try A/B Compare');

    const lastHtml = renderToString(
      <StudioContext.Provider
        value={makeContextValue({
          walkthroughOpen: true,
          walkthroughStep: WALKTHROUGH_STEPS.length - 1,
        })}
      >
        <WalkthroughOverlay />
      </StudioContext.Provider>
    );
    expect(lastHtml).toContain('10 / 10');
    expect(lastHtml).toContain('Finish Tour');
  });
});
