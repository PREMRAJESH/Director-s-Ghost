import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createA15DemoDatabase, DEFAULT_BOARD_LAYOUT } from '../data/a15BoardSeed';
import { IndexedDBRepository } from '../repositories/studioRepository';
import { StudioContext, type StudioContextValue } from '../state/useStudio';
import { BoardControllerProvider } from '../state/BoardControllerContext';
import { StageContent } from '../App';
import { TopMenuBar } from '../components/shell/TopMenuBar';
import { ALL_ROLES } from '../lib/permissions';
import type { AppRoute } from '../router/hashRouter';
import type { Role, StudioDatabase, WorkspaceMember } from '../types/studio';
import {
  addReviewComment,
  applyShotApprovalDecision,
  applyShotMutationWithApprovalCheck,
  deleteReviewComment,
  editReviewComment,
  extractMentionedMemberIds,
  isCommentUnreadForUser,
  markShotCommentsRead,
  toggleCommentReaction,
  toggleCommentResolved,
} from '../lib/collaboration/reviewOperations';
import {
  createSimulatedShareLink,
  evaluateShareLinkAccess,
  getScopedShotsForShareLink,
  hashSharePasscode,
  recordShareLinkOpen,
  toggleShareLinkRevoked,
  verifySharePasscode,
} from '../lib/collaboration/shareLinks';
import {
  appendAuditEntries,
  buildAuditEntry,
  changeMemberRoleGuarded,
  createNotificationWithPrefs,
  exportAuditLogCsv,
  inviteSimulatedMember,
  markAllNotificationsRead,
  removeMemberGuarded,
  updateMemberNotificationPrefs,
} from '../lib/collaboration/auditAndMembers';

function makeMemberWithRole(db: StudioDatabase, role: Role, idSuffix = role.toLowerCase()): WorkspaceMember {
  const existing = db.workspace.members.find((m) => m.role === role);
  if (existing) return existing;
  return {
    id: `member-test-${idSuffix}`,
    name: `Test ${role}`,
    email: `${idSuffix}@studio.local`,
    role,
    initials: role.slice(0, 2).toUpperCase(),
    avatarColor: '#e8a33d',
    department: 'Test',
    joinedAt: '2026-01-01T00:00:00Z',
  };
}

function renderWithStudio(
  db: StudioDatabase,
  route: AppRoute,
  includeTopBar = false
): string {
  const activeProject =
    route.name === 'project'
      ? db.projects.find((p) => p.id === route.projectId) ?? db.projects[0]!
      : db.projects[0]!;

  const ctxValue: StudioContextValue = {
    db,
    loading: false,
    loadError: null,
    saveState: 'saved',
    storageBackend: 'memory',
    currentUser: db.workspace.members[0]!,
    isAuthenticated: true,
    authDialogOpen: false,
    availableRoles: ALL_ROLES,
    route,
    activeProject,
    boardLayout: { ...DEFAULT_BOARD_LAYOUT },
    demoControls: {
      drawerOpen: false,
      forceNextJobFailure: false,
      injectInvalidAIOutput: false,
      invalidAIRule: 'CHAR_NOT_IN_CONFIRMED_CAST',
      jobSpeed: 'normal',
      simulateOffline: false,
      localOnlyAI: true,
    },
    projectManagerOpen: false,
    commandPaletteOpen: false,
    shortcutsOpen: false,
    jobsDrawerOpen: false,
    walkthroughOpen: false,
    walkthroughStep: 0,
    failureToasts: [],
    canUndo: false,
    canRedo: false,
    navigate: () => undefined,
    switchRole: () => undefined,
    setAuthDialogOpen: () => undefined,
    signIn: () => undefined,
    signOut: () => undefined,
    updateDb: () => undefined,
    updateBoardLayout: () => undefined,
    resetBoardLayout: () => undefined,
    applyLayoutPreset: () => undefined,
    undo: () => undefined,
    redo: () => undefined,
    resetDemoData: async () => undefined,
    setDemoControlsOpen: () => undefined,
    setProjectManagerOpen: () => undefined,
    setCommandPaletteOpen: () => undefined,
    setShortcutsOpen: () => undefined,
    setJobsDrawerOpen: () => undefined,
    openWalkthrough: () => undefined,
    closeWalkthrough: () => undefined,
    setWalkthroughStep: () => undefined,
    loadSampleScene: () => 'proj-glass-meridian',
    toggleForceNextJobFailure: () => undefined,
    toggleInjectInvalidAIOutput: () => undefined,
    setInvalidAIRule: () => undefined,
    setJobSpeed: () => undefined,
    toggleSimulateOffline: () => undefined,
    toggleLocalOnlyAI: () => undefined,
    consumeNextJobFailure: () => false,
    enqueueJob: () => null,
    retryJob: () => null,
    cancelJob: () => false,
    clearCompletedJobs: () => undefined,
    dismissFailureToast: () => undefined,
  };

  return renderToString(
    <StudioContext.Provider value={ctxValue}>
      <BoardControllerProvider>
        <div className="flex flex-col">
          {includeTopBar && <TopMenuBar />}
          <StageContent />
        </div>
      </BoardControllerProvider>
    </StudioContext.Provider>
  );
}

describe('Slice H: Review, Collaboration, Share Links, Audit & Settings', () => {
  it('supports comment threading, @mention extraction, edit/delete RBAC, reactions, and unread tracking', () => {
    let db = createA15DemoDatabase();
    const project = db.projects[0]!;
    const shot = project.shots[0]!;
    const director = db.workspace.members.find((m) => m.role === 'Director')!;
    const dp = db.workspace.members.find((m) => m.role === 'Cinematographer')!;
    const viewer = makeMemberWithRole(db, 'Viewer');

    // Viewer cannot post comments
    const viewerAttempt = addReviewComment(db, {
      projectId: project.id,
      targetType: 'shot',
      targetId: shot.id,
      targetLabel: `Shot ${shot.shotCode}`,
      body: 'Viewer comment should be blocked',
      author: viewer,
    });
    expect(viewerAttempt.ok).toBe(false);

    // Director posts parent comment mentioning DP (Maya Lin)
    const mentions = extractMentionedMemberIds('Please tighten @maya horizon tilt', db.workspace.members);
    expect(mentions).toContain(dp.id);

    const added = addReviewComment(db, {
      projectId: project.id,
      targetType: 'shot',
      targetId: shot.id,
      targetLabel: `Shot ${shot.shotCode}`,
      body: 'Please tighten @maya horizon tilt before lock.',
      author: director,
      timestampSec: 14.5,
    });
    expect(added.ok).toBe(true);
    expect(added.comment?.mentions).toContain(dp.id);
    db = added.db;

    const parentId = added.comment!.id;
    expect(isCommentUnreadForUser(added.comment!, dp.id)).toBe(true);
    expect(isCommentUnreadForUser(added.comment!, director.id)).toBe(false);

    // DP replies to parent comment
    const reply = addReviewComment(db, {
      projectId: project.id,
      targetType: 'shot',
      targetId: shot.id,
      targetLabel: `Shot ${shot.shotCode}`,
      body: 'Fixed lens level in v2.',
      author: dp,
      parentId,
    });
    expect(reply.ok).toBe(true);
    db = reply.db;

    // Mention + reply notifications generated
    expect(db.notifications.some((n) => n.category === 'mention' && n.recipientMemberId === dp.id)).toBe(true);
    expect(db.notifications.some((n) => n.category === 'reply' && n.recipientMemberId === director.id)).toBe(true);

    // Reactions & resolve toggle
    db = toggleCommentReaction(db, project.id, parentId, '👍', dp).db;
    const reactedComment = db.projects[0]!.comments.find((c) => c.id === parentId)!;
    expect(reactedComment.reactions?.['👍']).toContain(dp.id);

    const resolvedRes = toggleCommentResolved(db, project.id, parentId, director);
    expect(resolvedRes.ok).toBe(true);
    db = resolvedRes.db;
    expect(db.projects[0]!.comments.find((c) => c.id === parentId)?.resolved).toBe(true);

    // DP cannot edit Director's comment
    const nonAuthorEdit = editReviewComment(db, project.id, parentId, 'Hijacked edit', dp);
    expect(nonAuthorEdit.ok).toBe(false);

    // Director edits own comment
    const authorEdit = editReviewComment(db, project.id, parentId, 'Updated horizon note', director);
    expect(authorEdit.ok).toBe(true);
    db = authorEdit.db;
    expect(db.projects[0]!.comments.find((c) => c.id === parentId)?.body).toBe('Updated horizon note');

    // Mark shot comments read for DP
    db = markShotCommentsRead(db, project.id, shot.id, dp.id);
    const updatedParent = db.projects[0]!.comments.find((c) => c.id === parentId)!;
    expect(isCommentUnreadForUser(updatedParent, dp.id)).toBe(false);

    // Delete parent removes parent + child replies
    const delRes = deleteReviewComment(db, project.id, parentId, director);
    expect(delRes.ok).toBe(true);
    expect(delRes.db.projects[0]!.comments.some((c) => c.id === parentId || c.parentId === parentId)).toBe(false);
  });

  it('persists normalized frame annotations (pin, rect, arrow, freehand) tied to shot and frame version', async () => {
    const repo = new IndexedDBRepository(`slice-h-ann-${Date.now()}`);
    const db = await repo.load(createA15DemoDatabase);
    const project = db.projects[0]!;
    const shot = project.shots[0]!;
    const author = db.workspace.members[0]!;

    const annotations = [
      {
        id: 'ann-pin-1',
        kind: 'pin' as const,
        x: 0.42,
        y: 0.31,
        label: 'Keylight hotspot',
        color: '#e8a33d',
        shotId: shot.id,
        frameVersionId: shot.frame.activeVersionId,
      },
      {
        id: 'ann-rect-1',
        kind: 'rect' as const,
        x: 0.15,
        y: 0.2,
        width: 0.35,
        height: 0.4,
        label: 'Reframing crop',
        color: '#e8a33d',
        shotId: shot.id,
        frameVersionId: shot.frame.activeVersionId,
      },
      {
        id: 'ann-arrow-1',
        kind: 'arrow' as const,
        x: 0.2,
        y: 0.75,
        endX: 0.65,
        endY: 0.45,
        label: 'Pan direction',
        color: '#e8a33d',
        shotId: shot.id,
        frameVersionId: shot.frame.activeVersionId,
      },
      {
        id: 'ann-freehand-1',
        kind: 'freehand' as const,
        x: 0.1,
        y: 0.1,
        points: [
          { x: 0.1, y: 0.1 },
          { x: 0.22, y: 0.18 },
          { x: 0.3, y: 0.24 },
        ],
        label: 'Horizon line',
        color: '#e8a33d',
        shotId: shot.id,
        frameVersionId: shot.frame.activeVersionId,
      },
    ];

    let nextDb = db;
    for (const annotation of annotations) {
      const res = addReviewComment(nextDb, {
        projectId: project.id,
        targetType: 'shot',
        targetId: shot.id,
        targetLabel: `Shot ${shot.shotCode}`,
        body: `Annotated ${annotation.kind}`,
        author,
        annotation,
      });
      expect(res.ok).toBe(true);
      nextDb = res.db;
    }

    await repo.save(nextDb);
    const reloaded = await repo.load(createA15DemoDatabase);
    const savedAnnotations = reloaded.projects[0]!.comments
      .filter((c) => c.targetId === shot.id && c.annotation)
      .map((c) => c.annotation!);

    expect(savedAnnotations.some((a) => a.kind === 'pin' && a.x === 0.42 && a.y === 0.31)).toBe(true);
    expect(savedAnnotations.some((a) => a.kind === 'rect' && a.width === 0.35 && a.height === 0.4)).toBe(true);
    expect(savedAnnotations.some((a) => a.kind === 'arrow' && a.endX === 0.65 && a.endY === 0.45)).toBe(true);
    expect(savedAnnotations.some((a) => a.kind === 'freehand' && a.points?.length === 3)).toBe(true);
    expect(savedAnnotations.every((a) => a.frameVersionId === shot.frame.activeVersionId)).toBe(true);
  });

  it('enforces approval workflow transitions, requires reason on Request Changes, and auto-invalidates approved shots on change', () => {
    let db = createA15DemoDatabase();
    const project = db.projects[0]!;
    const targetShot = project.shots.find((s) => s.status === 'draft') ?? project.shots[0]!;
    const director = db.workspace.members.find((m) => m.role === 'Director')!;
    const dp = db.workspace.members.find((m) => m.role === 'Cinematographer')!;
    const viewer = makeMemberWithRole(db, 'Viewer');

    // RBAC checks
    expect(applyShotApprovalDecision(db, project.id, targetShot.id, 'approve', '', viewer).ok).toBe(false);
    expect(applyShotApprovalDecision(db, project.id, targetShot.id, 'approve', '', dp).ok).toBe(false);
    expect(applyShotApprovalDecision(db, project.id, targetShot.id, 'lock', '', dp).ok).toBe(false);

    // Request Changes requires non-empty reason
    const missingReason = applyShotApprovalDecision(
      db,
      project.id,
      targetShot.id,
      'request_changes',
      '   ',
      director
    );
    expect(missingReason.ok).toBe(false);

    const reqChanges = applyShotApprovalDecision(
      db,
      project.id,
      targetShot.id,
      'request_changes',
      'Widen lens to 28mm',
      director
    );
    expect(reqChanges.ok).toBe(true);
    db = reqChanges.db;
    expect(db.projects[0]!.shots.find((s) => s.id === targetShot.id)?.status).toBe('in_review');

    // Approve shot
    const approved = applyShotApprovalDecision(
      db,
      project.id,
      targetShot.id,
      'approve',
      'Approved after lens check',
      director
    );
    expect(approved.ok).toBe(true);
    db = approved.db;
    const approvedShot = db.projects[0]!.shots.find((s) => s.id === targetShot.id)!;
    expect(approvedShot.status).toBe('approved');

    // Mutating approved shot's key specs invalidates approval back to in_review with visible reason
    const mutated = applyShotMutationWithApprovalCheck(approvedShot, (s) => ({
      ...s,
      lens: '85mm',
    }));
    expect(mutated.invalidated).toBe(true);
    expect(mutated.shot.status).toBe('in_review');
    expect(mutated.shot.approvalInvalidatedReason).toContain('changed after approval');

    // Lock prevents further changes until unlocked
    const locked = applyShotApprovalDecision(db, project.id, targetShot.id, 'lock', 'Final lock', director);
    expect(locked.ok).toBe(true);
    db = locked.db;
    const cannotApproveLocked = applyShotApprovalDecision(
      db,
      project.id,
      targetShot.id,
      'approve',
      '',
      director
    );
    expect(cannotApproveLocked.ok).toBe(false);
  });

  it('validates share link scoping, expiry, revocation, SHA-256 passcode hashing, and usage counting', () => {
    let db = createA15DemoDatabase();
    const project = db.projects[0]!;
    const producer = db.workspace.members.find((m) => m.role === 'Producer')!;
    const reviewer = db.workspace.members.find((m) => m.role === 'Reviewer')!;

    // Reviewer cannot manage share links
    const blocked = createSimulatedShareLink(
      db,
      project.id,
      {
        label: 'Unauthorized Link',
        scope: 'project',
        role: 'view',
        expiresAt: '2026-12-31',
      },
      reviewer
    );
    expect(blocked.ok).toBe(false);

    // Producer creates scene-scoped link with passcode (stored only as SHA-256 hash)
    const scene1 = project.scenes[0]!;
    const created = createSimulatedShareLink(
      db,
      project.id,
      {
        label: 'Scene 1 Agency Check',
        scope: 'scene',
        sceneId: scene1.id,
        role: 'comment',
        expiresAt: '2026-12-31',
        passcode: 'secret-99',
      },
      producer
    );
    expect(created.ok).toBe(true);
    const link = created.link!;
    db = created.db;

    expect(link.passcodeHash).toBeDefined();
    expect(link.passcodeHash).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(JSON.stringify(link)).not.toContain('secret-99');
    expect(verifySharePasscode('secret-99', link.passcodeHash!)).toBe(true);
    expect(verifySharePasscode('wrong', link.passcodeHash!)).toBe(false);
    expect(hashSharePasscode('lighthouse24')).toBe(db.projects[0]!.shareLinks.find((s) => s.id === 'sl-lh-1')?.passcodeHash);

    // Access checks
    expect(evaluateShareLinkAccess(link, '').status).toBe('passcode_required');
    expect(evaluateShareLinkAccess(link, 'bad').status).toBe('invalid_passcode');
    expect(evaluateShareLinkAccess(link, 'secret-99', Date.parse('2026-06-01T00:00:00Z')).status).toBe('granted');
    expect(evaluateShareLinkAccess(link, 'secret-99', Date.parse('2027-02-01T00:00:00Z')).status).toBe('expired');

    // Usage counter & lastOpenedAt
    db = recordShareLinkOpen(db, project.id, link.id, producer);
    const openedLink = db.projects[0]!.shareLinks.find((s) => s.id === link.id)!;
    expect(openedLink.usageCount).toBe(1);
    expect(openedLink.lastOpenedAt).toBeDefined();

    // Scoped shots match scene 1 only
    const scoped = getScopedShotsForShareLink(project, openedLink);
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((s) => s.sceneId === scene1.id)).toBe(true);

    // Revoke blocks access
    const revoked = toggleShareLinkRevoked(db, project.id, link.id, producer);
    expect(revoked.ok).toBe(true);
    const revokedLink = revoked.db.projects[0]!.shareLinks.find((s) => s.id === link.id)!;
    expect(evaluateShareLinkAccess(revokedLink, 'secret-99').status).toBe('revoked');
  });

  it('guarantees append-only audit log persistence and exports audit CSV', async () => {
    const repo = new IndexedDBRepository(`slice-h-audit-${Date.now()}`);
    const db = await repo.load(createA15DemoDatabase);
    const initialLog = db.auditLog ?? [];
    const initialCount = initialLog.length;
    expect(initialCount).toBeGreaterThan(0);

    // Attempt to delete or tamper with existing auditLog entries via save()
    const tampered: StudioDatabase = {
      ...db,
      auditLog: [],
    };
    const savedAfterTamper = await repo.save(tampered);
    const savedLog = savedAfterTamper.auditLog ?? [];
    expect(savedLog.length).toBe(initialCount);
    expect(savedLog[0]!.id).toBe(initialLog[0]!.id);

    // Append new event via appendAuditEvent
    const actor = db.workspace.members[0]!;
    const newEntry = buildAuditEntry({
      db: savedAfterTamper,
      projectId: db.projects[0]!.id,
      actor,
      category: 'settings',
      action: 'verified append-only log',
      entityType: 'workspace',
      entityId: db.workspace.id,
      entityLabel: db.workspace.name,
      beforeSummary: 'n/a',
      afterSummary: 'ok',
    });
    const afterAppend = await repo.appendAuditEvent(newEntry);
    expect(afterAppend?.auditLog?.length).toBe(initialCount + 1);

    // Also test appendAuditEntries helper & CSV export
    const withMore = appendAuditEntries(afterAppend!, []);
    const finalLog = withMore.auditLog ?? [];
    expect(finalLog.length).toBe(initialCount + 1);
    const csv = exportAuditLogCsv(finalLog);
    expect(csv).toContain('verified append-only log');
    expect(csv).toContain('Seq,Timestamp,Project ID,Actor,Role,Category,Action');
  });

  it('enforces RBAC on member management and Last-Owner guard on demotion/removal', () => {
    let db = createA15DemoDatabase();
    const owner = db.workspace.members.find((m) => m.role === 'Owner')!;
    const director = db.workspace.members.find((m) => m.role === 'Director')!;
    const viewer = makeMemberWithRole(db, 'Viewer');

    // Non-Owner/Producer cannot invite, change role, or remove
    expect(
      inviteSimulatedMember(
        db,
        { name: 'Sam', email: 'sam@studio.local', department: 'Art', role: 'Viewer' },
        director
      ).ok
    ).toBe(false);
    expect(changeMemberRoleGuarded(db, director.id, 'Producer', viewer).ok).toBe(false);
    expect(removeMemberGuarded(db, director.id, director).ok).toBe(false);

    // Last-Owner guard prevents demoting or removing the sole Owner
    const demoteLastOwner = changeMemberRoleGuarded(db, owner.id, 'Director', owner);
    expect(demoteLastOwner.ok).toBe(false);
    expect(demoteLastOwner.error).toContain('Last Owner guard');

    const removeLastOwner = removeMemberGuarded(db, owner.id, owner);
    expect(removeLastOwner.ok).toBe(false);
    expect(removeLastOwner.error).toContain('Last Owner guard');

    // Owner can invite a second Owner, then demote the first
    const inviteRes = inviteSimulatedMember(
      db,
      { name: 'Co Owner', email: 'coowner@studio.local', department: 'Exec', role: 'Owner' },
      owner
    );
    expect(inviteRes.ok).toBe(true);
    db = inviteRes.db;

    const demoteNowAllowed = changeMemberRoleGuarded(db, owner.id, 'Producer', owner);
    expect(demoteNowAllowed.ok).toBe(true);
  });

  it('generates notifications respecting user preferences and marks all read', () => {
    let db = createA15DemoDatabase();
    const targetMember = db.workspace.members[1]!;
    const beforeCount = db.notifications.length;

    // With mentions enabled (default), notification is created
    db = createNotificationWithPrefs(db, {
      projectId: db.projects[0]!.id,
      category: 'mention',
      recipientMemberId: targetMember.id,
      title: 'Test Mention',
      detail: 'Check Shot 1A',
      routeHash: '#/projects/proj-the-lighthouse/review',
    });
    expect(db.notifications.length).toBe(beforeCount + 1);

    // Disable mentions for targetMember -> suppressed
    db = updateMemberNotificationPrefs(db, targetMember.id, { mentions: false });
    db = createNotificationWithPrefs(db, {
      projectId: db.projects[0]!.id,
      category: 'mention',
      recipientMemberId: targetMember.id,
      title: 'Suppressed Mention',
      detail: 'Should not appear',
      routeHash: '#/projects/proj-the-lighthouse/review',
    });
    expect(db.notifications.length).toBe(beforeCount + 1);

    db = markAllNotificationsRead(db);
    expect(db.notifications.every((n) => n.read)).toBe(true);
  });

  it('renders Review, ReviewLinkPreview, Settings, and TopMenuBar notifications/presence cleanly', () => {
    const db = createA15DemoDatabase();

    const reviewHtml = renderWithStudio(
      db,
      { name: 'project', projectId: 'proj-the-lighthouse', stage: 'review' },
      true
    );
    expect(reviewHtml).toContain('Review &amp; Approvals');
    expect(reviewHtml).toContain('All Shots');
    expect(reviewHtml).toContain('Notifications');
    expect(reviewHtml).toContain('SIMULATED');

    const linkToken = db.projects[0]!.shareLinks[0]!.token;
    const dbWithActiveLink = {
      ...db,
      projects: db.projects.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              shareLinks: p.shareLinks.map((s, sIdx) =>
                sIdx === 0 ? { ...s, expiresAt: '2028-12-31T23:59:59.000Z' } : s
              ),
            }
          : p
      ),
    };
    const linkLockedHtml = renderWithStudio(dbWithActiveLink, { name: 'review-link', token: linkToken });
    expect(linkLockedHtml).toContain('SIMULATED, NOT ENFORCED');
    expect(linkLockedHtml).toContain('Unlock Review Preview');

    const revokedLink = db.projects[0]!.shareLinks.find((s) => s.revoked);
    if (revokedLink) {
      const linkRevokedHtml = renderWithStudio(db, { name: 'review-link', token: revokedLink.token });
      expect(linkRevokedHtml).toContain('This review link is unavailable, expired, or has been revoked.');
      expect(linkRevokedHtml).not.toContain('revoked by the team');
    }

    const openLinkRes = createSimulatedShareLink(
      db,
      db.projects[0]!.id,
      {
        label: 'Open Director Preview',
        scope: 'project',
        role: 'comment',
        expiresAt: '2027-12-31',
      },
      db.workspace.members[0]!
    );
    expect(openLinkRes.ok).toBe(true);
    const linkOpenHtml = renderWithStudio(openLinkRes.db, {
      name: 'review-link',
      token: openLinkRes.link!.token,
    });
    expect(linkOpenHtml).toContain('SIMULATED REVIEW LINK');
    expect(linkOpenHtml).toContain('SCOPED SHOTS');

    const settingsHtml = renderWithStudio(db, {
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'settings',
    });
    expect(settingsHtml).toContain('Invite Collaborator (Simulated)');
    expect(settingsHtml).toContain('Role-Capability Matrix');
    expect(settingsHtml).toContain('Audit &amp; Versions');
    expect(settingsHtml).toContain('Data &amp; Architecture');
  });
});
