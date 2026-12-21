import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { ApprovalStatus, Shot, StudioDatabase } from '../types/studio';
import { canApprove, canEditShots, canLock } from '../lib/permissions';
import { buildShotTimingMap, findShotAtTime } from '../lib/timecode';
import { renumberShotsSequentially } from '../lib/shotOrder';
import {
  acceptFrameVersionOnShot,
  addShotToProject,
  bulkUpdateShotDurationInProject,
  bulkUpdateShotStatusInProject,
  deleteShotsFromProject,
  moveShotToSceneInProject,
  renameSceneInProject,
  reorderShotsInProject,
} from '../lib/board/shotOperations';
import { createA15DemoDatabase } from '../data/a15BoardSeed';
import {
  applyShotMutationWithApprovalCheck,
  computeShotApprovalSignature,
} from '../lib/collaboration/reviewOperations';
import {
  appendAuditEntries,
  buildAuditEntry,
  createNotificationWithPrefs,
} from '../lib/collaboration/auditAndMembers';
import { useStudio } from './useStudio';
import {
  BoardControllerContext,
  type BoardControllerValue,
  type BoardSmartFilter,
  type InspectorSectionKey,
  type SelectionMode,
  type ShuttleRate,
} from './useBoardController';

export const BoardControllerProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { activeProject, currentUser, updateDb } = useStudio();

  const shots = useMemo(() => {
    const raw = activeProject?.shots ?? [];
    return [...raw].sort((a, b) => a.order - b.order);
  }, [activeProject?.shots]);

  const timing = useMemo(() => buildShotTimingMap(shots), [shots]);

  const [selectedShotId, setSelectedShotId] = useState<string | null>(
    () => shots[0]?.id ?? null
  );
  const [selectedShotIds, setSelectedShotIds] = useState<string[]>(() =>
    shots[0]?.id ? [shots[0].id] : []
  );
  const [activeSceneFilter, setActiveSceneFilter] = useState<string>('all');
  const [smartFilter, setSmartFilter] = useState<BoardSmartFilter>('all');
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [shuttleRate, setShuttleRate] = useState<ShuttleRate>(0);
  const [inSec, setInSec] = useState<number | null>(null);
  const [outSec, setOutSec] = useState<number | null>(null);

  const resolvedSelectedShotId = useMemo(() => {
    if (selectedShotId && shots.some((s) => s.id === selectedShotId)) {
      return selectedShotId;
    }
    return shots[0]?.id ?? null;
  }, [selectedShotId, shots]);

  const resolvedSelectedShotIds = useMemo(() => {
    const valid = selectedShotIds.filter((id) => shots.some((s) => s.id === id));
    if (valid.length > 0) return valid;
    return resolvedSelectedShotId ? [resolvedSelectedShotId] : [];
  }, [selectedShotIds, shots, resolvedSelectedShotId]);

  const selectedShot = useMemo(
    () => shots.find((s) => s.id === resolvedSelectedShotId) ?? null,
    [shots, resolvedSelectedShotId]
  );

  useEffect(() => {
    if (!isPlaying || timing.totalSec <= 0) return;
    let rafId = 0;
    let lastTs = performance.now();
    const rate = shuttleRate === 0 ? 1 : shuttleRate;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000) * rate;
      lastTs = now;

      setPlayheadSec((prev) => {
        const loopStart = inSec ?? 0;
        const loopEnd = outSec ?? timing.totalSec;
        let next = prev + dt;
        if (next >= loopEnd) {
          next = loopStart;
        } else if (next < loopStart) {
          next = Math.max(loopStart, loopEnd - 0.04);
        }
        const matched = findShotAtTime(timing.entries, next);
        if (matched) {
          setSelectedShotId((cur) => (cur === matched.shotId ? cur : matched.shotId));
        }
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, shuttleRate, timing, inSec, outSec]);

  const selectShot = useCallback(
    (shotId: string, syncPlayhead = true) => {
      setSelectedShotId(shotId);
      setSelectedShotIds([shotId]);
      if (syncPlayhead) {
        const entry = timing.byShotId.get(shotId);
        if (entry) {
          setPlayheadSec(entry.startSec);
        }
      }
    },
    [timing.byShotId]
  );

  const toggleShotSelection = useCallback(
    (shotId: string, mode: SelectionMode, visibleOrderIds?: string[]) => {
      if (mode === 'single') {
        selectShot(shotId, true);
        return;
      }
      if (mode === 'toggle') {
        setSelectedShotId(shotId);
        setSelectedShotIds((prev) => {
          const exists = prev.includes(shotId);
          if (exists) {
            const next = prev.filter((id) => id !== shotId);
            return next.length > 0 ? next : [shotId];
          }
          return [...prev, shotId];
        });
        return;
      }
      // Range selection (Shift+Click)
      const order = visibleOrderIds && visibleOrderIds.length > 0
        ? visibleOrderIds
        : shots.map((s) => s.id);
      const anchor = resolvedSelectedShotId ?? order[0];
      const startIdx = anchor ? order.indexOf(anchor) : -1;
      const endIdx = order.indexOf(shotId);
      if (startIdx < 0 || endIdx < 0) {
        selectShot(shotId, true);
        return;
      }
      const lo = Math.min(startIdx, endIdx);
      const hi = Math.max(startIdx, endIdx);
      const slice = order.slice(lo, hi + 1);
      setSelectedShotId(shotId);
      setSelectedShotIds(slice);
    },
    [selectShot, shots, resolvedSelectedShotId]
  );

  const clearShotSelection = useCallback(() => {
    setSelectedShotIds(resolvedSelectedShotId ? [resolvedSelectedShotId] : []);
  }, [resolvedSelectedShotId]);

  const seekToSec = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(timing.totalSec, sec));
      setPlayheadSec(clamped);
      const matched = findShotAtTime(timing.entries, clamped);
      if (matched) {
        setSelectedShotId(matched.shotId);
      }
    },
    [timing]
  );

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      setShuttleRate(next ? 1 : 0);
      return next;
    });
  }, []);

  const shuttleReverse = useCallback(() => {
    setIsPlaying(true);
    setShuttleRate((prev) => (prev === -1 ? -2 : -1));
  }, []);

  const shuttlePause = useCallback(() => {
    setIsPlaying(false);
    setShuttleRate(0);
  }, []);

  const shuttleForward = useCallback(() => {
    setIsPlaying(true);
    setShuttleRate((prev) => (prev === 1 ? 2 : 1));
  }, []);

  const markIn = useCallback(() => {
    setInSec(Number(playheadSec.toFixed(2)));
  }, [playheadSec]);

  const markOut = useCallback(() => {
    setOutSec(Number(playheadSec.toFixed(2)));
  }, [playheadSec]);

  const clearMarks = useCallback(() => {
    setInSec(null);
    setOutSec(null);
  }, []);

  const stepShot = useCallback(
    (delta: -1 | 1) => {
      if (shots.length === 0) return;
      const idx = shots.findIndex((s) => s.id === resolvedSelectedShotId);
      const nextIdx =
        idx < 0
          ? 0
          : Math.max(0, Math.min(shots.length - 1, idx + delta));
      const target = shots[nextIdx];
      if (target) selectShot(target.id, true);
    },
    [shots, resolvedSelectedShotId, selectShot]
  );

  const stepScene = useCallback(
    (delta: -1 | 1) => {
      const scenes = activeProject?.scenes ?? [];
      if (scenes.length === 0) return;
      const currentSceneId =
        activeSceneFilter !== 'all'
          ? activeSceneFilter
          : selectedShot?.sceneId ?? scenes[0]!.id;
      const idx = scenes.findIndex((sc) => sc.id === currentSceneId);
      const nextIdx = Math.max(0, Math.min(scenes.length - 1, (idx < 0 ? 0 : idx) + delta));
      const nextScene = scenes[nextIdx];
      if (nextScene) {
        setActiveSceneFilter(nextScene.id);
        const firstShot = shots.find((s) => s.sceneId === nextScene.id);
        if (firstShot) selectShot(firstShot.id, true);
      }
    },
    [activeProject?.scenes, activeSceneFilter, selectedShot?.sceneId, shots, selectShot]
  );

  const jumpToEdge = useCallback(
    (edge: 'start' | 'end') => {
      setIsPlaying(false);
      setShuttleRate(0);
      if (edge === 'start') {
        seekToSec(0);
      } else {
        const last = shots[shots.length - 1];
        if (last) {
          const entry = timing.byShotId.get(last.id);
          seekToSec(entry ? entry.startSec : timing.totalSec);
        }
      }
    },
    [shots, timing, seekToSec]
  );

  const updateShot = useCallback(
    (shotId: string, updater: (shot: Shot) => Shot) => {
      if (!activeProject || !canEditShots(currentUser.role)) return;
      updateDb((prev) => {
        let invalidatedShot: Shot | null = null;
        let invalidatedReason: string | undefined;

        let nextDb: StudioDatabase = {
          ...prev,
          projects: prev.projects.map((p) => {
            if (p.id !== activeProject.id) return p;
            const target = p.shots.find((s) => s.id === shotId);
            if (!target || target.status === 'locked') return p;
            const checked = applyShotMutationWithApprovalCheck(target, updater);
            if (checked.invalidated) {
              invalidatedShot = checked.shot;
              invalidatedReason = checked.reason;
            }
            return {
              ...p,
              updatedAt: new Date().toISOString(),
              shots: p.shots.map((s) => (s.id === shotId ? checked.shot : s)),
              approvals: checked.invalidated
                ? [
                    {
                      id: `appr-inv-${Date.now().toString(36)}`,
                      projectId: p.id,
                      targetType: 'shot' as const,
                      targetId: shotId,
                      status: 'in_review' as const,
                      decision: 'invalidated' as const,
                      reason: checked.reason,
                      actorId: currentUser.id,
                      note: checked.reason ?? 'Approval invalidated after shot edit',
                      createdAt: new Date().toISOString(),
                    },
                    ...p.approvals,
                  ]
                : p.approvals,
            };
          }),
        };

        if (invalidatedShot) {
          const inv = invalidatedShot as Shot;
          nextDb = createNotificationWithPrefs(nextDb, {
            projectId: activeProject.id,
            category: 'approval_request',
            title: `Approval invalidated for Shot ${inv.shotCode}`,
            detail: invalidatedReason ?? 'Shot fields changed after approval.',
            routeHash: `#/projects/${activeProject.id}/review?shot=${encodeURIComponent(inv.id)}`,
          });
          const audit = buildAuditEntry({
            db: nextDb,
            projectId: activeProject.id,
            actor: currentUser,
            category: 'approval',
            action: 'invalidated shot approval on edit',
            entityType: 'shot',
            entityId: inv.id,
            entityLabel: `Shot ${inv.shotCode}`,
            beforeSummary: 'approved',
            afterSummary: `in_review (${invalidatedReason ?? 'specs modified'})`,
          });
          nextDb = appendAuditEntries(nextDb, [audit]);
        }
        return nextDb;
      });
    },
    [activeProject, currentUser, updateDb]
  );

  const resetShotSection = useCallback(
    (shotId: string, section: InspectorSectionKey) => {
      if (!activeProject || !canEditShots(currentUser.role)) return;
      const seedDb = createA15DemoDatabase();
      const seedProject = seedDb.projects.find((p) => p.id === activeProject.id);
      const seedShot = seedProject?.shots.find((s) => s.id === shotId);
      if (!seedShot) return;

      updateShot(shotId, (s) => {
        switch (section) {
          case 'shot':
            return {
              ...s,
              type: seedShot.type,
              duration: seedShot.duration,
              pacingScore: seedShot.pacingScore,
              needsDirectorReview: seedShot.needsDirectorReview,
              reviewReason: seedShot.reviewReason,
            };
          case 'camera':
            return {
              ...s,
              lens: seedShot.lens,
              aperture: seedShot.aperture,
              movement: seedShot.movement,
              cameraNote: seedShot.cameraNote,
            };
          case 'story':
            return {
              ...s,
              compositionBlocking: seedShot.compositionBlocking,
              performanceNote: seedShot.performanceNote,
              dialogue: seedShot.dialogue,
            };
          case 'lighting':
            return {
              ...s,
              lightingNote: seedShot.lightingNote,
            };
          case 'continuity':
            return {
              ...s,
              needsDirectorReview: seedShot.needsDirectorReview,
              reviewReason: seedShot.reviewReason,
              aiRationale: seedShot.aiRationale,
            };
        }
      });
    },
    [activeProject, currentUser.role, updateShot]
  );

  const setShotStatus = useCallback(
    (shotId: string, status: ApprovalStatus) => {
      if (!activeProject) return;
      if (status === 'locked' && !canLock(currentUser.role)) return;
      if (
        (status === 'approved' || status === 'in_review') &&
        !canApprove(currentUser.role) &&
        !canEditShots(currentUser.role)
      ) {
        return;
      }
      if (status === 'draft' && !canEditShots(currentUser.role)) return;

      updateDb((prev) => {
        const proj = prev.projects.find((p) => p.id === activeProject.id);
        const cur = proj?.shots.find((s) => s.id === shotId);
        if (!proj || !cur) return prev;
        if (cur.status === 'locked' && !canLock(currentUser.role)) return prev;

        let nextDb: StudioDatabase = {
          ...prev,
          projects: prev.projects.map((p) =>
            p.id !== activeProject.id
              ? p
              : {
                  ...p,
                  updatedAt: new Date().toISOString(),
                  shots: p.shots.map((s) =>
                    s.id === shotId
                      ? {
                          ...s,
                          status,
                          approvalInvalidatedReason:
                            status === 'approved' || status === 'locked'
                              ? undefined
                              : s.approvalInvalidatedReason,
                          lastApprovedSignature:
                            status === 'approved' || status === 'locked'
                              ? computeShotApprovalSignature(s)
                              : s.lastApprovedSignature,
                        }
                      : s
                  ),
                  approvals: [
                    {
                      id: `appr-bd-${Date.now().toString(36)}`,
                      projectId: p.id,
                      targetType: 'shot' as const,
                      targetId: shotId,
                      status,
                      decision:
                        status === 'locked'
                          ? ('lock' as const)
                          : status === 'approved'
                            ? ('approve' as const)
                            : ('submit_review' as const),
                      actorId: currentUser.id,
                      note: `Board status updated to ${status}`,
                      createdAt: new Date().toISOString(),
                    },
                    ...p.approvals,
                  ],
                }
          ),
        };

        const audit = buildAuditEntry({
          db: nextDb,
          projectId: activeProject.id,
          actor: currentUser,
          category: 'approval',
          action: `set shot status to ${status}`,
          entityType: 'shot',
          entityId: cur.id,
          entityLabel: `Shot ${cur.shotCode}`,
          beforeSummary: cur.status,
          afterSummary: status,
        });
        nextDb = appendAuditEntries(nextDb, [audit]);
        return nextDb;
      });
    },
    [activeProject, currentUser, updateDb]
  );

  const toggleShotNeedsReview = useCallback(
    (shotId: string) => {
      if (!activeProject || (!canEditShots(currentUser.role) && !canApprove(currentUser.role))) {
        return;
      }
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id !== activeProject.id
            ? p
            : {
                ...p,
                shots: p.shots.map((s) =>
                  s.id === shotId
                    ? { ...s, needsDirectorReview: !s.needsDirectorReview }
                    : s
                ),
              }
        ),
      }));
    },
    [activeProject, currentUser.role, updateDb]
  );

  const duplicateShot = useCallback(
    (shotId: string) => {
      if (!activeProject || !canEditShots(currentUser.role)) return;
      const source = shots.find((s) => s.id === shotId);
      if (!source) return;
      const newId = `shot-dup-${Date.now().toString(36)}`;
      const nextShot: Shot = {
        ...source,
        id: newId,
        order: source.order + 0.5,
        status: 'draft',
        frame: {
          ...source.frame,
          id: `frame-${newId}`,
          shotId: newId,
        },
      };

      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => {
          if (p.id !== activeProject.id) return p;
          return {
            ...p,
            updatedAt: new Date().toISOString(),
            shots: renumberShotsSequentially([...p.shots, nextShot], p.scenes),
          };
        }),
      }));
      setSelectedShotId(newId);
    },
    [activeProject, currentUser.role, shots, updateDb]
  );

  const addShot = useCallback(
    (sceneId: string, afterShotId?: string): string | null => {
      if (!activeProject || !canEditShots(currentUser.role)) return null;
      const preview = addShotToProject(activeProject, sceneId, afterShotId);
      if (!preview.newShotId) return null;
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id ? addShotToProject(p, sceneId, afterShotId).project : p
        ),
      }));
      setSelectedShotId(preview.newShotId);
      setSelectedShotIds([preview.newShotId]);
      return preview.newShotId;
    },
    [activeProject, currentUser.role, updateDb]
  );

  const deleteShot = useCallback(
    (shotId: string) => {
      if (!activeProject || !canEditShots(currentUser.role)) return;
      const target = shots.find((s) => s.id === shotId);
      if (!target || target.status === 'locked') return;

      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id ? deleteShotsFromProject(p, [shotId]) : p
        ),
      }));
      setSelectedShotIds((prev) => prev.filter((id) => id !== shotId));
    },
    [activeProject, currentUser.role, shots, updateDb]
  );

  const reorderShots = useCallback(
    (draggedShotIds: string[], targetShotId: string | null, targetSceneId?: string) => {
      if (!activeProject || !canEditShots(currentUser.role) || draggedShotIds.length === 0) return;
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id
            ? reorderShotsInProject(p, draggedShotIds, targetShotId, targetSceneId)
            : p
        ),
      }));
    },
    [activeProject, currentUser.role, updateDb]
  );

  const moveShotToScene = useCallback(
    (shotId: string, targetSceneId: string) => {
      if (!activeProject || !canEditShots(currentUser.role)) return;
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id ? moveShotToSceneInProject(p, shotId, targetSceneId) : p
        ),
      }));
    },
    [activeProject, currentUser.role, updateDb]
  );

  const renameScene = useCallback(
    (sceneId: string, newName: string) => {
      if (!activeProject || !canEditShots(currentUser.role)) return;
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id ? renameSceneInProject(p, sceneId, newName) : p
        ),
      }));
    },
    [activeProject, currentUser.role, updateDb]
  );

  const bulkSetStatus = useCallback(
    (shotIds: string[], status: ApprovalStatus) => {
      if (!activeProject || shotIds.length === 0) return;
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id
            ? bulkUpdateShotStatusInProject(p, shotIds, status, currentUser.role)
            : p
        ),
      }));
    },
    [activeProject, currentUser.role, updateDb]
  );

  const bulkSetDuration = useCallback(
    (shotIds: string[], duration: number) => {
      if (!activeProject || shotIds.length === 0) return;
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id
            ? bulkUpdateShotDurationInProject(p, shotIds, duration, currentUser.role)
            : p
        ),
      }));
    },
    [activeProject, currentUser.role, updateDb]
  );

  const bulkDeleteShots = useCallback(
    (shotIds: string[]) => {
      if (!activeProject || !canEditShots(currentUser.role) || shotIds.length === 0) return;
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id ? deleteShotsFromProject(p, shotIds) : p
        ),
      }));
      setSelectedShotIds((prev) => prev.filter((id) => !shotIds.includes(id)));
    },
    [activeProject, currentUser.role, updateDb]
  );

  const acceptFrameVersion = useCallback(
    (
      shotId: string,
      versionId: string,
      forceOverwriteApproved = false
    ): { changed: boolean; reason?: string } => {
      if (!activeProject || (!canEditShots(currentUser.role) && !canApprove(currentUser.role))) {
        return { changed: false, reason: 'Your role cannot modify shot frames.' };
      }
      const target = shots.find((s) => s.id === shotId);
      if (!target) return { changed: false, reason: 'Shot not found.' };
      const check = acceptFrameVersionOnShot(target, versionId, forceOverwriteApproved);
      if (!check.changed) return { changed: false, reason: check.reason };

      updateDb((prev) => {
        const wasApproved = target.status === 'approved';
        const invReason = 'Active frame version replaced after approval.';
        let nextDb: StudioDatabase = {
          ...prev,
          projects: prev.projects.map((p) =>
            p.id !== activeProject.id
              ? p
              : {
                  ...p,
                  updatedAt: new Date().toISOString(),
                  shots: p.shots.map((s) => {
                    if (s.id !== shotId) return s;
                    const res = acceptFrameVersionOnShot(s, versionId, forceOverwriteApproved).shot;
                    return wasApproved
                      ? {
                          ...res,
                          status: 'in_review',
                          needsDirectorReview: true,
                          reviewReason: invReason,
                          approvalInvalidatedReason: invReason,
                        }
                      : res;
                  }),
                  approvals: wasApproved
                    ? [
                        {
                          id: `appr-frm-${Date.now().toString(36)}`,
                          projectId: p.id,
                          targetType: 'shot' as const,
                          targetId: shotId,
                          status: 'in_review' as const,
                          decision: 'invalidated' as const,
                          reason: invReason,
                          actorId: currentUser.id,
                          note: invReason,
                          createdAt: new Date().toISOString(),
                        },
                        ...p.approvals,
                      ]
                    : p.approvals,
                }
          ),
        };

        if (wasApproved) {
          nextDb = createNotificationWithPrefs(nextDb, {
            projectId: activeProject.id,
            category: 'approval_request',
            title: `Approval invalidated for Shot ${target.shotCode}`,
            detail: invReason,
            routeHash: `#/projects/${activeProject.id}/review?shot=${encodeURIComponent(target.id)}`,
          });
        }
        const audit = buildAuditEntry({
          db: nextDb,
          projectId: activeProject.id,
          actor: currentUser,
          category: 'edit',
          action: wasApproved
            ? 'replaced frame version (invalidated approval)'
            : 'switched active frame version',
          entityType: 'shot',
          entityId: target.id,
          entityLabel: `Shot ${target.shotCode}`,
          beforeSummary: target.frame.activeVersionId,
          afterSummary: versionId,
        });
        nextDb = appendAuditEntries(nextDb, [audit]);
        return nextDb;
      });
      return { changed: true };
    },
    [activeProject, currentUser, shots, updateDb]
  );

  const value: BoardControllerValue = {
    shots,
    selectedShotId: resolvedSelectedShotId,
    selectedShotIds: resolvedSelectedShotIds,
    selectedShot,
    activeSceneFilter,
    smartFilter,
    playheadSec,
    totalDurationSec: timing.totalSec,
    isPlaying,
    shuttleRate,
    inSec,
    outSec,
    selectShot,
    toggleShotSelection,
    clearShotSelection,
    setActiveSceneFilter,
    setSmartFilter,
    seekToSec,
    togglePlay,
    shuttleReverse,
    shuttlePause,
    shuttleForward,
    markIn,
    markOut,
    clearMarks,
    stepShot,
    stepScene,
    jumpToEdge,
    addShot,
    duplicateShot,
    updateShot,
    resetShotSection,
    setShotStatus,
    toggleShotNeedsReview,
    deleteShot,
    reorderShots,
    moveShotToScene,
    renameScene,
    bulkSetStatus,
    bulkSetDuration,
    bulkDeleteShots,
    acceptFrameVersion,
  };

  return (
    <BoardControllerContext.Provider value={value}>
      {children}
    </BoardControllerContext.Provider>
  );
};
