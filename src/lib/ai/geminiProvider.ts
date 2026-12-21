import type {
  AIProvider,
  AIResultEnvelope,
  AnalyzeSceneInput,
  BuildReferenceSheetInput,
  CheckContinuityInput,
  GenerateFrameInput,
  PlanShotsInput,
  RegenerateFrameInput,
  SummarizeSceneInput,
} from './types';
import type {
  AnalyzeSceneOutput,
  BuildReferenceSheetOutput,
  CheckContinuityOutput,
  GeneratedFrameOutput,
  PlanShotsOutput,
  SummarizeSceneOutput,
} from './schemas';

export class GeminiProviderDisabledError extends Error {
  readonly code = 'PROVIDER_DISABLED';

  constructor(operation: string) {
    super(
      `GeminiProvider.${operation} is disabled in Demo Mode. Production @google/genai calls must run via a server-side /api/* proxy route with server-only credentials.`
    );
    this.name = 'GeminiProviderDisabledError';
  }
}

/**
 * Disabled production provider stub documenting where the real server-proxied
 * @google/genai implementation integrates after Demo Mode.
 * Never performs network requests or accesses API keys in client code.
 */
export class GeminiProvider implements AIProvider {
  readonly name = 'gemini-server-proxy-stub';
  readonly modelId = 'gemini-2.5-pro (disabled)';
  readonly promptVersion = '2026.12.stub';

  isAvailable(): boolean {
    return false;
  }

  async analyzeScene(_input: AnalyzeSceneInput): Promise<AIResultEnvelope<AnalyzeSceneOutput>> {
    throw new GeminiProviderDisabledError('analyzeScene');
  }

  async planShots(_input: PlanShotsInput): Promise<AIResultEnvelope<PlanShotsOutput>> {
    throw new GeminiProviderDisabledError('planShots');
  }

  async buildReferenceSheet(
    _input: BuildReferenceSheetInput
  ): Promise<AIResultEnvelope<BuildReferenceSheetOutput>> {
    throw new GeminiProviderDisabledError('buildReferenceSheet');
  }

  async generateFrame(
    _input: GenerateFrameInput
  ): Promise<AIResultEnvelope<GeneratedFrameOutput>> {
    throw new GeminiProviderDisabledError('generateFrame');
  }

  async regenerateFrame(
    _input: RegenerateFrameInput
  ): Promise<AIResultEnvelope<GeneratedFrameOutput>> {
    throw new GeminiProviderDisabledError('regenerateFrame');
  }

  async summarizeScene(
    _input: SummarizeSceneInput
  ): Promise<AIResultEnvelope<SummarizeSceneOutput>> {
    throw new GeminiProviderDisabledError('summarizeScene');
  }

  async checkContinuity(
    _input: CheckContinuityInput
  ): Promise<AIResultEnvelope<CheckContinuityOutput>> {
    throw new GeminiProviderDisabledError('checkContinuity');
  }
}
