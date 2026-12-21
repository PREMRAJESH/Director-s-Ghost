import { z } from 'zod';
import rawManifest from '../../public/demo-assets/manifest.json';

export const DemoAssetSlotSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  sceneId: z.string().optional(),
  shotId: z.string().optional(),
  shotType: z.string().optional(),
  variationIndex: z.number().int().nonnegative().optional(),
  entityType: z.enum(['shot', 'character', 'location', 'prop', 'mood']),
  entityId: z.string().min(1),
  publicPath: z.string().startsWith('/demo-assets/'),
  description: z.string().min(1),
  credit: z.string(),
  license: z.string(),
  filled: z.boolean(),
});

export const DemoAssetManifestSchema = z.object({
  schemaVersion: z.number().int().positive(),
  demoNotice: z.string().min(1),
  slots: z.array(DemoAssetSlotSchema),
});

export type DemoAssetSlot = z.infer<typeof DemoAssetSlotSchema>;
export type DemoAssetManifest = z.infer<typeof DemoAssetManifestSchema>;

const parsedManifest: DemoAssetManifest = DemoAssetManifestSchema.parse(rawManifest);

export function getManifest(): DemoAssetManifest {
  return parsedManifest;
}

export function getManifestSlot(id: string): DemoAssetSlot | undefined {
  return parsedManifest.slots.find((slot) => slot.id === id);
}

export function getSlotsForProject(projectId: string): DemoAssetSlot[] {
  return parsedManifest.slots.filter((slot) => slot.projectId === projectId);
}

export function getSlotsForShot(shotId: string): DemoAssetSlot[] {
  return parsedManifest.slots.filter((slot) => slot.shotId === shotId);
}

export function getSlotsForEntity(entityId: string): DemoAssetSlot[] {
  return parsedManifest.slots.filter((slot) => slot.entityId === entityId);
}

export function hasLicenseOrCreditWarning(slot: DemoAssetSlot): boolean {
  if (!slot.filled) return false;
  return slot.credit.trim().length === 0 || slot.license.trim().length === 0;
}

export interface ManifestStats {
  total: number;
  filled: number;
  placeholders: number;
  missingCreditOrLicense: number;
}

export function getManifestStats(projectId?: string): ManifestStats {
  const list = projectId ? getSlotsForProject(projectId) : parsedManifest.slots;
  let filled = 0;
  let placeholders = 0;
  let missingCreditOrLicense = 0;

  for (const slot of list) {
    if (slot.filled) {
      filled += 1;
      if (hasLicenseOrCreditWarning(slot)) {
        missingCreditOrLicense += 1;
      }
    } else {
      placeholders += 1;
    }
  }

  return {
    total: list.length,
    filled,
    placeholders,
    missingCreditOrLicense,
  };
}
