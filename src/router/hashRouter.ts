import type { DevelopSection, StudioStage } from '../types/studio';

export type AppRoute =
  | { name: 'landing' }
  | { name: 'workspace' }
  | { name: 'demo-assets' }
  | { name: 'review-link'; token: string }
  | {
      name: 'project';
      projectId: string;
      stage: StudioStage;
      developSection?: DevelopSection;
      focusShotId?: string;
    };

const VALID_STAGES: ReadonlySet<StudioStage> = new Set([
  'overview',
  'script',
  'desk',
  'develop',
  'board',
  'animatic',
  'handoff',
  'review',
  'settings',
]);

const VALID_DEVELOP_SECTIONS: ReadonlySet<DevelopSection> = new Set([
  'characters',
  'locations',
  'props',
  'style-guide',
  'scene-state',
]);

export function parseHashRoute(hash: string): AppRoute {
  const cleaned = hash.replace(/^#/, '').trim();
  if (!cleaned || cleaned === '/') {
    return { name: 'landing' };
  }

  const [pathPart, queryPart] = cleaned.split('?');
  const params = new URLSearchParams(queryPart ?? '');
  const focusShotId = params.get('shot') ?? undefined;

  const segments = (pathPart ?? '').split('/').filter(Boolean);
  if (segments[0] === 'workspace') {
    return { name: 'workspace' };
  }
  if (segments[0] === 'demo-assets') {
    return { name: 'demo-assets' };
  }
  if (segments[0] === 'review-link' && segments[1]) {
    return { name: 'review-link', token: decodeURIComponent(segments[1]) };
  }

  if (segments[0] === 'projects' && segments[1]) {
    const projectId = decodeURIComponent(segments[1]);
    const rawStage = segments[2] as StudioStage | undefined;
    const stage: StudioStage = rawStage && VALID_STAGES.has(rawStage) ? rawStage : 'overview';

    if (stage === 'develop') {
      const rawSection = segments[3] as DevelopSection | undefined;
      const developSection: DevelopSection =
        rawSection && VALID_DEVELOP_SECTIONS.has(rawSection) ? rawSection : 'characters';
      return { name: 'project', projectId, stage, developSection, focusShotId };
    }

    return { name: 'project', projectId, stage, focusShotId };
  }

  return { name: 'workspace' };
}

export function buildHashRoute(route: AppRoute): string {
  if (route.name === 'landing') return '#/';
  if (route.name === 'workspace') return '#/workspace';
  if (route.name === 'demo-assets') return '#/demo-assets';
  if (route.name === 'review-link') return `#/review-link/${encodeURIComponent(route.token)}`;

  const id = encodeURIComponent(route.projectId);
  const query = route.focusShotId ? `?shot=${encodeURIComponent(route.focusShotId)}` : '';
  if (route.stage === 'develop') {
    const sec = route.developSection ?? 'characters';
    return `#/projects/${id}/develop/${sec}${query}`;
  }
  return `#/projects/${id}/${route.stage}${query}`;
}

export function getStageLabel(stage: StudioStage): string {
  switch (stage) {
    case 'overview':
      return 'Overview';
    case 'script':
      return 'Script';
    case 'desk':
      return "Director's Desk";
    case 'develop':
      return 'Develop';
    case 'board':
      return 'Board';
    case 'animatic':
      return 'Animatic';
    case 'handoff':
      return 'Handoff';
    case 'review':
      return 'Review';
    case 'settings':
      return 'Settings';
  }
}
