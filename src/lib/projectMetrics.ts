import type { Project } from '../types/studio';

export interface StageCompletionItem {
  stage: 'script' | 'develop' | 'board' | 'animatic' | 'handoff';
  label: string;
  percent: number;
  detail: string;
}

export interface ProjectMetrics {
  completionPercent: number;
  pendingApprovals: number;
  estRuntimeSec: number;
  approvedShots: number;
  lockedShots: number;
  failedShots: number;
  stages: StageCompletionItem[];
}

export function computeProjectMetrics(project: Project): ProjectMetrics {
  const totalShots = project.shots.length;
  const approvedShots = project.shots.filter((s) => s.status === 'approved').length;
  const lockedShots = project.shots.filter((s) => s.status === 'locked').length;
  const failedShots = project.shots.filter(
    (s) => s.frame.generationState === 'failed'
  ).length;

  const estRuntimeSec = project.shots.reduce((sum, s) => sum + s.duration, 0);

  // Pending approvals across shots, scenes, and develop bibles
  const pendingShotApprovals = project.shots.filter(
    (s) => s.status === 'in_review' || s.needsDirectorReview
  ).length;
  const pendingSceneApprovals = project.scenes.filter(
    (sc) => sc.status === 'in_review'
  ).length;
  const pendingDevelopApprovals =
    project.characters.filter((c) => c.approvalStatus === 'in_review').length +
    project.locations.filter((l) => l.approvalStatus === 'in_review').length +
    project.props.filter((p) => p.approvalStatus === 'in_review').length +
    (project.styleGuide.approvalStatus === 'in_review' ? 1 : 0);

  const pendingApprovals =
    pendingShotApprovals + pendingSceneApprovals + pendingDevelopApprovals;

  // Stage completion breakdown
  const scriptPercent = project.script.confirmed
    ? 100
    : project.scenes.length > 0
      ? 60
      : project.script.rawText.trim().length > 0
        ? 30
        : 0;

  const developEntities = [
    ...project.characters.map((c) => c.approvalStatus),
    ...project.locations.map((l) => l.approvalStatus),
    ...project.props.map((p) => p.approvalStatus),
    project.styleGuide.approvalStatus,
  ];
  const developApproved = developEntities.filter(
    (st) => st === 'approved' || st === 'locked'
  ).length;
  const developPercent =
    developEntities.length > 0 && (project.characters.length > 0 || project.locations.length > 0 || project.props.length > 0)
      ? Math.round((developApproved / developEntities.length) * 100)
      : 0;

  const boardDone = approvedShots + lockedShots;
  const boardPercent =
    totalShots > 0 ? Math.round((boardDone / totalShots) * 100) : 0;

  const animaticPercent =
    project.animaticCuts.length > 0
      ? Math.min(100, 50 + project.animaticCuts.length * 15)
      : 0;

  const handoffPercent =
    project.exports.length > 0
      ? 100
      : project.lifecycleState === 'approved_handoff'
        ? 100
        : Math.round(boardPercent * 0.5);

  const stages: StageCompletionItem[] = [
    {
      stage: 'script',
      label: 'Script',
      percent: scriptPercent,
      detail: project.script.confirmed
        ? `${project.scenes.length} scenes confirmed`
        : `${project.scenes.length} scenes · awaiting confirm`,
    },
    {
      stage: 'develop',
      label: 'Develop',
      percent: developPercent,
      detail: `${developApproved}/${developEntities.length} bibles approved`,
    },
    {
      stage: 'board',
      label: 'Board',
      percent: boardPercent,
      detail: `${boardDone}/${totalShots} shots approved/locked`,
    },
    {
      stage: 'animatic',
      label: 'Animatic',
      percent: animaticPercent,
      detail:
        project.animaticCuts.length > 0
          ? `${project.animaticCuts.length} cuts assembled`
          : 'No cuts assembled',
    },
    {
      stage: 'handoff',
      label: 'Handoff',
      percent: handoffPercent,
      detail:
        project.exports.length > 0
          ? `${project.exports.length} packages exported`
          : 'Ready for export',
    },
  ];

  const completionPercent = Math.round(
    stages.reduce((sum, st) => sum + st.percent, 0) / stages.length
  );

  return {
    completionPercent,
    pendingApprovals,
    estRuntimeSec,
    approvedShots,
    lockedShots,
    failedShots,
    stages,
  };
}

export function formatRuntimeMMSS(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
