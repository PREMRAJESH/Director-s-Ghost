import { canManageMembers } from '../permissions';
import { escapeCsvCell } from '../handoff/csvXlsxExport';
import type {
  AuditCategory,
  AuditLogEntry,
  NotificationCategory,
  NotificationItem,
  NotificationPreferences,
  Role,
  StudioDatabase,
  StudioStage,
  WorkspaceMember,
} from '../../types/studio';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  mentions: true,
  replies: true,
  approvals: true,
  failedJobs: true,
  staleExports: true,
};

export function getMemberNotificationPrefs(
  db: StudioDatabase,
  memberId: string
): NotificationPreferences {
  return {
    ...DEFAULT_NOTIFICATION_PREFS,
    ...(db.notificationPreferences?.[memberId] ?? {}),
  };
}

export function updateMemberNotificationPrefs(
  db: StudioDatabase,
  memberId: string,
  partial: Partial<NotificationPreferences>
): StudioDatabase {
  const current = getMemberNotificationPrefs(db, memberId);
  return {
    ...db,
    notificationPreferences: {
      ...(db.notificationPreferences ?? {}),
      [memberId]: {
        ...current,
        ...partial,
      },
    },
  };
}

export function isNotificationEnabledForCategory(
  prefs: NotificationPreferences,
  category: NotificationCategory
): boolean {
  switch (category) {
    case 'mention':
      return prefs.mentions;
    case 'reply':
      return prefs.replies;
    case 'approval_request':
      return prefs.approvals;
    case 'failed_job':
      return prefs.failedJobs;
    case 'stale_export':
      return prefs.staleExports;
    case 'system':
      return true;
  }
}

export function createNotificationWithPrefs(
  db: StudioDatabase,
  params: {
    projectId: string;
    category: NotificationCategory;
    recipientMemberId?: string;
    title: string;
    detail: string;
    routeHash: string;
  }
): StudioDatabase {
  if (params.recipientMemberId) {
    const prefs = getMemberNotificationPrefs(db, params.recipientMemberId);
    if (!isNotificationEnabledForCategory(prefs, params.category)) {
      return db;
    }
  }

  const nextNotif: NotificationItem = {
    id: `notif-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    projectId: params.projectId,
    category: params.category,
    recipientMemberId: params.recipientMemberId,
    title: params.title,
    detail: params.detail,
    read: false,
    createdAt: new Date().toISOString(),
    routeHash: params.routeHash,
  };

  return {
    ...db,
    notifications: [nextNotif, ...db.notifications],
  };
}

export function markNotificationRead(
  db: StudioDatabase,
  notificationId: string,
  read = true
): StudioDatabase {
  return {
    ...db,
    notifications: db.notifications.map((n) =>
      n.id === notificationId ? { ...n, read } : n
    ),
  };
}

export function markAllNotificationsRead(
  db: StudioDatabase,
  projectId?: string
): StudioDatabase {
  return {
    ...db,
    notifications: db.notifications.map((n) =>
      !projectId || n.projectId === projectId ? { ...n, read: true } : n
    ),
  };
}

export function buildAuditEntry(params: {
  db: StudioDatabase;
  projectId: string;
  actor: Pick<WorkspaceMember, 'id' | 'name' | 'role'>;
  category: AuditCategory;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  beforeSummary: string;
  afterSummary: string;
}): AuditLogEntry {
  const existingCount = params.db.auditLog?.length ?? 0;
  return {
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    sequence: existingCount + 1,
    projectId: params.projectId,
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    category: params.category,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    entityLabel: params.entityLabel,
    beforeSummary: params.beforeSummary,
    afterSummary: params.afterSummary,
    createdAt: new Date().toISOString(),
  };
}

export function appendAuditEntries(
  db: StudioDatabase,
  entries: AuditLogEntry[]
): StudioDatabase {
  if (entries.length === 0) return db;
  const existing = db.auditLog ?? [];
  const normalized = entries.map((e, idx) => ({
    ...e,
    sequence: existing.length + idx + 1,
  }));
  return {
    ...db,
    auditLog: [...existing, ...normalized],
  };
}

export function exportAuditLogCsv(entries: AuditLogEntry[]): string {
  const headers = [
    'Seq',
    'Timestamp',
    'Project ID',
    'Actor',
    'Role',
    'Category',
    'Action',
    'Entity Type',
    'Entity Label',
    'Before',
    'After',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const e of entries) {
    lines.push(
      [
        e.sequence,
        e.createdAt,
        e.projectId,
        e.actorName,
        e.actorRole,
        e.category,
        e.action,
        e.entityType,
        e.entityLabel,
        e.beforeSummary,
        e.afterSummary,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

const AVATAR_PALETTE = ['#e8a33d', '#59b36e', '#7ba3cc', '#b882d4', '#e06c66'];

export function inviteSimulatedMember(
  db: StudioDatabase,
  input: { name: string; email: string; department: string; role: Role },
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; error?: string; member?: WorkspaceMember } {
  if (!canManageMembers(actor.role)) {
    return {
      ok: false,
      db,
      error: `${actor.role} role cannot invite workspace members (requires Owner or Producer).`,
    };
  }
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const department = input.department.trim() || 'Production';
  if (!name || !email || !email.includes('@')) {
    return { ok: false, db, error: 'Valid name and email address are required.' };
  }
  if (db.workspace.members.some((m) => m.email.toLowerCase() === email)) {
    return { ok: false, db, error: `Member with email ${email} already exists.` };
  }

  const parts = name.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0]![0] ?? 'U'}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();

  const member: WorkspaceMember = {
    id: `member-${Date.now().toString(36)}`,
    name,
    email,
    role: input.role,
    initials,
    avatarColor: AVATAR_PALETTE[db.workspace.members.length % AVATAR_PALETTE.length]!,
    department,
    joinedAt: new Date().toISOString(),
  };

  let nextDb: StudioDatabase = {
    ...db,
    workspace: {
      ...db.workspace,
      members: [...db.workspace.members, member],
    },
  };

  const entry = buildAuditEntry({
    db: nextDb,
    projectId: db.projects[0]?.id ?? 'workspace',
    actor,
    category: 'role_change',
    action: 'invited simulated collaborator',
    entityType: 'member',
    entityId: member.id,
    entityLabel: `${member.name} (${member.email})`,
    beforeSummary: 'Not in workspace',
    afterSummary: `Role: ${member.role} · Dept: ${member.department}`,
  });
  nextDb = appendAuditEntries(nextDb, [entry]);

  return { ok: true, db: nextDb, member };
}

export function changeMemberRoleGuarded(
  db: StudioDatabase,
  memberId: string,
  newRole: Role,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; error?: string } {
  if (!canManageMembers(actor.role)) {
    return {
      ok: false,
      db,
      error: `${actor.role} role cannot change member roles (requires Owner or Producer).`,
    };
  }
  const target = db.workspace.members.find((m) => m.id === memberId);
  if (!target) {
    return { ok: false, db, error: 'Collaborator not found.' };
  }
  if (target.role === newRole) {
    return { ok: true, db };
  }

  const ownerCount = db.workspace.members.filter((m) => m.role === 'Owner').length;
  if (target.role === 'Owner' && newRole !== 'Owner' && ownerCount <= 1) {
    return {
      ok: false,
      db,
      error: 'Last Owner guard: cannot demote the last Owner in the workspace.',
    };
  }

  let nextDb: StudioDatabase = {
    ...db,
    workspace: {
      ...db.workspace,
      members: db.workspace.members.map((m) =>
        m.id === memberId ? { ...m, role: newRole } : m
      ),
    },
  };

  const entry = buildAuditEntry({
    db: nextDb,
    projectId: db.projects[0]?.id ?? 'workspace',
    actor,
    category: 'role_change',
    action: 'changed member role',
    entityType: 'member',
    entityId: target.id,
    entityLabel: target.name,
    beforeSummary: target.role,
    afterSummary: newRole,
  });
  nextDb = appendAuditEntries(nextDb, [entry]);

  return { ok: true, db: nextDb };
}

export function removeMemberGuarded(
  db: StudioDatabase,
  memberId: string,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; error?: string } {
  if (!canManageMembers(actor.role)) {
    return {
      ok: false,
      db,
      error: `${actor.role} role cannot remove members (requires Owner or Producer).`,
    };
  }
  const target = db.workspace.members.find((m) => m.id === memberId);
  if (!target) {
    return { ok: false, db, error: 'Collaborator not found.' };
  }

  const ownerCount = db.workspace.members.filter((m) => m.role === 'Owner').length;
  if (target.role === 'Owner' && ownerCount <= 1) {
    return {
      ok: false,
      db,
      error: 'Last Owner guard: the last Owner cannot be removed from the workspace.',
    };
  }

  let nextDb: StudioDatabase = {
    ...db,
    workspace: {
      ...db.workspace,
      members: db.workspace.members.filter((m) => m.id !== memberId),
    },
  };

  const entry = buildAuditEntry({
    db: nextDb,
    projectId: db.projects[0]?.id ?? 'workspace',
    actor,
    category: 'role_change',
    action: 'removed workspace collaborator',
    entityType: 'member',
    entityId: target.id,
    entityLabel: target.name,
    beforeSummary: `${target.role} (${target.email})`,
    afterSummary: 'Removed',
  });
  nextDb = appendAuditEntries(nextDb, [entry]);

  return { ok: true, db: nextDb };
}

export interface SimulatedPresenceEntry {
  member: WorkspaceMember;
  stageLabel: string;
  activity: string;
}

export function getSimulatedPresenceForStage(
  members: WorkspaceMember[],
  currentUserId: string,
  activeStage: StudioStage | 'workspace' | 'demo-assets' | 'landing' | 'review-link'
): SimulatedPresenceEntry[] {
  const others = members.filter((m) => m.id !== currentUserId);
  if (others.length === 0) return [];

  const stageActivityMap: Record<string, string[]> = {
    board: ['Inspecting Shot 1/4', 'Reviewing coverage grid'],
    review: ['Annotating Shot 1/4', 'Checking approval queue'],
    develop: ['Comparing Vera wardrobe', 'Reviewing lighting palette'],
    animatic: ['Scrubbing Cut 02 at 00:18:12', 'Checking music stem'],
    script: ['Verifying Scene 2 slugline', 'Reading dialogue beat'],
    handoff: ['Previewing Shot List PDF', 'Checking approved snapshot'],
    settings: ['Reviewing RBAC matrix', 'Auditing credit ledger'],
    desk: ['Checking scene beats', 'Reviewing coverage plan'],
    overview: ['Checking stage completion', 'Inspecting script diffs'],
  };

  const labels = stageActivityMap[activeStage] ?? ['Viewing workspace'];
  return others.slice(0, 3).map((m, idx) => ({
    member: m,
    stageLabel: activeStage === 'board' || activeStage === 'review' ? activeStage.toUpperCase() : m.department,
    activity: labels[idx % labels.length]!,
  }));
}
