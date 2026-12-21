import type { Role } from '../types/studio';

export type Capability =
  | 'view'
  | 'edit_script'
  | 'edit_shots'
  | 'run_ai_jobs'
  | 'edit_develop'
  | 'approve'
  | 'lock'
  | 'comment'
  | 'manage_members'
  | 'manage_shares'
  | 'export';

const ROLE_CAPABILITIES: Record<Role, ReadonlyArray<Capability>> = {
  Owner: [
    'view',
    'edit_script',
    'edit_shots',
    'run_ai_jobs',
    'edit_develop',
    'approve',
    'lock',
    'comment',
    'manage_members',
    'manage_shares',
    'export',
  ],
  Director: [
    'view',
    'edit_script',
    'edit_shots',
    'run_ai_jobs',
    'edit_develop',
    'approve',
    'lock',
    'comment',
    'manage_shares',
    'export',
  ],
  Cinematographer: [
    'view',
    'edit_shots',
    'run_ai_jobs',
    'edit_develop',
    'comment',
    'export',
  ],
  Producer: [
    'view',
    'edit_script',
    'approve',
    'lock',
    'comment',
    'manage_members',
    'manage_shares',
    'export',
  ],
  Reviewer: ['view', 'approve', 'comment'],
  Viewer: ['view'],
};

export const ALL_ROLES: ReadonlyArray<Role> = [
  'Owner',
  'Director',
  'Cinematographer',
  'Producer',
  'Reviewer',
  'Viewer',
];

export function hasCapability(role: Role, capability: Capability): boolean {
  return ROLE_CAPABILITIES[role].includes(capability);
}

export const canView = (role: Role): boolean => hasCapability(role, 'view');
export const canEditScript = (role: Role): boolean => hasCapability(role, 'edit_script');
export const canEditShots = (role: Role): boolean => hasCapability(role, 'edit_shots');
export const canRunAIJobs = (role: Role): boolean => hasCapability(role, 'run_ai_jobs');
export const canEditDevelop = (role: Role): boolean => hasCapability(role, 'edit_develop');
export const canApprove = (role: Role): boolean => hasCapability(role, 'approve');
export const canLock = (role: Role): boolean => hasCapability(role, 'lock');
export const canComment = (role: Role): boolean => hasCapability(role, 'comment');
export const canManageMembers = (role: Role): boolean => hasCapability(role, 'manage_members');
export const canManageShares = (role: Role): boolean => hasCapability(role, 'manage_shares');
export const canExport = (role: Role): boolean => hasCapability(role, 'export');
export const canExportApprovedOnly = (_role: Role): boolean => true;

export function resolveExportRbac(
  role: Role,
  requestedApprovedOnly: boolean
): { allowed: boolean; effectiveApprovedOnly: boolean; notice?: string } {
  if (canExport(role)) {
    return { allowed: true, effectiveApprovedOnly: requestedApprovedOnly };
  }
  if (!requestedApprovedOnly) {
    return {
      allowed: false,
      effectiveApprovedOnly: true,
      notice: `${role} role can export approved/locked shots only. Enable "Approved / Locked Only".`,
    };
  }
  return {
    allowed: true,
    effectiveApprovedOnly: true,
    notice: `${role} role restricted to approved/locked shots only.`,
  };
}

export function getRoleDescription(role: Role): string {
  switch (role) {
    case 'Owner':
      return 'Full workspace, creative, approval, lock, member, and export control.';
    case 'Director':
      return 'Creative authority: edit scripts/shots/bibles, run AI jobs, approve, lock, and export.';
    case 'Cinematographer':
      return 'Camera & visual lead: edit shots, bibles, and run AI jobs; cannot lock or manage members.';
    case 'Producer':
      return 'Production lead: edit script/schedule, approve/lock, manage members/shares, and export.';
    case 'Reviewer':
      return 'Review only: inspect scenes, leave timestamped comments, and submit approvals.';
    case 'Viewer':
      return 'Read-only access across all stages; editing, commenting, and exporting are disabled.';
  }
}

export function getCapabilitiesForRole(role: Role): ReadonlyArray<Capability> {
  return ROLE_CAPABILITIES[role];
}
