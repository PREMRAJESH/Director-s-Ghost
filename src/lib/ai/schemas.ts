import { z } from 'zod';

export const UsageCostSchema = z.object({
  credits: z.number().nonnegative(),
  inputUnits: z.number().int().nonnegative(),
  outputUnits: z.number().int().nonnegative(),
});

export const AIProviderMetaSchema = z.object({
  providerName: z.string().min(1),
  modelId: z.string().min(1),
  promptVersion: z.string().min(1),
  usageCost: UsageCostSchema,
});

export const ShotTypeSchema = z.enum([
  'WIDE',
  'MS',
  'CU',
  'ECU',
  'OTS',
  'POV',
  'INSERT',
  'TWO-SHOT',
]);

export const MovementSchema = z.enum([
  'STATIC',
  'PAN',
  'TILT',
  'DOLLY',
  'HANDHELD',
  'CRANE',
  'TRACK',
]);

export const SceneBeatOutputSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().positive(),
  title: z.string().min(1),
  objective: z.string().min(1),
  emotionalTransition: z.string().min(1),
  scriptPassage: z.string().min(1),
  sourceKind: z.enum(['script_fact', 'ai_suggestion']),
  needsDirectorReview: z.boolean(),
  reviewReason: z.string().optional(),
  characterNames: z.array(z.string()),
});

export const SceneGeographyOutputSchema = z.object({
  weather: z.string().min(1),
  lightingCondition: z.string().min(1),
  blockingNotes: z.string().min(1),
  characterPositions: z.array(
    z.object({
      characterName: z.string().min(1),
      position: z.string().min(1),
    })
  ),
  needsDirectorReview: z.boolean(),
  reviewReason: z.string().optional(),
});

export const AnalyzeSceneOutputSchema = z.object({
  sceneId: z.string().min(1),
  summary: z.string().min(1),
  aiSummary: z.string().min(1),
  aiTags: z.array(z.string().min(1)).min(1),
  mood: z.string().min(1),
  beats: z.array(SceneBeatOutputSchema).min(1),
  geography: SceneGeographyOutputSchema,
  groundedProps: z.array(
    z.object({
      name: z.string().min(1),
      creativeSuggestion: z.boolean(),
    })
  ),
  groundedLocation: z.object({
    name: z.string().min(1),
    creativeSuggestion: z.boolean(),
  }),
  needsDirectorReview: z.boolean(),
  reviewReason: z.string().optional(),
});

export const ShotProposalOutputSchema = z.object({
  id: z.string().min(1),
  beatId: z.string().optional(),
  order: z.number().int().positive(),
  type: ShotTypeSchema,
  lens: z.string().min(1),
  aperture: z.string().min(1),
  movement: MovementSchema,
  duration: z.number().positive().max(60),
  scriptPassage: z.string().min(1),
  cameraNote: z.string().min(1),
  compositionBlocking: z.string().min(1),
  lightingNote: z.string().min(1),
  performanceNote: z.string().min(1),
  dialogue: z.string(),
  aiRationale: z.string().min(1),
  pacingScore: z.number().int().min(0).max(100),
  characterNames: z.array(z.string()),
  propNames: z.array(
    z.object({
      name: z.string().min(1),
      creativeSuggestion: z.boolean(),
    })
  ),
  locationName: z.string().min(1),
  locationCreativeSuggestion: z.boolean(),
  needsDirectorReview: z.boolean(),
  reviewReason: z.string().optional(),
  assetId: z.string().min(1),
  assetPublicPath: z.string().optional(),
  assetDataUrl: z.string().optional(),
  assetLabel: z.string().min(1),
  partialFailureError: z.string().optional(),
});

export const PlanShotsOutputSchema = z.object({
  sceneId: z.string().min(1),
  proposals: z.array(ShotProposalOutputSchema).min(1),
  preservedLockedShotIds: z.array(z.string()),
});

export const ReferenceSheetVariationSchema = z.object({
  refId: z.string().min(1),
  angle: z.enum([
    'front',
    'three_quarter_front',
    'side',
    'three_quarter_back',
    'back',
    'hero_portrait',
    'expression',
  ]),
  label: z.string().min(1),
  notes: z.string().min(1),
  assetId: z.string().min(1),
  assetPublicPath: z.string().optional(),
  assetDataUrl: z.string().optional(),
  assetLabel: z.string().min(1),
});

export const BuildReferenceSheetOutputSchema = z.object({
  entityType: z.enum(['character', 'location', 'prop']),
  entityId: z.string().min(1),
  entityName: z.string().min(1),
  variations: z.array(ReferenceSheetVariationSchema).min(1),
  needsDirectorReview: z.boolean(),
  reviewReason: z.string().optional(),
});

export const GeneratedFrameOutputSchema = z.object({
  shotId: z.string().min(1),
  assetId: z.string().min(1),
  assetLabel: z.string().min(1),
  assetPublicPath: z.string().optional(),
  assetDataUrl: z.string().optional(),
  note: z.string().min(1),
  needsDirectorReview: z.boolean(),
  reviewReason: z.string().optional(),
});

export const SummarizeSceneOutputSchema = z.object({
  sceneId: z.string().min(1),
  summary: z.string().min(1),
  aiSummary: z.string().min(1),
  aiTags: z.array(z.string().min(1)),
  needsDirectorReview: z.boolean(),
  reviewReason: z.string().optional(),
});

export const ContinuityFlagOutputSchema = z.object({
  id: z.string().min(1),
  sceneId: z.string().min(1),
  severity: z.enum(['info', 'warning']),
  message: z.string().min(1),
  affectedShotIds: z.array(z.string()),
});

export const CheckContinuityOutputSchema = z.object({
  sceneId: z.string().min(1),
  warnings: z.array(ContinuityFlagOutputSchema),
  needsDirectorReview: z.boolean(),
  reviewReason: z.string().optional(),
});

export const ScriptImportPayloadSchema = z.object({
  title: z.string().min(1),
  format: z.enum(['fountain', 'fdx', 'txt', 'pdf', 'docx']),
  rawText: z.string().min(1),
  versionLabel: z.string().min(1),
  scenes: z
    .array(
      z.object({
        tempId: z.string().min(1),
        sceneNumber: z.string().min(1),
        slugline: z.string().min(1),
        interiorExterior: z.enum(['INT', 'EXT', 'INT/EXT']),
        locationName: z.string().min(1),
        timeOfDay: z.string().min(1),
        scriptStartLine: z.number().int().positive(),
        scriptEndLine: z.number().int().positive(),
        characterNames: z.array(z.string()),
        props: z.array(z.string()),
        hasStandardPrefix: z.boolean(),
        isEmpty: z.boolean(),
      })
    )
    .min(1),
  cast: z.array(z.string()),
  locations: z.array(z.string()),
  props: z.array(z.string()),
});

export function createAIEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return AIProviderMetaSchema.extend({
    data: dataSchema,
  });
}

export type UsageCost = z.infer<typeof UsageCostSchema>;
export type AnalyzeSceneOutput = z.infer<typeof AnalyzeSceneOutputSchema>;
export type PlanShotsOutput = z.infer<typeof PlanShotsOutputSchema>;
export type BuildReferenceSheetOutput = z.infer<typeof BuildReferenceSheetOutputSchema>;
export type GeneratedFrameOutput = z.infer<typeof GeneratedFrameOutputSchema>;
export type SummarizeSceneOutput = z.infer<typeof SummarizeSceneOutputSchema>;
export type CheckContinuityOutput = z.infer<typeof CheckContinuityOutputSchema>;
export type ScriptImportPayload = z.infer<typeof ScriptImportPayloadSchema>;
