import { describe, it, expect } from 'vitest';
import {
  ALL_ROLES,
  canApprove,
  canComment,
  canEditDevelop,
  canEditScript,
  canEditShots,
  canExport,
  canLock,
  canManageMembers,
  canManageShares,
  canRunAIJobs,
  canView,
} from '../lib/permissions';

describe('RBAC permissions', () => {
  it('allows every role to view', () => {
    for (const role of ALL_ROLES) {
      expect(canView(role)).toBe(true);
    }
  });

  it('restricts Viewer to read-only access', () => {
    expect(canEditScript('Viewer')).toBe(false);
    expect(canEditShots('Viewer')).toBe(false);
    expect(canRunAIJobs('Viewer')).toBe(false);
    expect(canEditDevelop('Viewer')).toBe(false);
    expect(canApprove('Viewer')).toBe(false);
    expect(canLock('Viewer')).toBe(false);
    expect(canComment('Viewer')).toBe(false);
    expect(canManageMembers('Viewer')).toBe(false);
    expect(canManageShares('Viewer')).toBe(false);
    expect(canExport('Viewer')).toBe(false);
  });

  it('allows Reviewer to comment and approve, but not edit or lock', () => {
    expect(canComment('Reviewer')).toBe(true);
    expect(canApprove('Reviewer')).toBe(true);
    expect(canEditShots('Reviewer')).toBe(false);
    expect(canEditScript('Reviewer')).toBe(false);
    expect(canLock('Reviewer')).toBe(false);
    expect(canExport('Reviewer')).toBe(false);
  });

  it('allows Cinematographer to edit shots/develop and run AI jobs, but not lock or manage members', () => {
    expect(canEditShots('Cinematographer')).toBe(true);
    expect(canEditDevelop('Cinematographer')).toBe(true);
    expect(canRunAIJobs('Cinematographer')).toBe(true);
    expect(canLock('Cinematographer')).toBe(false);
    expect(canManageMembers('Cinematographer')).toBe(false);
  });

  it('grants Director creative and approval control without member management', () => {
    expect(canEditScript('Director')).toBe(true);
    expect(canEditShots('Director')).toBe(true);
    expect(canApprove('Director')).toBe(true);
    expect(canLock('Director')).toBe(true);
    expect(canManageMembers('Director')).toBe(false);
  });

  it('grants Owner full permissions', () => {
    expect(canEditScript('Owner')).toBe(true);
    expect(canEditShots('Owner')).toBe(true);
    expect(canApprove('Owner')).toBe(true);
    expect(canLock('Owner')).toBe(true);
    expect(canManageMembers('Owner')).toBe(true);
    expect(canManageShares('Owner')).toBe(true);
    expect(canExport('Owner')).toBe(true);
  });
});
