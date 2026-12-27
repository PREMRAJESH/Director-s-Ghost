import courtyardImg from '../assets/images/demo_obs_courtyard_1798392339979.jpg';
import heroCinemaStageImg from '../assets/images/hero_cinema_stage_1798391138093.jpg';
import landingGradingSuiteImg from '../assets/images/landing_grading_suite_1798391138562.jpg';
import stageStudioDeskImg from '../assets/images/stage_studio_desk_1797858884501.jpg';

export interface ProjectStill {
  src: string;
  alt: string;
}

const PROJECT_STILLS_MAP: Record<string, ProjectStill> = {
  'proj-glass-meridian': {
    src: courtyardImg,
    alt: 'Glass Meridian — brutalist astronomical observatory courtyard in midnight rain lit by tungsten floodlights',
  },
};

const DEFAULT_STILLS: ReadonlyArray<ProjectStill> = [
  {
    src: landingGradingSuiteImg,
    alt: 'Calibrated cinema pre-production desk with framing monitors and storyboard sheets',
  },
  {
    src: heroCinemaStageImg,
    alt: 'Dark cinema soundstage with matte-black camera on dolly track and warm amber rim light',
  },
  {
    src: stageStudioDeskImg,
    alt: 'Director desk with script breakdown notes and tungsten lighting',
  },
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getProjectStill(projectId: string, title: string): ProjectStill {
  if (PROJECT_STILLS_MAP[projectId]) {
    return PROJECT_STILLS_MAP[projectId]!;
  }
  const chosen = DEFAULT_STILLS[hashString(projectId) % DEFAULT_STILLS.length]!;
  return {
    src: chosen.src,
    alt: `${title} — ${chosen.alt}`,
  };
}
