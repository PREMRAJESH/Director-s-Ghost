import { createGeneratedAsset } from '../ai/mockAiProvider';
import { renumberShotsSequentially } from '../shotOrder';
import { markShotsAffectedByEntity } from '../develop/syncEntities';
import type {
  AnalyzeSceneOutput,
  BuildReferenceSheetOutput,
  CheckContinuityOutput,
  GeneratedFrameOutput,
  PlanShotsOutput,
  SummarizeSceneOutput,
} from '../ai/schemas';
import type { AIResultEnvelope } from '../ai/types';
import type {
  Asset,
  CharacterReference,
  FrameVersion,
  JobKind,
  Project,
  SceneBeat,
  SceneState,
  Shot,
} from '../../types/studio';

export interface ApplyJobResultOutput {
  project: Project;
  partialSuccessMessage?: string;
}

function upsertAsset(assets: Asset[], asset: Asset): Asset[] {
  if (assets.some((a) => a.id === asset.id)) return assets;
  return [...assets, asset];
}

export function applyValidatedAIResult(params: {
  project: Project;
  kind: JobKind;
  targetId: string;
  actorId: string;
  nowIso: string;
  envelope: AIResultEnvelope<unknown>;
}): ApplyJobResultOutput {
  const { project, kind, targetId, actorId, nowIso, envelope } = params;

  if (kind === 'analyze_scene') {
    const data = envelope.data as AnalyzeSceneOutput;
    const targetScene = project.scenes.find((s) => s.id === data.sceneId);
    if (!targetScene) return { project };

    const nextBeats: SceneBeat[] = data.beats.map((b) => ({
      id: b.id,
      sceneId: data.sceneId,
      order: b.order,
      title: b.title,
      objective: b.objective,
      emotionalTransition: b.emotionalTransition,
      scriptPassage: b.scriptPassage,
      sourceKind: b.sourceKind,
      needsDirectorReview: b.needsDirectorReview,
      reviewReason: b.reviewReason,
    }));

    const characterPositions = data.geography.characterPositions
      .map((cp) => {
        const matched = project.characters.find(
          (ch) => ch.name.toUpperCase() === cp.characterName.toUpperCase()
        );
        return {
          characterId: matched?.id ?? cp.characterName,
          position: cp.position,
        };
      });

    const nextSceneState: SceneState = {
      id: `ss-${data.sceneId}`,
      sceneId: data.sceneId,
      timeOfDay: targetScene.timeOfDay,
      weather: data.geography.weather,
      lightingCondition: data.geography.lightingCondition,
      blockingNotes: data.geography.blockingNotes,
      characterPositions,
    };

    const existingSsIdx = project.sceneStates.findIndex((ss) => ss.sceneId === data.sceneId);
    const nextSceneStates =
      existingSsIdx >= 0
        ? project.sceneStates.map((ss, idx) => (idx === existingSsIdx ? nextSceneState : ss))
        : [...project.sceneStates, nextSceneState];

    return {
      project: {
        ...project,
        updatedAt: nowIso,
        scenes: project.scenes.map((sc) =>
          sc.id === data.sceneId
            ? {
                ...sc,
                summary: data.summary,
                aiSummary: data.aiSummary,
                aiTags: data.aiTags,
                mood: data.mood,
                beats: nextBeats,
              }
            : sc
        ),
        sceneStates: nextSceneStates,
      },
    };
  }

  if (kind === 'plan_shots') {
    const data = envelope.data as PlanShotsOutput;
    const targetScene = project.scenes.find((s) => s.id === data.sceneId);
    if (!targetScene) return { project };

    // Keep all shots in OTHER scenes, plus all APPROVED or LOCKED shots in THIS scene untouched
    const untouchedShots = project.shots.filter(
      (s) =>
        s.sceneId !== data.sceneId ||
        s.status === 'approved' ||
        s.status === 'locked'
    );
    const untouchedIds = new Set(untouchedShots.map((s) => s.id));

    let nextAssets = [...project.assets];
    let failedCount = 0;
    const newOrUpdatedShots: Shot[] = [];

    for (const p of data.proposals) {
      if (untouchedIds.has(p.id)) {
        continue;
      }

      const existing = project.shots.find((s) => s.id === p.id);
      const isFailed = Boolean(p.partialFailureError);
      if (isFailed) failedCount += 1;

      const nextVerNum = (existing?.frame.versions.length ?? 0) + 1;
      const frameId = existing?.frame.id ?? `frame-${p.id}`;
      const versionId = `fv-${p.id}-v${nextVerNum}`;
      const newVersion: FrameVersion = {
        id: versionId,
        frameId,
        versionNumber: nextVerNum,
        assetId: p.assetId,
        promptVersion: envelope.promptVersion,
        modelName: envelope.modelId,
        createdAt: nowIso,
        createdBy: actorId,
        note: isFailed ? p.partialFailureError ?? 'Frame render failed' : p.assetLabel,
      };

      if (!isFailed) {
        nextAssets = upsertAsset(
          nextAssets,
          createGeneratedAsset(project.id, 'shot_frame', {
            assetId: p.assetId,
            label: p.assetLabel,
            publicPath: p.assetPublicPath,
            dataUrl: p.assetDataUrl,
          })
        );
      }

      const characterIds = p.characterNames
        .map(
          (cname) =>
            project.characters.find((c) => c.name.toUpperCase() === cname.toUpperCase())?.id
        )
        .filter((id): id is string => Boolean(id));

      const propIds = p.propNames
        .map(
          (pr) =>
            project.props.find((item) =>
              item.name.toUpperCase().includes(pr.name.toUpperCase())
            )?.id
        )
        .filter((id): id is string => Boolean(id));

      const locationId =
        project.locations.find(
          (l) => l.name.toUpperCase() === p.locationName.toUpperCase()
        )?.id ?? targetScene.locationId;

      const builtShot: Shot = {
        id: p.id,
        projectId: project.id,
        sceneId: data.sceneId,
        shotCode: existing?.shotCode ?? `${targetScene.sceneNumber}/${p.order}`,
        order: p.order,
        type: p.type,
        lens: p.lens,
        aperture: p.aperture,
        movement: p.movement,
        duration: p.duration,
        beatId: p.beatId,
        scriptPassage: p.scriptPassage,
        cameraNote: p.cameraNote,
        compositionBlocking: p.compositionBlocking,
        lightingNote: p.lightingNote,
        performanceNote: p.performanceNote,
        dialogue: p.dialogue,
        aiRationale: p.aiRationale,
        aiSuggested: true,
        needsDirectorReview: p.needsDirectorReview,
        reviewReason: p.reviewReason,
        pacingScore: p.pacingScore,
        characterIds,
        propIds,
        locationId,
        status: existing?.status ?? 'draft',
        frame: {
          id: frameId,
          shotId: p.id,
          activeVersionId: existing && isFailed ? existing.frame.activeVersionId : versionId,
          versions: existing ? [newVersion, ...existing.frame.versions] : [newVersion],
          generationState: isFailed ? 'failed' : 'ready',
          failureReason: isFailed ? p.partialFailureError : undefined,
        },
      };
      newOrUpdatedShots.push(builtShot);
    }

    const combined = renumberShotsSequentially(
      [...untouchedShots, ...newOrUpdatedShots],
      project.scenes
    );

    const partialSuccessMessage =
      failedCount > 0
        ? `${newOrUpdatedShots.length - failedCount}/${newOrUpdatedShots.length} shots ready; ${failedCount} shot(s) failed and can be retried individually.`
        : undefined;

    return {
      project: {
        ...project,
        boardRevision: project.boardRevision + 1,
        updatedAt: nowIso,
        shots: combined,
        assets: nextAssets,
      },
      partialSuccessMessage,
    };
  }

  if (kind === 'generate_frame' || kind === 'regenerate_frame') {
    const data = envelope.data as GeneratedFrameOutput;
    const shot = project.shots.find((s) => s.id === (data.shotId || targetId));
    if (!shot || shot.status === 'locked') return { project };

    const nextVerNum =
      shot.frame.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
    const nextVersionId = `fv-${shot.id}-v${nextVerNum}-${Date.now().toString(36)}`;

    const nextVersion: FrameVersion = {
      id: nextVersionId,
      frameId: shot.frame.id,
      versionNumber: nextVerNum,
      assetId: data.assetId,
      promptVersion: envelope.promptVersion,
      modelName: envelope.modelId,
      createdAt: nowIso,
      createdBy: actorId,
      note: data.note,
    };

    const nextAssets = upsertAsset(
      project.assets,
      createGeneratedAsset(project.id, 'shot_frame', {
        assetId: data.assetId,
        label: data.assetLabel,
        publicPath: data.assetPublicPath,
        dataUrl: data.assetDataUrl,
      })
    );

    return {
      project: {
        ...project,
        boardRevision: project.boardRevision + 1,
        updatedAt: nowIso,
        assets: nextAssets,
        shots: project.shots.map((s) =>
          s.id === shot.id
            ? {
                ...s,
                affectedByReferenceChange: false,
                frame: {
                  ...s.frame,
                  activeVersionId: nextVersionId,
                  versions: [nextVersion, ...s.frame.versions],
                  generationState: 'ready',
                  failureReason: undefined,
                },
              }
            : s
        ),
      },
    };
  }

  if (kind === 'build_reference_sheet') {
    const data = envelope.data as BuildReferenceSheetOutput;
    let nextAssets = [...project.assets];

    for (const v of data.variations) {
      nextAssets = upsertAsset(
        nextAssets,
        createGeneratedAsset(
          project.id,
          data.entityType === 'character'
            ? 'character_ref'
            : data.entityType === 'location'
              ? 'location_ref'
              : 'prop_ref',
          {
            assetId: v.assetId,
            label: v.assetLabel,
            publicPath: v.assetPublicPath,
            dataUrl: v.assetDataUrl,
          }
        )
      );
    }

    const nextShots = markShotsAffectedByEntity(
      project.shots,
      data.entityType,
      data.entityId
    );

    if (data.entityType === 'character') {
      return {
        project: {
          ...project,
          updatedAt: nowIso,
          assets: nextAssets,
          shots: nextShots,
          characters: project.characters.map((ch) => {
            if (ch.id !== data.entityId || ch.approvalStatus === 'locked') return ch;
            const approvedIds = new Set(ch.references.filter((r) => r.approved).map((r) => r.id));
            const appended: CharacterReference[] = data.variations
              .filter((v) => !approvedIds.has(v.refId) && !ch.references.some((r) => r.id === v.refId))
              .map((v) => ({
                id: v.refId,
                characterId: ch.id,
                angle: v.angle,
                label: v.label,
                assetId: v.assetId,
                notes: v.notes,
                approved: false,
              }));
            return {
              ...ch,
              updatedAt: nowIso,
              references: [...ch.references, ...appended],
            };
          }),
        },
      };
    }

    if (data.entityType === 'location') {
      return {
        project: {
          ...project,
          updatedAt: nowIso,
          assets: nextAssets,
          shots: nextShots,
          locations: project.locations.map((loc) =>
            loc.id === data.entityId &&
            loc.approvalStatus !== 'locked' &&
            loc.approvalStatus !== 'approved'
              ? {
                  ...loc,
                  assetIds: Array.from(
                    new Set([...loc.assetIds, ...data.variations.map((v) => v.assetId)])
                  ),
                }
              : loc
          ),
        },
      };
    }

    return {
      project: {
        ...project,
        updatedAt: nowIso,
        assets: nextAssets,
        shots: nextShots,
        props: project.props.map((pr) =>
          pr.id === data.entityId &&
          pr.approvalStatus !== 'locked' &&
          pr.approvalStatus !== 'approved'
            ? {
                ...pr,
                assetId: data.variations[0]?.assetId ?? pr.assetId,
              }
            : pr
        ),
      },
    };
  }

  if (kind === 'summarize_scene') {
    const data = envelope.data as SummarizeSceneOutput;
    return {
      project: {
        ...project,
        updatedAt: nowIso,
        scenes: project.scenes.map((sc) =>
          sc.id === data.sceneId
            ? {
                ...sc,
                summary: data.summary,
                aiSummary: data.aiSummary,
                aiTags: data.aiTags,
              }
            : sc
        ),
      },
    };
  }

  if (kind === 'check_continuity') {
    const data = envelope.data as CheckContinuityOutput;
    return {
      project: {
        ...project,
        updatedAt: nowIso,
        scenes: project.scenes.map((sc) => {
          if (sc.id !== data.sceneId) return sc;
          const resolvedMap = new Map(
            sc.continuityWarnings.map((w) => [w.id, w.resolved])
          );
          const merged = [...sc.continuityWarnings];
          for (const w of data.warnings) {
            if (!merged.some((existing) => existing.id === w.id)) {
              merged.push({
                id: w.id,
                sceneId: w.sceneId,
                severity: w.severity,
                message: w.message,
                affectedShotIds: w.affectedShotIds,
                resolved: resolvedMap.get(w.id) ?? false,
              });
            }
          }
          return {
            ...sc,
            continuityWarnings: merged,
          };
        }),
      },
    };
  }

  return { project };
}
