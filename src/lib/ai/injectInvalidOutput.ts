import type { AIResultEnvelope } from './types';
import type {
  AnalyzeSceneOutput,
  BuildReferenceSheetOutput,
  CheckContinuityOutput,
  GeneratedFrameOutput,
  PlanShotsOutput,
  SummarizeSceneOutput,
} from './schemas';
import type { ValidationRuleCode } from './validators';
import type { JobKind, Project, Scene, Shot } from '../../types/studio';

export const VALIDATION_RULE_OPTIONS: Array<{
  code: ValidationRuleCode;
  label: string;
  description: string;
}> = [
  {
    code: 'CHAR_NOT_IN_CONFIRMED_CAST',
    label: 'Rule 1 · Cast Ghost Character',
    description: 'Injects an unconfirmed character name outside scene cast.',
  },
  {
    code: 'DIALOGUE_NOT_IN_SCRIPT',
    label: 'Rule 2 · Invented Dialogue',
    description: 'Injects fabricated dialogue absent from the source screenplay.',
  },
  {
    code: 'UNGROUNDED_ENTITY',
    label: 'Rule 3 · Ungrounded Location/Prop',
    description: 'Injects an ungrounded prop/location without creativeSuggestion flag.',
  },
  {
    code: 'UNSTABLE_OR_DUPLICATE_SHOT_ID',
    label: 'Rule 4 · Duplicate / Mismatched Shot ID',
    description: 'Corrupts shot ID stability across proposals or frames.',
  },
  {
    code: 'LOCKED_OR_APPROVED_PROTECTED',
    label: 'Rule 5 · Locked/Approved Overwrite',
    description: 'Attempts to overwrite a protected approved/locked shot or reference.',
  },
  {
    code: 'MISSING_REVIEW_REASON',
    label: 'Rule 6 · Missing Review Reason',
    description: 'Flags needsDirectorReview without supplying a reviewReason.',
  },
  {
    code: 'SCRIPT_TEXT_MUTATED',
    label: 'Rule 7 · Script Text Mutated',
    description: 'Simulates accidental mutation of immutable screenplay rawText.',
  },
  {
    code: 'ZOD_SCHEMA_INVALID',
    label: 'Schema · Invalid AI Payload',
    description: 'Drops required fields so Zod structural validation rejects the envelope.',
  },
];

export interface InjectedCorruptionResult {
  envelope: AIResultEnvelope<unknown>;
  nextScriptRawText?: string;
  effectiveKind: JobKind;
  effectiveTargetShot?: Shot;
  effectiveScene?: Scene;
}

/**
 * Deterministically corrupts an AIResultEnvelope so `validateAIResult` fails on
 * the requested semantic rule regardless of which UI job triggered it.
 */
export function applyInvalidOutputInjection(opts: {
  rule: ValidationRuleCode;
  kind: JobKind;
  envelope: AIResultEnvelope<unknown>;
  project: Project;
  scene?: Scene;
  targetShot?: Shot;
  originalScriptRawText: string;
}): InjectedCorruptionResult {
  const { rule, kind, envelope, project, scene, targetShot, originalScriptRawText } = opts;
  const cloned = JSON.parse(JSON.stringify(envelope)) as AIResultEnvelope<unknown>;

  if (rule === 'ZOD_SCHEMA_INVALID') {
    cloned.data = { invalidPayload: true };
    return {
      envelope: cloned,
      effectiveKind: kind,
      effectiveTargetShot: targetShot,
      effectiveScene: scene,
    };
  }

  if (rule === 'SCRIPT_TEXT_MUTATED') {
    return {
      envelope: cloned,
      nextScriptRawText: `${originalScriptRawText}\n// INJECTED MUTATION`,
      effectiveKind: kind,
      effectiveTargetShot: targetShot,
      effectiveScene: scene,
    };
  }

  if (rule === 'MISSING_REVIEW_REASON') {
    if (kind === 'analyze_scene') {
      const data = cloned.data as AnalyzeSceneOutput;
      data.needsDirectorReview = true;
      data.reviewReason = '';
    } else if (kind === 'plan_shots') {
      const data = cloned.data as PlanShotsOutput;
      if (data.proposals[0]) {
        data.proposals[0].needsDirectorReview = true;
        data.proposals[0].reviewReason = '';
      }
    } else if (kind === 'build_reference_sheet') {
      const data = cloned.data as BuildReferenceSheetOutput;
      data.needsDirectorReview = true;
      data.reviewReason = '';
    } else if (kind === 'generate_frame' || kind === 'regenerate_frame') {
      const data = cloned.data as GeneratedFrameOutput;
      data.needsDirectorReview = true;
      data.reviewReason = '';
    } else if (kind === 'summarize_scene') {
      const data = cloned.data as SummarizeSceneOutput;
      data.needsDirectorReview = true;
      data.reviewReason = '';
    } else if (kind === 'check_continuity') {
      const data = cloned.data as CheckContinuityOutput;
      data.needsDirectorReview = true;
      data.reviewReason = '';
    }
    return {
      envelope: cloned,
      effectiveKind: kind,
      effectiveTargetShot: targetShot,
      effectiveScene: scene,
    };
  }

  if (rule === 'CHAR_NOT_IN_CONFIRMED_CAST') {
    if (kind === 'analyze_scene') {
      const data = cloned.data as AnalyzeSceneOutput;
      if (data.beats[0]) {
        data.beats[0].characterNames = ['PHANTOM_INTRUDER_99'];
      }
      return { envelope: cloned, effectiveKind: kind, effectiveTargetShot: targetShot, effectiveScene: scene };
    }
    if (kind === 'plan_shots') {
      const data = cloned.data as PlanShotsOutput;
      if (data.proposals[0]) {
        data.proposals[0].characterNames = ['PHANTOM_INTRUDER_99'];
      }
      return { envelope: cloned, effectiveKind: kind, effectiveTargetShot: targetShot, effectiveScene: scene };
    }
    // For single-shot/sheet/continuity jobs triggered while testing Rule 1, evaluate as analyze_scene envelope
    return {
      effectiveKind: 'analyze_scene',
      effectiveScene: scene ?? project.scenes[0],
      effectiveTargetShot: targetShot,
      envelope: {
        ...cloned,
        data: {
          sceneId: scene?.id ?? project.scenes[0]?.id ?? 'scene-1',
          summary: 'Injected cast rule check',
          aiSummary: 'Injected cast rule check',
          aiTags: ['injected'],
          mood: 'dark',
          beats: [
            {
              id: 'beat-injected-1',
              order: 1,
              title: 'Injected Phantom Beat',
              objective: 'Test confirmed cast validator',
              emotionalTransition: 'Neutral -> alert',
              scriptPassage: 'Injected test beat.',
              sourceKind: 'ai_suggestion',
              needsDirectorReview: true,
              reviewReason: 'Injected invalid cast test.',
              characterNames: ['PHANTOM_INTRUDER_99'],
            },
          ],
          geography: {
            weather: 'Mist',
            lightingCondition: 'Low key',
            blockingNotes: 'Center frame',
            characterPositions: [],
            needsDirectorReview: false,
          },
          groundedProps: [],
          groundedLocation: {
            name: scene?.locationName ?? project.locations[0]?.name ?? 'LIGHTHOUSE',
            creativeSuggestion: true,
          },
          needsDirectorReview: false,
        },
      },
    };
  }

  if (rule === 'DIALOGUE_NOT_IN_SCRIPT') {
    if (kind === 'plan_shots') {
      const data = cloned.data as PlanShotsOutput;
      if (data.proposals[0]) {
        data.proposals[0].dialogue = 'VERA: This fabricated line does not exist in the screenplay.';
      }
      return { envelope: cloned, effectiveKind: kind, effectiveTargetShot: targetShot, effectiveScene: scene };
    }
    return {
      effectiveKind: 'plan_shots',
      effectiveScene: scene ?? project.scenes[0],
      effectiveTargetShot: targetShot,
      envelope: {
        ...cloned,
        data: {
          sceneId: scene?.id ?? project.scenes[0]?.id ?? 'scene-1',
          preservedLockedShotIds: project.shots
            .filter(
              (s) =>
                s.sceneId === (scene?.id ?? project.scenes[0]?.id) &&
                (s.status === 'approved' || s.status === 'locked')
            )
            .map((s) => s.id),
          proposals: [
            {
              id: 'shot-injected-dlg',
              order: 99,
              type: 'CU',
              lens: '85mm',
              aperture: 'T2.0',
              movement: 'STATIC',
              duration: 3,
              scriptPassage: 'Injected beat',
              cameraNote: '85mm',
              compositionBlocking: 'Tight CU',
              lightingNote: 'Key light',
              performanceNote: 'Steady',
              dialogue: 'VERA: This fabricated line does not exist in the screenplay.',
              aiRationale: 'Injected dialogue test',
              pacingScore: 70,
              characterNames: [],
              propNames: [],
              locationName: scene?.locationName ?? 'LIGHTHOUSE',
              locationCreativeSuggestion: true,
              needsDirectorReview: false,
              assetId: 'injected-asset',
              assetLabel: 'Injected Slate',
            },
          ],
        },
      },
    };
  }

  if (rule === 'UNGROUNDED_ENTITY') {
    if (kind === 'analyze_scene') {
      const data = cloned.data as AnalyzeSceneOutput;
      data.groundedProps = [{ name: 'ORBITAL_LASER_CANNON', creativeSuggestion: false }];
      return { envelope: cloned, effectiveKind: kind, effectiveTargetShot: targetShot, effectiveScene: scene };
    }
    if (kind === 'plan_shots') {
      const data = cloned.data as PlanShotsOutput;
      if (data.proposals[0]) {
        data.proposals[0].propNames = [{ name: 'ORBITAL_LASER_CANNON', creativeSuggestion: false }];
      }
      return { envelope: cloned, effectiveKind: kind, effectiveTargetShot: targetShot, effectiveScene: scene };
    }
    return {
      effectiveKind: 'analyze_scene',
      effectiveScene: scene ?? project.scenes[0],
      effectiveTargetShot: targetShot,
      envelope: {
        ...cloned,
        data: {
          sceneId: scene?.id ?? project.scenes[0]?.id ?? 'scene-1',
          summary: 'Injected ungrounded entity test',
          aiSummary: 'Injected ungrounded entity test',
          aiTags: ['injected'],
          mood: 'dark',
          beats: [
            {
              id: 'beat-injected-ent',
              order: 1,
              title: 'Prop Check',
              objective: 'Trigger Rule 3',
              emotionalTransition: 'Calm -> tense',
              scriptPassage: 'Test line.',
              sourceKind: 'ai_suggestion',
              needsDirectorReview: false,
              characterNames: [],
            },
          ],
          geography: {
            weather: 'Mist',
            lightingCondition: 'Low key',
            blockingNotes: 'Center',
            characterPositions: [],
            needsDirectorReview: false,
          },
          groundedProps: [{ name: 'ORBITAL_LASER_CANNON', creativeSuggestion: false }],
          groundedLocation: {
            name: 'UNLISTED_VOLCANO_LAIR',
            creativeSuggestion: false,
          },
          needsDirectorReview: false,
        },
      },
    };
  }

  if (rule === 'UNSTABLE_OR_DUPLICATE_SHOT_ID') {
    if (kind === 'generate_frame' || kind === 'regenerate_frame') {
      const data = cloned.data as GeneratedFrameOutput;
      data.shotId = 'corrupted-mismatched-shot-id';
      return { envelope: cloned, effectiveKind: kind, effectiveTargetShot: targetShot, effectiveScene: scene };
    }
    if (kind === 'plan_shots') {
      const data = cloned.data as PlanShotsOutput;
      if (data.proposals.length >= 2) {
        data.proposals[1]!.id = data.proposals[0]!.id;
      } else if (data.proposals[0]) {
        data.proposals.push({ ...data.proposals[0]! });
      }
      return { envelope: cloned, effectiveKind: kind, effectiveTargetShot: targetShot, effectiveScene: scene };
    }
    const fallbackShot = targetShot ?? project.shots[0];
    return {
      effectiveKind: 'generate_frame',
      effectiveTargetShot: fallbackShot,
      effectiveScene: scene,
      envelope: {
        ...cloned,
        data: {
          shotId: 'corrupted-mismatched-shot-id',
          assetId: 'asset-corrupt',
          assetLabel: 'Corrupt ID',
          note: 'Injected duplicate/mismatched shot ID',
          needsDirectorReview: false,
        },
      },
    };
  }

  // LOCKED_OR_APPROVED_PROTECTED
  if (kind === 'plan_shots') {
    const data = cloned.data as PlanShotsOutput;
    const protectedShot = project.shots.find(
      (s) => s.sceneId === data.sceneId && (s.status === 'approved' || s.status === 'locked')
    );
    if (protectedShot && data.proposals[0]) {
      data.proposals[0].id = protectedShot.id;
      data.preservedLockedShotIds = [];
      return { envelope: cloned, effectiveKind: kind, effectiveTargetShot: targetShot, effectiveScene: scene };
    }
  }
  const lockedShot: Shot =
    (targetShot && targetShot.status === 'locked' ? targetShot : undefined) ??
    project.shots.find((s) => s.status === 'locked') ?? {
      ...(targetShot ?? project.shots[0]!),
      id: 'shot-injected-locked',
      shotCode: '1/LOCKED',
      status: 'locked',
    };

  return {
    effectiveKind: 'regenerate_frame',
    effectiveTargetShot: lockedShot,
    effectiveScene: scene,
    envelope: {
      ...cloned,
      data: {
        shotId: lockedShot.id,
        assetId: 'asset-locked-overwrite',
        assetLabel: 'Locked Overwrite Attempt',
        note: 'Attempted overwrite of locked shot',
        needsDirectorReview: false,
      },
    },
  };
}
