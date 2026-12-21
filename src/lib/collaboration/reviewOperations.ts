import { canApprove, canComment, canEditShots, canLock } from '../permissions';
import type {
  Approval,
  ApprovalStatus,
  Comment,
  FrameAnnotation,
  Project,
  Role,
  Shot,
  StudioDatabase,
  WorkspaceMember,
} from '../../types/studio';
import {
  appendAuditEntries,
  buildAuditEntry,
  createNotificationWithPrefs,
} from './auditAndMembers';

export type ReviewSmartCollectionId =
  | 'all'
  | 'needs_review'
  | 'my_mentions'
  | 'approved'
  | 'changes_requested'
  | 'affected_by_ref'
  | 'failed_frames';

export const ALLOWED_REACTION_EMOJIS = ['👍', '🎯', '🔥'] as const;

export function getCollaboratorHandle(member: WorkspaceMember): string {
  const local = member.email.split('@')[0] ?? member.name;
  return local.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function extractMentionedMemberIds(
  body: string,
  members: WorkspaceMember[]
): string[] {
  const found = new Set<string>();
  const tokenMatches = body.match(/@([a-zA-Z0-9._-]+)/g) ?? [];
  for (const raw of tokenMatches) {
    const token = raw.slice(1).toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const m of members) {
      const handle = getCollaboratorHandle(m);
      const compactName = m.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const firstName = (m.name.split(/\s+/)[0] ?? '').toLowerCase();
      if (handle === token || compactName === token || firstName === token) {
        found.add(m.id);
      }
    }
  }
  return Array.from(found);
}

export function computeShotApprovalSignature(shot: Shot): string {
  return [
    shot.frame.activeVersionId,
    shot.type,
    shot.lens,
    shot.aperture,
    shot.movement,
    shot.duration,
    shot.dialogue,
    shot.cameraNote,
    shot.characterIds.join(','),
    shot.propIds.join(','),
    shot.locationId ?? '',
  ].join('|');
}

export function applyShotMutationWithApprovalCheck(
  shot: Shot,
  updater: (prev: Shot) => Shot
): { shot: Shot; invalidated: boolean; reason?: string } {
  if (shot.status === 'locked') {
    return { shot, invalidated: false };
  }
  const prevSig = computeShotApprovalSignature(shot);
  const mutated = updater(shot);
  const nextSig = computeShotApprovalSignature(mutated);

  if (shot.status === 'approved' && prevSig !== nextSig) {
    const reason = 'Shot frame or key camera/story specs changed after approval.';
    return {
      invalidated: true,
      reason,
      shot: {
        ...mutated,
        status: 'in_review',
        needsDirectorReview: true,
        reviewReason: reason,
        approvalInvalidatedReason: reason,
      },
    };
  }

  return { shot: mutated, invalidated: false };
}

export function addReviewComment(
  db: StudioDatabase,
  params: {
    projectId: string;
    targetType: Comment['targetType'];
    targetId: string;
    targetLabel: string;
    body: string;
    author: WorkspaceMember;
    timestampSec?: number;
    annotation?: FrameAnnotation;
    parentId?: string;
    bypassRoleCheck?: boolean; // Used only by simulated comment-enabled share links
  }
): { ok: boolean; db: StudioDatabase; comment?: Comment; error?: string } {
  if (!params.bypassRoleCheck && !canComment(params.author.role)) {
    return {
      ok: false,
      db,
      error: `${params.author.role} role cannot post comments.`,
    };
  }
  const cleanBody = params.body.trim();
  if (!cleanBody) {
    return { ok: false, db, error: 'Comment body cannot be empty.' };
  }

  const project = db.projects.find((p) => p.id === params.projectId);
  if (!project) return { ok: false, db, error: 'Project not found.' };

  const mentions = extractMentionedMemberIds(cleanBody, db.workspace.members);
  const created: Comment = {
    id: `cmt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    projectId: params.projectId,
    targetType: params.targetType,
    targetId: params.targetId,
    authorId: params.author.id,
    body: cleanBody,
    mentions,
    timestampSec: params.timestampSec,
    annotation: params.annotation,
    parentId: params.parentId,
    resolved: false,
    reactions: {},
    readBy: [params.author.id],
    createdAt: new Date().toISOString(),
  };

  let nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id === params.projectId
        ? {
            ...p,
            comments: [created, ...p.comments],
            activities: [
              {
                id: `act-${Date.now().toString(36)}`,
                projectId: params.projectId,
                actorId: params.author.id,
                action: params.parentId ? 'replied in review' : 'commented on',
                targetLabel: params.targetLabel,
                createdAt: new Date().toISOString(),
              },
              ...p.activities,
            ],
          }
        : p
    ),
  };

  const routeHash =
    params.targetType === 'shot'
      ? `#/projects/${params.projectId}/review?shot=${encodeURIComponent(params.targetId)}`
      : `#/projects/${params.projectId}/review`;

  for (const mentionedId of mentions) {
    if (mentionedId !== params.author.id) {
      nextDb = createNotificationWithPrefs(nextDb, {
        projectId: params.projectId,
        category: 'mention',
        recipientMemberId: mentionedId,
        title: `${params.author.name} mentioned you on ${params.targetLabel}`,
        detail: cleanBody.slice(0, 110),
        routeHash,
      });
    }
  }

  if (params.parentId) {
    const parent = project.comments.find((c) => c.id === params.parentId);
    if (
      parent &&
      parent.authorId !== params.author.id &&
      !mentions.includes(parent.authorId)
    ) {
      nextDb = createNotificationWithPrefs(nextDb, {
        projectId: params.projectId,
        category: 'reply',
        recipientMemberId: parent.authorId,
        title: `${params.author.name} replied to your note on ${params.targetLabel}`,
        detail: cleanBody.slice(0, 110),
        routeHash,
      });
    }
  }

  const audit = buildAuditEntry({
    db: nextDb,
    projectId: params.projectId,
    actor: params.author,
    category: 'comment',
    action: params.parentId ? 'replied to review thread' : 'posted review comment',
    entityType: params.targetType,
    entityId: params.targetId,
    entityLabel: params.targetLabel,
    beforeSummary: 'None',
    afterSummary: `${cleanBody.slice(0, 80)}${params.annotation ? ` [+${params.annotation.kind} annotation]` : ''}`,
  });
  nextDb = appendAuditEntries(nextDb, [audit]);

  return { ok: true, db: nextDb, comment: created };
}

export function canEditOrDeleteComment(
  comment: Comment,
  actorId: string,
  actorRole: Role,
  mode: 'edit' | 'delete'
): boolean {
  if (!canComment(actorRole)) return false;
  if (comment.authorId === actorId) return true;
  if (mode === 'delete' && (actorRole === 'Owner' || actorRole === 'Producer')) {
    return true;
  }
  return false;
}

export function editReviewComment(
  db: StudioDatabase,
  projectId: string,
  commentId: string,
  newBody: string,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; error?: string } {
  const project = db.projects.find((p) => p.id === projectId);
  const existing = project?.comments.find((c) => c.id === commentId);
  if (!existing) return { ok: false, db, error: 'Comment not found.' };
  if (!canEditOrDeleteComment(existing, actor.id, actor.role, 'edit')) {
    return {
      ok: false,
      db,
      error: 'Only the comment author (with comment permission) can edit this comment.',
    };
  }
  const clean = newBody.trim();
  if (!clean) return { ok: false, db, error: 'Comment cannot be empty.' };

  const mentions = extractMentionedMemberIds(clean, db.workspace.members);
  let nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            comments: p.comments.map((c) =>
              c.id === commentId
                ? { ...c, body: clean, mentions, editedAt: new Date().toISOString() }
                : c
            ),
          }
        : p
    ),
  };

  const audit = buildAuditEntry({
    db: nextDb,
    projectId,
    actor,
    category: 'comment',
    action: 'edited review comment',
    entityType: 'comment',
    entityId: commentId,
    entityLabel: existing.targetId,
    beforeSummary: existing.body.slice(0, 80),
    afterSummary: clean.slice(0, 80),
  });
  nextDb = appendAuditEntries(nextDb, [audit]);

  return { ok: true, db: nextDb };
}

export function deleteReviewComment(
  db: StudioDatabase,
  projectId: string,
  commentId: string,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; error?: string } {
  const project = db.projects.find((p) => p.id === projectId);
  const existing = project?.comments.find((c) => c.id === commentId);
  if (!existing) return { ok: false, db, error: 'Comment not found.' };
  if (!canEditOrDeleteComment(existing, actor.id, actor.role, 'delete')) {
    return {
      ok: false,
      db,
      error: 'You can only delete your own comments (Owner/Producer may moderate).',
    };
  }

  let nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            comments: p.comments.filter(
              (c) => c.id !== commentId && c.parentId !== commentId
            ),
          }
        : p
    ),
  };

  const audit = buildAuditEntry({
    db: nextDb,
    projectId,
    actor,
    category: 'comment',
    action: 'deleted review comment',
    entityType: 'comment',
    entityId: commentId,
    entityLabel: existing.targetId,
    beforeSummary: existing.body.slice(0, 80),
    afterSummary: 'Deleted',
  });
  nextDb = appendAuditEntries(nextDb, [audit]);

  return { ok: true, db: nextDb };
}

export function toggleCommentResolved(
  db: StudioDatabase,
  projectId: string,
  commentId: string,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; error?: string } {
  if (!canComment(actor.role) && !canApprove(actor.role)) {
    return { ok: false, db, error: `${actor.role} role cannot resolve comments.` };
  }
  const project = db.projects.find((p) => p.id === projectId);
  const existing = project?.comments.find((c) => c.id === commentId);
  if (!existing) return { ok: false, db, error: 'Comment not found.' };

  const nextResolved = !existing.resolved;
  let nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            comments: p.comments.map((c) =>
              c.id === commentId ? { ...c, resolved: nextResolved } : c
            ),
          }
        : p
    ),
  };

  const audit = buildAuditEntry({
    db: nextDb,
    projectId,
    actor,
    category: 'comment',
    action: nextResolved ? 'resolved comment thread' : 'reopened comment thread',
    entityType: 'comment',
    entityId: commentId,
    entityLabel: existing.body.slice(0, 40),
    beforeSummary: existing.resolved ? 'Resolved' : 'Open',
    afterSummary: nextResolved ? 'Resolved' : 'Open',
  });
  nextDb = appendAuditEntries(nextDb, [audit]);

  return { ok: true, db: nextDb };
}

export function toggleCommentReaction(
  db: StudioDatabase,
  projectId: string,
  commentId: string,
  emoji: string,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase } {
  if (!canComment(actor.role)) return { ok: false, db };
  const nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id !== projectId
        ? p
        : {
            ...p,
            comments: p.comments.map((c) => {
              if (c.id !== commentId) return c;
              const currentMap = { ...(c.reactions ?? {}) };
              const list = currentMap[emoji] ?? [];
              const hasReacted = list.includes(actor.id);
              const nextList = hasReacted
                ? list.filter((id) => id !== actor.id)
                : [...list, actor.id];
              if (nextList.length === 0) {
                delete currentMap[emoji];
              } else {
                currentMap[emoji] = nextList;
              }
              return { ...c, reactions: currentMap };
            }),
          }
    ),
  };
  return { ok: true, db: nextDb };
}

export function isCommentUnreadForUser(comment: Comment, userId: string): boolean {
  if (comment.authorId === userId) return false;
  if (!comment.readBy) return true;
  return !comment.readBy.includes(userId);
}

export function markShotCommentsRead(
  db: StudioDatabase,
  projectId: string,
  shotId: string,
  userId: string
): StudioDatabase {
  let changed = false;
  const nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) => {
      if (p.id !== projectId) return p;
      const nextComments = p.comments.map((c) => {
        if (c.targetId !== shotId && c.targetType !== 'animatic') return c;
        if (!isCommentUnreadForUser(c, userId)) return c;
        changed = true;
        return {
          ...c,
          readBy: [...(c.readBy ?? []), userId],
        };
      });
      return changed ? { ...p, comments: nextComments } : p;
    }),
  };
  return changed ? nextDb : db;
}

export type ShotApprovalDecision =
  | 'submit_review'
  | 'approve'
  | 'request_changes'
  | 'lock'
  | 'unlock';

export function getRequiredReviewerRoles(decision: ShotApprovalDecision): Role[] {
  switch (decision) {
    case 'submit_review':
      return ['Owner', 'Director', 'Cinematographer', 'Producer'];
    case 'approve':
    case 'request_changes':
      return ['Owner', 'Director', 'Producer', 'Reviewer'];
    case 'lock':
    case 'unlock':
      return ['Owner', 'Director', 'Producer'];
  }
}

export function applyShotApprovalDecision(
  db: StudioDatabase,
  projectId: string,
  shotId: string,
  decision: ShotApprovalDecision,
  reason: string,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; error?: string } {
  const project = db.projects.find((p) => p.id === projectId);
  const shot = project?.shots.find((s) => s.id === shotId);
  if (!project || !shot) {
    return { ok: false, db, error: 'Shot not found.' };
  }

  if (decision === 'lock' || decision === 'unlock') {
    if (!canLock(actor.role)) {
      return { ok: false, db, error: `${actor.role} role cannot lock or unlock shots.` };
    }
  } else if (decision === 'submit_review') {
    if (!canEditShots(actor.role) && !canApprove(actor.role)) {
      return { ok: false, db, error: `${actor.role} role cannot submit shots for review.` };
    }
  } else if (!canApprove(actor.role)) {
    return { ok: false, db, error: `${actor.role} role cannot approve or request changes.` };
  }

  if (shot.status === 'locked' && decision !== 'unlock' && decision !== 'lock') {
    return {
      ok: false,
      db,
      error: 'Shot is LOCKED. Unlock it before changing approval status.',
    };
  }

  const cleanReason = reason.trim();
  if (decision === 'request_changes' && !cleanReason) {
    return {
      ok: false,
      db,
      error: 'Please enter a brief reason when requesting changes.',
    };
  }

  const prevStatus = shot.status;
  const nextStatus: ApprovalStatus =
    decision === 'submit_review' || decision === 'request_changes' || decision === 'unlock'
      ? 'in_review'
      : decision === 'approve'
        ? 'approved'
        : 'locked';

  const requiredRoles = getRequiredReviewerRoles(decision);
  const approvalNote =
    decision === 'request_changes'
      ? `Changes requested: ${cleanReason}`
      : decision === 'approve'
        ? cleanReason || 'Approved in Review'
        : decision === 'lock'
          ? cleanReason || 'Locked for production handoff'
          : decision === 'unlock'
            ? cleanReason || 'Unlocked to In Review'
            : cleanReason || 'Submitted for director review';

  const approvalEntry: Approval = {
    id: `appr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    projectId,
    targetType: 'shot',
    targetId: shot.id,
    status: nextStatus,
    decision,
    requiredRoles,
    reason: cleanReason || undefined,
    actorId: actor.id,
    note: approvalNote,
    createdAt: new Date().toISOString(),
  };

  let nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id !== projectId
        ? p
        : {
            ...p,
            updatedAt: new Date().toISOString(),
            shots: p.shots.map((sh) => {
              if (sh.id !== shot.id) return sh;
              if (decision === 'approve') {
                return {
                  ...sh,
                  status: 'approved',
                  needsDirectorReview: false,
                  reviewReason: undefined,
                  approvalInvalidatedReason: undefined,
                  lastApprovedSignature: computeShotApprovalSignature(sh),
                };
              }
              if (decision === 'request_changes') {
                return {
                  ...sh,
                  status: 'in_review',
                  needsDirectorReview: true,
                  reviewReason: cleanReason,
                  approvalInvalidatedReason: undefined,
                };
              }
              if (decision === 'submit_review') {
                return {
                  ...sh,
                  status: 'in_review',
                  needsDirectorReview: true,
                  reviewReason: cleanReason || sh.reviewReason || 'Ready for review',
                };
              }
              if (decision === 'lock') {
                return {
                  ...sh,
                  status: 'locked',
                  needsDirectorReview: false,
                  approvalInvalidatedReason: undefined,
                  lastApprovedSignature: computeShotApprovalSignature(sh),
                };
              }
              // unlock
              return {
                ...sh,
                status: 'in_review',
              };
            }),
            approvals: [approvalEntry, ...p.approvals],
            activities: [
              {
                id: `act-${Date.now().toString(36)}`,
                projectId,
                actorId: actor.id,
                action: `marked Shot ${shot.shotCode} ${decision.replace('_', ' ')}`,
                targetLabel: cleanReason || nextStatus.toUpperCase(),
                createdAt: new Date().toISOString(),
              },
              ...p.activities,
            ],
          }
    ),
  };

  if (decision === 'submit_review' || decision === 'request_changes') {
    nextDb = createNotificationWithPrefs(nextDb, {
      projectId,
      category: 'approval_request',
      title:
        decision === 'request_changes'
          ? `Changes requested on Shot ${shot.shotCode}`
          : `Shot ${shot.shotCode} submitted for review`,
      detail: approvalNote,
      routeHash: `#/projects/${projectId}/review?shot=${encodeURIComponent(shot.id)}`,
    });
  }

  const audit = buildAuditEntry({
    db: nextDb,
    projectId,
    actor,
    category: 'approval',
    action: `shot ${decision}`,
    entityType: 'shot',
    entityId: shot.id,
    entityLabel: `Shot ${shot.shotCode} (${shot.type})`,
    beforeSummary: prevStatus,
    afterSummary: `${nextStatus}${cleanReason ? ` · ${cleanReason}` : ''}`,
  });
  nextDb = appendAuditEntries(nextDb, [audit]);

  return { ok: true, db: nextDb };
}

export function shotMatchesSmartCollection(
  shot: Shot,
  collection: ReviewSmartCollectionId,
  project: Project,
  currentUserId: string
): boolean {
  switch (collection) {
    case 'all':
      return true;
    case 'needs_review':
      return shot.status === 'in_review' || shot.needsDirectorReview;
    case 'my_mentions':
      return project.comments.some(
        (c) =>
          c.targetType === 'shot' &&
          c.targetId === shot.id &&
          c.mentions.includes(currentUserId)
      );
    case 'approved':
      return shot.status === 'approved' || shot.status === 'locked';
    case 'changes_requested': {
      if (shot.approvalInvalidatedReason) return true;
      const latest = project.approvals.find(
        (a) => a.targetType === 'shot' && a.targetId === shot.id
      );
      return latest?.decision === 'request_changes' || Boolean(shot.reviewReason);
    }
    case 'affected_by_ref':
      return Boolean(shot.affectedByReferenceChange);
    case 'failed_frames':
      return shot.frame.generationState === 'failed';
  }
}

export function getReviewSmartCollections(
  project: Project,
  currentUserId: string
): Array<{ id: ReviewSmartCollectionId; label: string; count: number }> {
  const defs: Array<{ id: ReviewSmartCollectionId; label: string }> = [
    { id: 'all', label: 'All Shots' },
    { id: 'needs_review', label: 'Needs Review' },
    { id: 'my_mentions', label: 'My Mentions' },
    { id: 'approved', label: 'Approved' },
    { id: 'changes_requested', label: 'Changes Requested' },
    { id: 'affected_by_ref', label: 'Ref Changed' },
    { id: 'failed_frames', label: 'Failed Frames' },
  ];

  return defs.map((d) => ({
    ...d,
    count: project.shots.filter((sh) =>
      shotMatchesSmartCollection(sh, d.id, project, currentUserId)
    ).length,
  }));
}
