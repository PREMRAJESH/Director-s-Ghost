import heroLighthouseImg from '../assets/images/hero_lighthouse_dusk_1797858881936.jpg';
import prodHarborFogImg from '../assets/images/prod_harbor_fog_1797858883682.jpg';
import prodNightDispatchImg from '../assets/images/prod_night_dispatch_1797858884967.jpg';
import stageStudioDeskImg from '../assets/images/stage_studio_desk_1797858884501.jpg';

export interface ProjectStill {
  src: string;
  alt: string;
}

export const DEMO_PROJECT_STILLS: Record<string, ProjectStill> = {
  'proj-the-lighthouse': {
    src: heroLighthouseImg,
    alt: 'The Lighthouse — weathered stone lighthouse overlooking Atlantic surf at dusk',
  },
  'proj-harbor-fog': {
    src: prodHarborFogImg,
    alt: 'Harbor Fog — northern steel trawler and pier shrouded in pre-dawn coastal mist',
  },
  'proj-night-dispatch': {
    src: prodNightDispatchImg,
    alt: 'Night Dispatch — wet city street outside an amber-lit rail dispatch window',
  },
};

export function getProjectStill(projectId: string, title: string): ProjectStill {
  return (
    DEMO_PROJECT_STILLS[projectId] ?? {
      src: stageStudioDeskImg,
      alt: `${title} pre-production preview`,
    }
  );
}
