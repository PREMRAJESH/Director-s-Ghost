import type { Scene, Shot } from '../types/studio';

export function renumberShotsSequentially(shots: Shot[], scenes: Scene[]): Shot[] {
  const sceneNumById = new Map(scenes.map((sc) => [sc.id, sc.sceneNumber]));
  const counters = new Map<string, number>();

  return [...shots]
    .sort((a, b) => a.order - b.order)
    .map((shot, idx) => {
      const nextCount = (counters.get(shot.sceneId) ?? 0) + 1;
      counters.set(shot.sceneId, nextCount);
      const sceneNum = sceneNumById.get(shot.sceneId) ?? '1';
      return {
        ...shot,
        order: idx + 1,
        shotCode: `${sceneNum}/${nextCount}`,
      };
    });
}
