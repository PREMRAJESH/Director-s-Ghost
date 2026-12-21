import { describe, it, expect } from 'vitest';
import { createA15DemoDatabase, DEFAULT_BOARD_LAYOUT } from '../data/a15BoardSeed';
import { buildShotTimingMap, findShotAtTime, secondsToTimecode } from '../lib/timecode';
import { renumberShotsSequentially } from '../lib/shotOrder';

describe('A1.5 Board Seed & Timecode', () => {
  it('provides The Lighthouse with 3 scenes, 16 shots, and persisted layout defaults', () => {
    const db = createA15DemoDatabase();
    expect(db.projects.length).toBe(3);
    expect(db.layoutPreferences?.board).toEqual(DEFAULT_BOARD_LAYOUT);

    const lighthouse = db.projects.find((p) => p.id === 'proj-the-lighthouse');
    expect(lighthouse).toBeDefined();
    expect(lighthouse?.scenes.length).toBe(3);
    expect(lighthouse?.shots.length).toBe(16);
    expect(lighthouse?.shots.every((s) => /^\d+\/\d+$/.test(s.shotCode))).toBe(true);

    const serialized = JSON.stringify(db);
    expect(serialized).not.toMatch(/https?:\/\//);
  });

  it('formats 24fps HH:MM:SS:FF timecodes, maps timeline playhead, and renumbers shots sequentially', () => {
    expect(secondsToTimecode(0, 24)).toBe('00:00:00:00');
    expect(secondsToTimecode(65.5, 24)).toBe('00:01:05:12');

    const db = createA15DemoDatabase();
    const lighthouse = db.projects[0]!;
    const shots = lighthouse.shots;
    const map = buildShotTimingMap(shots);
    expect(map.entries.length).toBe(16);
    expect(map.totalSec).toBeGreaterThan(50);

    const hit = findShotAtTime(map.entries, 5);
    expect(hit?.shotId).toBe('shot-lh-1-2');

    const dup = { ...shots[0]!, id: 'dup-1', order: 1.5 };
    const renumbered = renumberShotsSequentially([...shots, dup], lighthouse.scenes);
    const sc1Codes = renumbered.filter((s) => s.sceneId === lighthouse.scenes[0]!.id).map((s) => s.shotCode);
    expect(sc1Codes.slice(0, 3)).toEqual(['1/1', '1/2', '1/3']);
  });
});
