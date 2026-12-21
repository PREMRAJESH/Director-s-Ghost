import { describe, it, expect } from 'vitest';
import { createA15DemoDatabase, DEFAULT_BOARD_LAYOUT } from '../data/a15BoardSeed';
import {
  getManifest,
  getManifestSlot,
  hasLicenseOrCreditWarning,
  type DemoAssetSlot,
} from '../lib/assetManifest';

describe('Slice A2a Seed & Manifest Integrity', () => {
  it('provides all 3 projects, valid layout defaults, and zero remote URLs', () => {
    const db = createA15DemoDatabase();

    const serialized = JSON.stringify(db);
    expect(serialized).not.toMatch(/https?:\/\//i);

    expect(db.projects.map((p) => p.id)).toEqual([
      'proj-the-lighthouse',
      'proj-harbor-fog',
      'proj-night-dispatch',
    ]);
    expect(db.layoutPreferences?.board).toEqual(DEFAULT_BOARD_LAYOUT);
    expect(db.layoutPreferences?.board.showSafeGuides).toBe(false);
    expect(db.layoutPreferences?.board.letterboxRatio).toBe('auto');
  });

  it('keeps deterministic stable IDs across repeated calls', () => {
    const first = createA15DemoDatabase();
    const second = createA15DemoDatabase();
    expect(first).toEqual(second);
  });

  it('meets The Lighthouse flagship richness requirements', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    expect(lh).toBeDefined();
    expect(lh.aspectRatio).toBe('2.39:1');
    expect(lh.scenes.length).toBe(3);
    expect(lh.shots.length).toBe(16);

    const statuses = new Set(lh.shots.map((s) => s.status));
    expect(statuses.has('draft')).toBe(true);
    expect(statuses.has('in_review')).toBe(true);
    expect(statuses.has('approved')).toBe(true);
    expect(statuses.has('locked')).toBe(true);

    const failedFrames = lh.shots.filter((s) => s.frame.generationState === 'failed');
    expect(failedFrames.length).toBeGreaterThanOrEqual(1);

    expect(lh.characters.map((c) => c.name)).toEqual(['Vera', 'Marcus']);
    expect(lh.locations.some((l) => l.name === 'Abandoned Lighthouse')).toBe(true);
    expect(lh.props.some((p) => p.name.toLowerCase().includes('matchbook'))).toBe(true);
    expect(lh.styleGuide).not.toBeNull();
    expect(lh.script.rawText).toContain('She surveys the room');
    expect(lh.script.rawText).toContain('How?');
    expect(lh.script.rawText).toContain('You got my message.');
    expect(lh.script.rawText).toContain('I thought you were dead.');
    expect(lh.versionHistory.length).toBeGreaterThanOrEqual(10);
    expect(db.workspace.members.length).toBeGreaterThanOrEqual(4);
    expect(db.workspace.members.length).toBeLessThanOrEqual(5);

    const hasThreadReply = lh.comments.some(
      (c) => Boolean(c.parentId) && lh.comments.some((p) => p.id === c.parentId)
    );
    expect(hasThreadReply).toBe(true);
    expect(lh.comments.some((c) => c.mentions.length > 0)).toBe(true);

    expect(lh.animaticCuts.length).toBe(3);
    expect(lh.activities.length).toBeGreaterThanOrEqual(8);
    expect(lh.sceneStates.length).toBe(3);
    expect(lh.scenes.some((sc) => sc.aiSummary && sc.aiSummary.length > 10)).toBe(true);
    expect(lh.scenes.some((sc) => sc.continuityWarnings.length > 0)).toBe(true);
    expect(db.notifications.length).toBeGreaterThanOrEqual(3);
    expect((db.usageLedger ?? []).length).toBeGreaterThanOrEqual(4);
  });

  it('meets Harbor Fog (partial in-review) and Night Dispatch (script-only) requirements', () => {
    const db = createA15DemoDatabase();
    const hf = db.projects.find((p) => p.id === 'proj-harbor-fog')!;
    const nd = db.projects.find((p) => p.id === 'proj-night-dispatch')!;

    expect(hf.lifecycleState).toBe('in_review');
    expect(hf.aspectRatio).toBe('16:9');
    expect(hf.scenes.length).toBe(2);
    expect(hf.shots.length).toBeGreaterThan(0);
    expect(hf.characters.length).toBeGreaterThan(0);
    expect(hf.locations.length).toBeGreaterThan(0);

    expect(nd.lifecycleState).toBe('script_imported');
    expect(nd.aspectRatio).toBe('1.85:1');
    expect(nd.script.rawText.length).toBeGreaterThan(20);
    expect(nd.scenes.length).toBeGreaterThan(0);
    expect(nd.shots.length).toBe(0);
    expect(nd.characters.length).toBe(0);
    expect(nd.locations.length).toBe(0);
    expect(nd.animaticCuts.length).toBe(0);
  });

  it('resolves every cross-entity reference and asset slot cleanly against project.assets and manifest.json', () => {
    const db = createA15DemoDatabase();
    const manifest = getManifest();

    expect(JSON.stringify(manifest)).not.toMatch(/https?:\/\//i);
    const manifestSlotIds = new Set(manifest.slots.map((s) => s.id));
    expect(manifestSlotIds.size).toBe(manifest.slots.length);

    const memberIds = new Set(db.workspace.members.map((m) => m.id));

    for (const project of db.projects) {
      const sceneIds = new Set(project.scenes.map((s) => s.id));
      const shotIds = new Set(project.shots.map((s) => s.id));
      const charIds = new Set(project.characters.map((c) => c.id));
      const propIds = new Set(project.props.map((p) => p.id));
      const locIds = new Set(project.locations.map((l) => l.id));
      const assetMap = new Map(project.assets.map((a) => [a.id, a]));
      const beatIds = new Set(project.scenes.flatMap((s) => s.beats.map((b) => b.id)));

      for (const shot of project.shots) {
        expect(sceneIds.has(shot.sceneId)).toBe(true);
        if (shot.beatId) expect(beatIds.has(shot.beatId)).toBe(true);
        if (shot.locationId) expect(locIds.has(shot.locationId)).toBe(true);
        for (const cid of shot.characterIds) expect(charIds.has(cid)).toBe(true);
        for (const pid of shot.propIds) expect(propIds.has(pid)).toBe(true);

        const activeVersion = shot.frame.versions.find(
          (v) => v.id === shot.frame.activeVersionId
        );
        expect(activeVersion).toBeDefined();

        for (const version of shot.frame.versions) {
          const projectAsset = assetMap.get(version.assetId);
          expect(projectAsset).toBeDefined();
          const slot = getManifestSlot(version.assetId);
          expect(slot).toBeDefined();
          expect(slot?.projectId).toBe(project.id);
          expect(slot?.publicPath).toBe(projectAsset?.publicPath);
        }
      }

      for (const char of project.characters) {
        for (const ref of char.references) {
          const projectAsset = assetMap.get(ref.assetId);
          expect(projectAsset).toBeDefined();
          const slot = getManifestSlot(ref.assetId);
          expect(slot).toBeDefined();
          expect(slot?.publicPath).toBe(projectAsset?.publicPath);
        }
        for (const app of char.appearances) {
          expect(sceneIds.has(app.sceneId)).toBe(true);
        }
      }

      for (const loc of project.locations) {
        for (const aid of loc.assetIds) {
          const projectAsset = assetMap.get(aid);
          expect(projectAsset).toBeDefined();
          const slot = getManifestSlot(aid);
          expect(slot).toBeDefined();
          expect(slot?.publicPath).toBe(projectAsset?.publicPath);
        }
      }

      for (const prop of project.props) {
        if (prop.assetId) {
          const projectAsset = assetMap.get(prop.assetId);
          expect(projectAsset).toBeDefined();
          const slot = getManifestSlot(prop.assetId);
          expect(slot).toBeDefined();
          expect(slot?.publicPath).toBe(projectAsset?.publicPath);
        }
      }

      for (const aid of project.styleGuide.referenceAssetIds) {
        const projectAsset = assetMap.get(aid);
        expect(projectAsset).toBeDefined();
        const slot = getManifestSlot(aid);
        expect(slot).toBeDefined();
        expect(slot?.publicPath).toBe(projectAsset?.publicPath);
      }

      for (const comment of project.comments) {
        expect(memberIds.has(comment.authorId)).toBe(true);
        if (comment.parentId) {
          expect(project.comments.some((c) => c.id === comment.parentId)).toBe(true);
        }
      }

      for (const activity of project.activities) {
        expect(memberIds.has(activity.actorId)).toBe(true);
      }

      for (const approval of project.approvals) {
        expect(memberIds.has(approval.actorId)).toBe(true);
      }

      for (const snap of project.versionHistory) {
        expect(memberIds.has(snap.authorId)).toBe(true);
      }

      for (const cut of project.animaticCuts) {
        for (const track of cut.tracks) {
          for (const clip of track.clips) {
            if (clip.shotId) {
              expect(shotIds.has(clip.shotId)).toBe(true);
            }
          }
        }
      }
    }

    const allAssetIds = new Set(db.projects.flatMap((p) => p.assets.map((a) => a.id)));
    for (const slot of manifest.slots) {
      expect(allAssetIds.has(slot.id)).toBe(true);
    }
  });

  it('enforces missing license/credit warning when filled slots omit credit or license', () => {
    const manifest = getManifest();
    for (const slot of manifest.slots) {
      expect(hasLicenseOrCreditWarning(slot)).toBe(false);
    }

    const baseSlot: DemoAssetSlot = manifest.slots[0]!;
    expect(hasLicenseOrCreditWarning({ ...baseSlot, filled: true, credit: '', license: '' })).toBe(true);
    expect(hasLicenseOrCreditWarning({ ...baseSlot, filled: true, credit: 'A. Photographer', license: '' })).toBe(true);
    expect(hasLicenseOrCreditWarning({ ...baseSlot, filled: true, credit: '', license: 'CC0' })).toBe(true);
    expect(hasLicenseOrCreditWarning({ ...baseSlot, filled: true, credit: 'A. Photographer', license: 'CC0' })).toBe(false);
  });
});
