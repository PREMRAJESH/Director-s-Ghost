import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createA15DemoDatabase, DEFAULT_BOARD_LAYOUT } from '../data/a15BoardSeed';
import {
  addAudioClipToTrack,
  addMarkerToCut,
  createCutFromBoard,
  deleteClipFromCut,
  deleteMarkerFromCut,
  duplicateAnimaticCut,
  generateCmx3600Edl,
  getCutDuration,
  insertShotClipIntoCut,
  reorderVideoClip,
  rippleUpdateVideoClipDuration,
  syncCutVideoFromBoard,
  updateAudioClipTiming,
} from '../lib/animatic/cutOperations';
import {
  AnimaticAudioEngine,
  computeEffectiveTrackLevels,
} from '../lib/animatic/audioEngine';
import { StudioContext, type StudioContextValue } from '../state/useStudio';
import { ALL_ROLES } from '../lib/permissions';
import { AnimaticPage } from '../pages/AnimaticPage';

function renderAnimaticForProject(projectId: string): string {
  const db = createA15DemoDatabase();
  const activeProject = db.projects.find((p) => p.id === projectId)!;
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
    route: { name: 'project', projectId, stage: 'animatic' },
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
      <AnimaticPage />
    </StudioContext.Provider>
  );
}

describe('Slice F: Animatic Studio NLE Engine, WebAudio Synth & EDL Export', () => {
  it('creates a new cut from Board, duplicates it, and syncs V1 without wiping custom audio beds', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const created = createCutFromBoard(lh, 'Cut 04 — Test Pass');
    const v1 = created.tracks.find((t) => t.kind === 'video')!;
    expect(v1.clips).toHaveLength(lh.shots.length);
    expect(created.markers.length).toBeGreaterThanOrEqual(3);

    const dup = duplicateAnimaticCut(created, 'Cut 04 Alt');
    expect(dup.id).not.toBe(created.id);
    expect(dup.name).toBe('Cut 04 Alt');
    expect(dup.tracks.find((t) => t.kind === 'video')!.clips).toHaveLength(lh.shots.length);

    // Add custom SFX cue, then sync from Board
    const sfxTrack = dup.tracks.find((t) => t.kind === 'sfx')!;
    const withSfx = addAudioClipToTrack(dup, sfxTrack.id, 'Bell Buoy', 4.0, 2.5);
    const synced = syncCutVideoFromBoard(withSfx, lh);
    expect(synced.tracks.find((t) => t.kind === 'sfx')!.clips).toHaveLength(1);
    expect(synced.tracks.find((t) => t.kind === 'sfx')!.clips[0]!.label).toBe('Bell Buoy');
  });

  it('ripples V1 clip duration edits, reorders, inserts shots, and deletes cleanly', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    let cut = structuredClone(lh.animaticCuts[0]!);
    const initialDur = getCutDuration(cut);
    const v1Before = cut.tracks.find((t) => t.kind === 'video')!;
    const firstClip = v1Before.clips[0]!;
    const secondClip = v1Before.clips[1]!;

    // Ripple expand clip 1 by +2.0s
    cut = rippleUpdateVideoClipDuration(cut, firstClip.id, firstClip.durationSec + 2);
    const v1AfterTrim = cut.tracks.find((t) => t.kind === 'video')!;
    expect(v1AfterTrim.clips[1]!.startSec).toBeCloseTo(secondClip.startSec + 2, 2);
    expect(getCutDuration(cut)).toBeCloseTo(initialDur + 2, 2);

    // Reorder first clip later
    cut = reorderVideoClip(cut, firstClip.id, 1);
    const v1AfterReorder = cut.tracks.find((t) => t.kind === 'video')!;
    expect(v1AfterReorder.clips[0]!.id).toBe(secondClip.id);
    expect(v1AfterReorder.clips[1]!.id).toBe(firstClip.id);
    expect(v1AfterReorder.clips[0]!.startSec).toBe(0);

    // Insert a shot & then remove it
    const extraShot = lh.shots[0]!;
    const countBeforeInsert = v1AfterReorder.clips.length;
    cut = insertShotClipIntoCut(cut, extraShot, secondClip.id);
    const v1AfterInsert = cut.tracks.find((t) => t.kind === 'video')!;
    expect(v1AfterInsert.clips).toHaveLength(countBeforeInsert + 1);

    const inserted = v1AfterInsert.clips[1]!;
    cut = deleteClipFromCut(cut, v1AfterInsert.id, inserted.id);
    expect(cut.tracks.find((t) => t.kind === 'video')!.clips).toHaveLength(countBeforeInsert);
  });

  it('supports audio cue timing updates, markers, and solo-aware dBFS track routing', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    let cut = structuredClone(lh.animaticCuts[0]!);
    const sfxTrack = cut.tracks.find((t) => t.kind === 'sfx')!;

    cut = addAudioClipToTrack(cut, sfxTrack.id, 'Door Slam', 6.0, 1.5);
    const addedCue = cut.tracks
      .find((t) => t.id === sfxTrack.id)!
      .clips.find((c) => c.label === 'Door Slam')!;
    cut = updateAudioClipTiming(cut, sfxTrack.id, addedCue.id, 8.5, 2.0);
    const updatedCue = cut.tracks
      .find((t) => t.id === sfxTrack.id)!
      .clips.find((c) => c.id === addedCue.id)!;
    expect(updatedCue.startSec).toBe(8.5);
    expect(updatedCue.durationSec).toBe(2.0);

    // Marker add + remove
    const prevMarkers = cut.markers.length;
    cut = addMarkerToCut(cut, 12.25, 'Match Strike Beat');
    expect(cut.markers).toHaveLength(prevMarkers + 1);
    const addedMk = cut.markers.find((m) => m.label === 'Match Strike Beat')!;
    cut = deleteMarkerFromCut(cut, addedMk.id);
    expect(cut.markers).toHaveLength(prevMarkers);

    // Solo routing: soloing dialogue suppresses SFX/Ambience/Music gain to 0
    cut = {
      ...cut,
      tracks: cut.tracks.map((tr) =>
        tr.kind === 'dialogue' ? { ...tr, solo: true } : { ...tr, solo: false }
      ),
    };
    const levels = computeEffectiveTrackLevels(cut.tracks, 2.0, true);
    const dlgTrack = cut.tracks.find((t) => t.kind === 'dialogue')!;
    expect(levels.get(dlgTrack.id)!.activeGain).toBeGreaterThan(0);
    expect(levels.get(sfxTrack.id)!.activeGain).toBe(0);

    // WebAudio engine degrades safely in headless jsdom
    const engine = new AnimaticAudioEngine();
    engine.updatePlaybackFrame(cut, 2.0, true);
    engine.dispose();
  });

  it('generates a deterministic CMX 3600 EDL with 24fps SMPTE timecodes and markers', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const cut = lh.animaticCuts[0]!;
    const edl = generateCmx3600Edl(lh, cut);

    expect(edl).toContain('TITLE: THE LIGHTHOUSE - CUT 01 — BOARD ASSEMBLY');
    expect(edl).toContain('FCM: NON-DROP FRAME');
    expect(edl).toContain('001  SHOT_1_1');
    expect(edl).toContain('00:00:00:00');
    expect(edl).toContain('* FROM CLIP NAME: 1/1 WIDE');
    expect(edl).toContain('* SEQUENCE MARKERS');
    expect(edl).toContain('Sc 1 Dusk');
  });

  it('renders AnimaticPage for Lighthouse and Night Dispatch cleanly', () => {
    const lhHtml = renderAnimaticForProject('proj-the-lighthouse');
    expect(lhHtml).toContain('Cut 01 — Board Assembly');
    expect(lhHtml).toContain('Cut 02 — Tightened Tension Pass');
    expect(lhHtml).toContain('Render / EDL');
    expect(lhHtml).toContain('Clip / Cues');
    expect(lhHtml).toContain('Program Monitor');

    const ndHtml = renderAnimaticForProject('proj-night-dispatch');
    expect(ndHtml).toContain('No animatic cuts yet');
  });
});
