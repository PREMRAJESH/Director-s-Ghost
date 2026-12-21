import type { Project, Scene, Shot } from '../../types/studio';
import type {
  AnalyzeSceneOutput,
  BuildReferenceSheetOutput,
  CheckContinuityOutput,
  GeneratedFrameOutput,
  PlanShotsOutput,
  SummarizeSceneOutput,
  UsageCost,
} from './schemas';

export interface AIResultEnvelope<T> {
  providerName: string;
  modelId: string;
  promptVersion: string;
  usageCost: UsageCost;
  data: T;
}

export interface AnalyzeSceneInput {
  project: Project;
  scene: Scene;
}

export interface PlanShotsInput {
  project: Project;
  scene: Scene;
  existingShots: Shot[];
  partialFailureShotIndex?: number;
}

export interface BuildReferenceSheetInput {
  project: Project;
  entityType: 'character' | 'location' | 'prop';
  entityId: string;
}

export interface GenerateFrameInput {
  project: Project;
  shot: Shot;
  scene?: Scene;
  note?: string;
}

export interface RegenerateFrameInput {
  project: Project;
  shot: Shot;
  scene?: Scene;
  note?: string;
}

export interface SummarizeSceneInput {
  project: Project;
  scene: Scene;
}

export interface CheckContinuityInput {
  project: Project;
  scene: Scene;
}

export interface AIProvider {
  readonly name: string;
  readonly modelId: string;
  readonly promptVersion: string;
  isAvailable(): boolean;
  analyzeScene(input: AnalyzeSceneInput): Promise<AIResultEnvelope<AnalyzeSceneOutput>>;
  planShots(input: PlanShotsInput): Promise<AIResultEnvelope<PlanShotsOutput>>;
  buildReferenceSheet(
    input: BuildReferenceSheetInput
  ): Promise<AIResultEnvelope<BuildReferenceSheetOutput>>;
  generateFrame(input: GenerateFrameInput): Promise<AIResultEnvelope<GeneratedFrameOutput>>;
  regenerateFrame(input: RegenerateFrameInput): Promise<AIResultEnvelope<GeneratedFrameOutput>>;
  summarizeScene(input: SummarizeSceneInput): Promise<AIResultEnvelope<SummarizeSceneOutput>>;
  checkContinuity(input: CheckContinuityInput): Promise<AIResultEnvelope<CheckContinuityOutput>>;
}
