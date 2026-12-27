import type {
  BoardLayoutState,
  StudioDatabase,
  WorkspaceMember,
} from '../types/studio';

export const DEFAULT_BOARD_LAYOUT: BoardLayoutState = {
  mediaPoolWidth: 260,
  inspectorWidth: 312,
  timelineHeight: 204,
  showMediaPool: true,
  showInspector: true,
  showTimeline: true,
  centerMode: 'viewer',
  viewerZoom: 100,
  gridZoom: 220,
  showSafeGuides: false,
  letterboxRatio: 'auto',
};

export function createDefaultOwnerMember(): WorkspaceMember {
  return {
    id: 'member-studio-owner',
    name: 'Studio Owner',
    email: 'owner@studio.local',
    role: 'Owner',
    initials: 'SO',
    avatarColor: '#E8A33D',
    department: 'Production',
    joinedAt: new Date().toISOString(),
  };
}

/**
 * Clean production database factory.
 * Starts with zero pre-loaded projects, comments, notifications, or fake crew members
 * so new workspaces open ready for real productions.
 */
export function createCleanProductionDatabase(
  owner?: WorkspaceMember
): StudioDatabase {
  const now = new Date().toISOString();
  const primaryMember: WorkspaceMember = owner
    ? { ...owner }
    : createDefaultOwnerMember();

  return {
    schemaVersion: 3,
    lastSavedAt: now,
    layoutPreferences: {
      board: { ...DEFAULT_BOARD_LAYOUT },
    },
    workspace: {
      id: 'ws-production-local',
      name: "Director's Ghost Studio",
      demoMode: false,
      creditBalance: 0,
      creditLimit: 0,
      members: [primaryMember],
      createdAt: now,
    },
    projects: [],
    usageLedger: [],
    auditLog: [],
    notifications: [],
    notificationPreferences: {},
  };
}
