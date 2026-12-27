import type { BoardViewMode, StudioStage } from '../types/studio';

export interface WalkthroughStep {
  id: string;
  stageLabel: string;
  title: string;
  description: string;
  tryHint: string;
  routeKind: 'workspace' | 'project';
  stage?: StudioStage;
  boardMode?: BoardViewMode;
  actionLabel?: string;
}

export const WALKTHROUGH_STEPS: ReadonlyArray<WalkthroughStep> = [
  {
    id: 'workspace',
    stageLabel: 'Workspace',
    title: 'Start your production slate',
    description:
      'Every project lives privately in local IndexedDB storage with zero cloud setup. Create a blank slate or load the Glass Meridian sample scene to test every tool with real photography.',
    tryHint: 'Use the Search, Cards/Table toggle, or click New Project in the top bar.',
    routeKind: 'workspace',
    actionLabel: 'Load Sample Scene',
  },
  {
    id: 'overview',
    stageLabel: 'Overview',
    title: 'Track completion & script revisions',
    description:
      'Overview summarizes scene counts, shot runtimes, pending approvals, version snapshots, and side-by-side script diffs so producers and directors stay aligned.',
    tryHint: 'Inspect the progress metrics and open Script Text Diff below.',
    routeKind: 'project',
    stage: 'overview',
  },
  {
    id: 'script',
    stageLabel: 'Script Room',
    title: 'Import & parse screenplays offline',
    description:
      'Drop Fountain, FDX, TXT, PDF, or DOCX files straight into the Script Room. Deterministic magic-byte-verified parsing splits sluglines, dialogue, cast, and props automatically.',
    tryHint: 'Click any scene on the left to inspect its script elements and detected cast.',
    routeKind: 'project',
    stage: 'script',
  },
  {
    id: 'desk',
    stageLabel: "Director's Desk",
    title: 'Separate script facts from proposals',
    description:
      'Break scenes down into dramatic beats, objectives, and emotional transitions. Continuity flags highlight coat/prop drift before you shoot a single frame.',
    tryHint: 'Review the flagged continuity warning on Shot 1/2 and Shot 1/5.',
    routeKind: 'project',
    stage: 'desk',
  },
  {
    id: 'develop',
    stageLabel: 'Develop Bibles',
    title: 'Lock characters, locations & color',
    description:
      'Keep hero portraits, locations, props, lighting motifs, and color palettes anchored in one place so every shot stays visually consistent across scenes.',
    tryHint: 'Browse Dr. Elena Vance, Brass Celestial Key, and the Style Guide palette.',
    routeKind: 'project',
    stage: 'develop',
  },
  {
    id: 'board-viewer',
    stageLabel: 'Board · Viewer',
    title: 'Direct shots, lenses & A/B versions',
    description:
      'Edit shot types, focal lengths, apertures, camera movements, and blocking notes in the right inspector. Try switching Shot 1/2 between Version 1 and Version 2.',
    tryHint: 'Press Space to play, ←/→ to step shots, or ⌘Z / Ctrl+Z to undo edits.',
    routeKind: 'project',
    stage: 'board',
    boardMode: 'viewer',
    actionLabel: 'Try A/B Compare',
  },
  {
    id: 'board-grid',
    stageLabel: 'Board · Grid & 3D',
    title: 'Reorder boards & block in 3D Pre-Viz',
    description:
      'Switch between Shot Grid for bulk organization, Viewer for precision framing, Compare for version diffs, and the Three.js Pre-Viz stage for spatial camera blocking.',
    tryHint: 'Click Grid or Pre-Viz in the center toolbar to explore camera angles.',
    routeKind: 'project',
    stage: 'board',
    boardMode: 'grid',
    actionLabel: 'Open 3D Pre-Viz',
  },
  {
    id: 'animatic',
    stageLabel: 'Animatic Studio',
    title: 'Cut timed sequences with audio beds',
    description:
      'Review pacing across video, dialogue, ambience, and score tracks using J/K/L shuttle controls, timeline markers, and multi-cut assemblies.',
    tryHint: 'Press Play to preview Cut 01 — Rough Assembly with timeline markers.',
    routeKind: 'project',
    stage: 'animatic',
  },
  {
    id: 'review',
    stageLabel: 'Review & Approvals',
    title: 'Pin frame notes & guard locked shots',
    description:
      'Drop spatial pins directly on frames, resolve notes, approve or lock shots, and preview local share links with passcode protection.',
    tryHint: 'Check the pinned highlight comment on Shot 1/3 and toggle statuses.',
    routeKind: 'project',
    stage: 'review',
  },
  {
    id: 'handoff',
    stageLabel: 'Handoff & Exports',
    title: 'Generate production packets offline',
    description:
      'Export print-ready Storyboard PDFs, Shot List PDFs, formula-safe CSV/XLSX spreadsheets, Crew One-Sheets, and signed JSON workspace backups directly from your browser.',
    tryHint: 'Click any export engine to preview or download your packet locally.',
    routeKind: 'project',
    stage: 'handoff',
  },
];
