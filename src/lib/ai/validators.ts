import { z } from 'zod';
import {
  AnalyzeSceneOutputSchema,
  BuildReferenceSheetOutputSchema,
  CheckContinuityOutputSchema,
  GeneratedFrameOutputSchema,
  PlanShotsOutputSchema,
  ScriptImportPayloadSchema,
  SummarizeSceneOutputSchema,
  createAIEnvelopeSchema,
  type AnalyzeSceneOutput,
  type BuildReferenceSheetOutput,
  type CheckContinuityOutput,
  type GeneratedFrameOutput,
  type PlanShotsOutput,
  type SummarizeSceneOutput,
} from './schemas';
import type { AIResultEnvelope } from './types';
import type { JobKind, Project, Scene, Shot } from '../../types/studio';

export type ValidationRuleCode =
  | 'ZOD_SCHEMA_INVALID'
  | 'CHAR_NOT_IN_CONFIRMED_CAST'
  | 'DIALOGUE_NOT_IN_SCRIPT'
  | 'UNGROUNDED_ENTITY'
  | 'UNSTABLE_OR_DUPLICATE_SHOT_ID'
  | 'LOCKED_OR_APPROVED_PROTECTED'
  | 'MISSING_REVIEW_REASON'
  | 'SCRIPT_TEXT_MUTATED';

export interface SemanticValidationIssue {
  rule: ValidationRuleCode;
  message: string;
  targetId?: string;
}

export interface SemanticValidationResult {
  valid: boolean;
  issues: SemanticValidationIssue[];
}

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "'")
    .replace(/[\u201c\u201d"]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripSpeakerPrefix(dialogue: string): string {
  const idx = dialogue.indexOf(':');
  if (idx > 0 && idx < 32) {
    return dialogue.slice(idx + 1).trim();
  }
  return dialogue.trim();
}

function resolveAllowedCastSet(project: Project, scene?: Scene): Set<string> {
  const allowed = new Set<string>();
  if (scene && scene.confirmedCastIds.length > 0) {
    for (const cid of scene.confirmedCastIds) {
      const ch = project.characters.find((c) => c.id === cid);
      if (ch) allowed.add(ch.name.toUpperCase());
    }
    return allowed;
  }
  for (const name of project.script.detectedCast) {
    allowed.add(name.toUpperCase());
  }
  for (const ch of project.characters) {
    allowed.add(ch.name.toUpperCase());
  }
  return allowed;
}

function resolveKnownLocationsAndProps(project: Project, scene?: Scene): {
  locations: Set<string>;
  props: Set<string>;
  normalizedRawScript: string;
} {
  const locations = new Set<string>();
  const props = new Set<string>();

  for (const loc of project.script.detectedLocations) locations.add(loc.toUpperCase());
  for (const loc of project.locations) locations.add(loc.name.toUpperCase());
  if (scene) locations.add(scene.locationName.toUpperCase());

  for (const prop of project.script.detectedProps) props.add(prop.toUpperCase());
  for (const prop of project.props) props.add(prop.name.toUpperCase());

  return {
    locations,
    props,
    normalizedRawScript: normalizeForMatch(project.script.rawText),
  };
}

function checkEntityGrounded(
  name: string,
  knownSet: Set<string>,
  normalizedRawScript: string
): boolean {
  const upper = name.trim().toUpperCase();
  if (knownSet.has(upper)) return true;
  for (const k of knownSet) {
    if (k.includes(upper) || upper.includes(k)) return true;
  }
  const norm = normalizeForMatch(name);
  return norm.length >= 3 && normalizedRawScript.includes(norm);
}

export function validateScriptImportPayload(payload: unknown): SemanticValidationResult {
  const parsed = ScriptImportPayloadSchema.safeParse(payload);
  const issues: SemanticValidationIssue[] = [];

  if (!parsed.success) {
    for (const err of parsed.error.issues) {
      issues.push({
        rule: 'ZOD_SCHEMA_INVALID',
        message: `${err.path.join('.') || 'payload'}: ${err.message}`,
      });
    }
    return { valid: false, issues };
  }

  for (const sc of parsed.data.scenes) {
    if (sc.scriptEndLine < sc.scriptStartLine) {
      issues.push({
        rule: 'ZOD_SCHEMA_INVALID',
        targetId: sc.tempId,
        message: `Scene ${sc.sceneNumber} has invalid line range ${sc.scriptStartLine}-${sc.scriptEndLine}.`,
      });
    }
  }

  return { valid: issues.length === 0, issues };
}

export interface ValidateAIResultParams {
  kind: JobKind;
  envelope: AIResultEnvelope<unknown>;
  project: Project;
  scene?: Scene;
  targetShot?: Shot;
  originalScriptRawText: string;
  nextScriptRawText?: string;
}

export function validateAIResult({
  kind,
  envelope,
  project,
  scene,
  targetShot,
  originalScriptRawText,
  nextScriptRawText,
}: ValidateAIResultParams): SemanticValidationResult {
  const issues: SemanticValidationIssue[] = [];

  // Rule 7: Original screenplay text is never altered
  if (
    (nextScriptRawText !== undefined && nextScriptRawText !== originalScriptRawText) ||
    project.script.rawText !== originalScriptRawText
  ) {
    issues.push({
      rule: 'SCRIPT_TEXT_MUTATED',
      message: 'Rule 7 failed: Original screenplay rawText was modified during AI processing.',
    });
  }

  // Step 1: Zod schema validation
  const schemaByKind: Record<JobKind, z.ZodTypeAny> = {
    analyze_scene: AnalyzeSceneOutputSchema,
    plan_shots: PlanShotsOutputSchema,
    build_reference_sheet: BuildReferenceSheetOutputSchema,
    generate_frame: GeneratedFrameOutputSchema,
    regenerate_frame: GeneratedFrameOutputSchema,
    summarize_scene: SummarizeSceneOutputSchema,
    check_continuity: CheckContinuityOutputSchema,
  };

  const envelopeCheck = createAIEnvelopeSchema(schemaByKind[kind]).safeParse(envelope);
  if (!envelopeCheck.success) {
    for (const err of envelopeCheck.error.issues) {
      issues.push({
        rule: 'ZOD_SCHEMA_INVALID',
        message: `Schema validation failed (${err.path.join('.') || 'output'}): ${err.message}`,
      });
    }
    return { valid: false, issues };
  }

  const allowedCast = resolveAllowedCastSet(project, scene);
  const { locations, props, normalizedRawScript } = resolveKnownLocationsAndProps(
    project,
    scene
  );

  // Step 2: Semantic validations per job kind
  if (kind === 'analyze_scene') {
    const data = envelopeCheck.data.data as AnalyzeSceneOutput;

    // Rule 1: Characters in confirmed scene cast
    for (const beat of data.beats) {
      for (const charName of beat.characterNames) {
        if (!allowedCast.has(charName.toUpperCase())) {
          issues.push({
            rule: 'CHAR_NOT_IN_CONFIRMED_CAST',
            targetId: beat.id,
            message: `Rule 1 failed: Character "${charName}" in beat "${beat.title}" does not exist in confirmed scene cast.`,
          });
        }
      }
      // Rule 6: Uncertain/flagged output must carry a reason
      if (beat.needsDirectorReview && (!beat.reviewReason || !beat.reviewReason.trim())) {
        issues.push({
          rule: 'MISSING_REVIEW_REASON',
          targetId: beat.id,
          message: `Rule 6 failed: Beat "${beat.title}" is flagged needsDirectorReview without a reviewReason.`,
        });
      }
    }

    for (const cp of data.geography.characterPositions) {
      if (!allowedCast.has(cp.characterName.toUpperCase())) {
        issues.push({
          rule: 'CHAR_NOT_IN_CONFIRMED_CAST',
          message: `Rule 1 failed: Character position references "${cp.characterName}", which is absent from confirmed scene cast.`,
        });
      }
    }

    // Rule 3: Locations & props grounded or flagged creativeSuggestion
    if (
      !data.groundedLocation.creativeSuggestion &&
      !checkEntityGrounded(data.groundedLocation.name, locations, normalizedRawScript)
    ) {
      issues.push({
        rule: 'UNGROUNDED_ENTITY',
        message: `Rule 3 failed: Location "${data.groundedLocation.name}" is not grounded in script and not flagged creativeSuggestion.`,
      });
    }

    for (const pr of data.groundedProps) {
      if (
        !pr.creativeSuggestion &&
        !checkEntityGrounded(pr.name, props, normalizedRawScript)
      ) {
        issues.push({
          rule: 'UNGROUNDED_ENTITY',
          message: `Rule 3 failed: Prop "${pr.name}" is not grounded in script and not flagged creativeSuggestion.`,
        });
      }
    }

    if (data.needsDirectorReview && (!data.reviewReason || !data.reviewReason.trim())) {
      issues.push({
        rule: 'MISSING_REVIEW_REASON',
        message: 'Rule 6 failed: Scene analysis flagged needsDirectorReview without reviewReason.',
      });
    }
  } else if (kind === 'plan_shots') {
    const data = envelopeCheck.data.data as PlanShotsOutput;
    const seenIds = new Set<string>();
    const protectedShots = project.shots.filter(
      (s) =>
        s.sceneId === data.sceneId && (s.status === 'approved' || s.status === 'locked')
    );
    const protectedIds = new Set(protectedShots.map((s) => s.id));

    for (const p of data.proposals) {
      // Rule 4: Stable & unique shot IDs
      if (seenIds.has(p.id)) {
        issues.push({
          rule: 'UNSTABLE_OR_DUPLICATE_SHOT_ID',
          targetId: p.id,
          message: `Rule 4 failed: Duplicate shot ID "${p.id}" in coverage plan.`,
        });
      }
      seenIds.add(p.id);

      // Rule 5: Never overwrite approved or locked shots
      if (protectedIds.has(p.id)) {
        issues.push({
          rule: 'LOCKED_OR_APPROVED_PROTECTED',
          targetId: p.id,
          message: `Rule 5 failed: Proposal attempted to overwrite approved/locked shot "${p.id}".`,
        });
      }

      // Rule 1: Cast check
      for (const charName of p.characterNames) {
        if (!allowedCast.has(charName.toUpperCase())) {
          issues.push({
            rule: 'CHAR_NOT_IN_CONFIRMED_CAST',
            targetId: p.id,
            message: `Rule 1 failed: Shot "${p.id}" references "${charName}" outside confirmed scene cast.`,
          });
        }
      }

      // Rule 2: Dialogue excerpt maps to source script text
      if (p.dialogue.trim().length > 0) {
        const lineOnly = normalizeForMatch(stripSpeakerPrefix(p.dialogue));
        if (lineOnly.length > 0 && !normalizedRawScript.includes(lineOnly)) {
          issues.push({
            rule: 'DIALOGUE_NOT_IN_SCRIPT',
            targetId: p.id,
            message: `Rule 2 failed: Dialogue excerpt "${p.dialogue}" in shot "${p.id}" does not match source script text.`,
          });
        }
      }

      // Rule 3: Grounded locations & props
      if (
        !p.locationCreativeSuggestion &&
        !checkEntityGrounded(p.locationName, locations, normalizedRawScript)
      ) {
        issues.push({
          rule: 'UNGROUNDED_ENTITY',
          targetId: p.id,
          message: `Rule 3 failed: Location "${p.locationName}" in shot "${p.id}" is ungrounded without creativeSuggestion flag.`,
        });
      }
      for (const pr of p.propNames) {
        if (!pr.creativeSuggestion && !checkEntityGrounded(pr.name, props, normalizedRawScript)) {
          issues.push({
            rule: 'UNGROUNDED_ENTITY',
            targetId: p.id,
            message: `Rule 3 failed: Prop "${pr.name}" in shot "${p.id}" is ungrounded without creativeSuggestion flag.`,
          });
        }
      }

      // Rule 6: needsDirectorReview requires reason
      if (p.needsDirectorReview && (!p.reviewReason || !p.reviewReason.trim())) {
        issues.push({
          rule: 'MISSING_REVIEW_REASON',
          targetId: p.id,
          message: `Rule 6 failed: Shot "${p.id}" flagged needsDirectorReview without reviewReason.`,
        });
      }
    }

    // Rule 4/5: Verify every existing approved/locked shot ID in scene is listed as preserved
    for (const locked of protectedShots) {
      if (!data.preservedLockedShotIds.includes(locked.id)) {
        issues.push({
          rule: 'LOCKED_OR_APPROVED_PROTECTED',
          targetId: locked.id,
          message: `Rule 5 failed: Approved/locked shot "${locked.shotCode}" (${locked.id}) was not preserved during re-analysis.`,
        });
      }
    }
  } else if (kind === 'generate_frame' || kind === 'regenerate_frame') {
    const data = envelopeCheck.data.data as GeneratedFrameOutput;
    if (targetShot) {
      if (data.shotId !== targetShot.id) {
        issues.push({
          rule: 'UNSTABLE_OR_DUPLICATE_SHOT_ID',
          targetId: data.shotId,
          message: `Rule 4 failed: Frame result shotId "${data.shotId}" does not match target shot "${targetShot.id}".`,
        });
      }
      // Rule 5: Locked shots cannot have frames overwritten; approved shots cannot overwrite active approved version if locked
      if (targetShot.status === 'locked') {
        issues.push({
          rule: 'LOCKED_OR_APPROVED_PROTECTED',
          targetId: targetShot.id,
          message: `Rule 5 failed: Shot ${targetShot.shotCode} is LOCKED and cannot be overwritten.`,
        });
      }
    }
    if (data.needsDirectorReview && (!data.reviewReason || !data.reviewReason.trim())) {
      issues.push({
        rule: 'MISSING_REVIEW_REASON',
        targetId: data.shotId,
        message: 'Rule 6 failed: Frame output flagged needsDirectorReview without reviewReason.',
      });
    }
  } else if (kind === 'build_reference_sheet') {
    const data = envelopeCheck.data.data as BuildReferenceSheetOutput;
    if (data.entityType === 'character') {
      const char = project.characters.find((c) => c.id === data.entityId);
      if (char && (char.approvalStatus === 'locked' || char.approvalStatus === 'approved')) {
        // Check that no existing approved reference ID is overwritten
        const approvedRefIds = new Set(
          char.references.filter((r) => r.approved).map((r) => r.id)
        );
        for (const v of data.variations) {
          if (approvedRefIds.has(v.refId)) {
            issues.push({
              rule: 'LOCKED_OR_APPROVED_PROTECTED',
              targetId: v.refId,
              message: `Rule 5 failed: Approved character reference "${v.refId}" cannot be overwritten.`,
            });
          }
        }
        if (char.approvalStatus === 'locked') {
          issues.push({
            rule: 'LOCKED_OR_APPROVED_PROTECTED',
            targetId: char.id,
            message: `Rule 5 failed: Character "${char.name}" is LOCKED; reference sheet cannot be modified.`,
          });
        }
      }
    } else if (data.entityType === 'location') {
      const loc = project.locations.find((l) => l.id === data.entityId);
      if (loc && (loc.approvalStatus === 'locked' || loc.approvalStatus === 'approved')) {
        issues.push({
          rule: 'LOCKED_OR_APPROVED_PROTECTED',
          targetId: loc.id,
          message: `Rule 5 failed: Location "${loc.name}" is ${loc.approvalStatus.toUpperCase()} and protected from overwrite.`,
        });
      }
    } else if (data.entityType === 'prop') {
      const pr = project.props.find((p) => p.id === data.entityId);
      if (pr && (pr.approvalStatus === 'locked' || pr.approvalStatus === 'approved')) {
        issues.push({
          rule: 'LOCKED_OR_APPROVED_PROTECTED',
          targetId: pr.id,
          message: `Rule 5 failed: Prop "${pr.name}" is ${pr.approvalStatus.toUpperCase()} and protected from overwrite.`,
        });
      }
    }

    if (data.needsDirectorReview && (!data.reviewReason || !data.reviewReason.trim())) {
      issues.push({
        rule: 'MISSING_REVIEW_REASON',
        targetId: data.entityId,
        message: 'Rule 6 failed: Reference sheet output flagged needsDirectorReview without reviewReason.',
      });
    }
  } else if (kind === 'summarize_scene') {
    const data = envelopeCheck.data.data as SummarizeSceneOutput;
    if (data.needsDirectorReview && (!data.reviewReason || !data.reviewReason.trim())) {
      issues.push({
        rule: 'MISSING_REVIEW_REASON',
        targetId: data.sceneId,
        message: 'Rule 6 failed: Scene summary flagged needsDirectorReview without reviewReason.',
      });
    }
  } else if (kind === 'check_continuity') {
    const data = envelopeCheck.data.data as CheckContinuityOutput;
    if (data.needsDirectorReview && (!data.reviewReason || !data.reviewReason.trim())) {
      issues.push({
        rule: 'MISSING_REVIEW_REASON',
        targetId: data.sceneId,
        message: 'Rule 6 failed: Continuity check flagged needsDirectorReview without reviewReason.',
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}
