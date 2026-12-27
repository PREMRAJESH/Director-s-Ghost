import React, { useMemo, useRef, useState } from 'react';
import {
  Settings,
  Users,
  CreditCard,
  Sliders,
  History,
  Database,
  UserPlus,
  Trash2,
  Download,
  Upload,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import {
  ALL_ROLES,
  canEditScript,
  canEditShots,
  canManageMembers,
  getCapabilitiesForRole,
  getRoleDescription,
  type Capability,
} from '../lib/permissions';
import {
  appendAuditEntries,
  buildAuditEntry,
  changeMemberRoleGuarded,
  exportAuditLogCsv,
  getMemberNotificationPrefs,
  inviteSimulatedMember,
  removeMemberGuarded,
  updateMemberNotificationPrefs,
} from '../lib/collaboration/auditAndMembers';
import { validateAndParseWorkspaceBackup } from '../lib/security/safeJsonImport';
import { CustomSelect, CustomTextArea, CustomTextInput } from '../components/ui/NleControls';
import type {
  AuditCategory,
  NotificationPreferences,
  Project,
  Role,
  StudioDatabase,
} from '../types/studio';

type SettingsTab = 'members' | 'credits' | 'project' | 'audit' | 'data';

const CAPABILITY_LABELS: Record<Capability, string> = {
  view: 'View',
  edit_script: 'Edit Script',
  edit_shots: 'Edit Shots',
  run_ai_jobs: 'Run AI Jobs',
  edit_develop: 'Edit Bibles',
  approve: 'Approve',
  lock: 'Lock',
  comment: 'Comment',
  manage_members: 'Members',
  manage_shares: 'Share Links',
  export: 'Export',
};

const ALL_CAPABILITIES: Capability[] = [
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
];

const AUDIT_CATEGORIES: { value: 'all' | AuditCategory; label: string }[] = [
  { value: 'all', label: 'All Categories' },
  { value: 'edit', label: 'Edits' },
  { value: 'approval', label: 'Approvals' },
  { value: 'comment', label: 'Comments' },
  { value: 'share_link', label: 'Share Links' },
  { value: 'role_change', label: 'Roles & Members' },
  { value: 'export', label: 'Exports' },
  { value: 'job', label: 'Jobs' },
  { value: 'settings', label: 'Settings' },
  { value: 'system', label: 'System' },
];

function triggerTextDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SettingsPage: React.FC = () => {
  const { db, activeProject, currentUser, updateDb, resetDemoData } = useStudio();
  const [tab, setTab] = useState<SettingsTab>('members');

  // Member invite form state
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteDept, setInviteDept] = useState('Camera');
  const [inviteRole, setInviteRole] = useState<Role>('Reviewer');
  const [memberError, setMemberError] = useState<string | null>(null);
  const [memberNotice, setMemberNotice] = useState<string | null>(null);

  // Credits filters
  const [creditProjectFilter, setCreditProjectFilter] = useState<string>('all');
  const [creditKindFilter, setCreditKindFilter] = useState<string>('all');

  // Audit filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<'all' | AuditCategory>('all');
  const [auditProjectFilter, setAuditProjectFilter] = useState<'all' | 'active'>('all');

  // Data import state
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [dataNotice, setDataNotice] = useState<string | null>(null);

  const ledger = useMemo(() => db?.usageLedger ?? [], [db?.usageLedger]);
  const creditKinds = useMemo(() => {
    const kinds = new Set(ledger.map((item) => item.kind));
    return ['all', ...Array.from(kinds)];
  }, [ledger]);

  const filteredLedger = useMemo(() => {
    return ledger.filter((item) => {
      if (creditProjectFilter !== 'all' && item.projectId !== creditProjectFilter) return false;
      if (creditKindFilter !== 'all' && item.kind !== creditKindFilter) return false;
      return true;
    });
  }, [ledger, creditProjectFilter, creditKindFilter]);

  const auditEntries = useMemo(() => {
    const raw = [...(db?.auditLog ?? [])].sort((a, b) => b.sequence - a.sequence);
    const q = auditSearch.trim().toLowerCase();
    return raw.filter((e) => {
      if (auditProjectFilter === 'active' && activeProject && e.projectId !== activeProject.id) {
        return false;
      }
      if (auditCategoryFilter !== 'all' && e.category !== auditCategoryFilter) return false;
      if (!q) return true;
      return (
        e.actorName.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q) ||
        e.entityLabel.toLowerCase().includes(q) ||
        e.beforeSummary.toLowerCase().includes(q) ||
        e.afterSummary.toLowerCase().includes(q)
      );
    });
  }, [db?.auditLog, auditSearch, auditCategoryFilter, auditProjectFilter, activeProject]);

  if (!db || !activeProject) return null;

  const allowMembers = canManageMembers(currentUser.role);
  const allowProjectEdit = canEditShots(currentUser.role) || canEditScript(currentUser.role);
  const userNotifPrefs = getMemberNotificationPrefs(db, currentUser.id);

  const handleInviteMember = () => {
    setMemberError(null);
    setMemberNotice(null);
    const res = inviteSimulatedMember(
      db,
      {
        name: inviteName,
        email: inviteEmail,
        department: inviteDept,
        role: inviteRole,
      },
      currentUser
    );
    if (!res.ok) {
      setMemberError(res.error ?? 'Could not invite member.');
      return;
    }
    updateDb(() => res.db, true);
    setInviteName('');
    setInviteEmail('');
    setMemberNotice(`Added simulated collaborator ${res.member?.name} (${res.member?.role}).`);
  };

  const handleRoleChange = (memberId: string, newRole: Role) => {
    setMemberError(null);
    setMemberNotice(null);
    const res = changeMemberRoleGuarded(db, memberId, newRole, currentUser);
    if (!res.ok) {
      setMemberError(res.error ?? 'Cannot change member role.');
      return;
    }
    updateDb(() => res.db, true);
  };

  const handleRemoveMember = (memberId: string) => {
    setMemberError(null);
    setMemberNotice(null);
    const res = removeMemberGuarded(db, memberId, currentUser);
    if (!res.ok) {
      setMemberError(res.error ?? 'Cannot remove member.');
      return;
    }
    updateDb(() => res.db, true);
  };

  const updateProjectField = <K extends keyof Project>(field: K, value: Project[K]) => {
    if (!allowProjectEdit) return;
    const prevValue = activeProject[field];
    if (prevValue === value) return;
    updateDb((prev) => {
      let nextDb: StudioDatabase = {
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id
            ? { ...p, [field]: value, updatedAt: new Date().toISOString() }
            : p
        ),
      };
      const audit = buildAuditEntry({
        db: nextDb,
        projectId: activeProject.id,
        actor: currentUser,
        category: 'settings',
        action: `updated project ${String(field)}`,
        entityType: 'project',
        entityId: activeProject.id,
        entityLabel: activeProject.title,
        beforeSummary: String(prevValue ?? ''),
        afterSummary: String(value ?? ''),
      });
      nextDb = appendAuditEntries(nextDb, [audit]);
      return nextDb;
    });
  };

  const toggleNotifPref = (key: keyof NotificationPreferences) => {
    updateDb((prev) => {
      const cur = getMemberNotificationPrefs(prev, currentUser.id);
      const nextVal = !cur[key];
      let nextDb = updateMemberNotificationPrefs(prev, currentUser.id, { [key]: nextVal });
      const audit = buildAuditEntry({
        db: nextDb,
        projectId: activeProject.id,
        actor: currentUser,
        category: 'settings',
        action: `updated notification preference (${key})`,
        entityType: 'notification_preferences',
        entityId: currentUser.id,
        entityLabel: currentUser.name,
        beforeSummary: String(cur[key]),
        afterSummary: String(nextVal),
      });
      nextDb = appendAuditEntries(nextDb, [audit]);
      return nextDb;
    }, false);
  };

  const handleExportDemoJson = () => {
    setDataError(null);
    const payload = JSON.stringify(db, null, 2);
    triggerTextDownload(
      `directors-ghost-workspace-${new Date().toISOString().slice(0, 10)}.json`,
      payload,
      'application/json'
    );
    updateDb((prev) => {
      const audit = buildAuditEntry({
        db: prev,
        projectId: activeProject.id,
        actor: currentUser,
        category: 'export',
        action: 'exported workspace JSON backup',
        entityType: 'workspace',
        entityId: prev.workspace.id,
        entityLabel: prev.workspace.name,
        beforeSummary: `${prev.projects.length} projects`,
        afterSummary: 'Downloaded JSON snapshot',
      });
      return appendAuditEntries(prev, [audit]);
    }, false);
    setDataNotice('Workspace JSON exported cleanly.');
  };

  const handleImportDemoJson = async (file: File) => {
    setDataError(null);
    setDataNotice(null);
    try {
      const raw = await file.text();
      const validated = validateAndParseWorkspaceBackup(raw);

      updateDb((prev) => {
        // Never blindly merge untrusted payloads; replace validated workspace state while preserving local append-only audit history.
        let nextDb: StudioDatabase = {
          ...validated,
          lastSavedAt: new Date().toISOString(),
          auditLog: prev.auditLog ?? [],
        };
        const audit = buildAuditEntry({
          db: nextDb,
          projectId: validated.projects[0]?.id ?? activeProject.id,
          actor: currentUser,
          category: 'system',
          action: 'imported validated workspace JSON backup',
          entityType: 'workspace',
          entityId: validated.workspace.id,
          entityLabel: validated.workspace.name,
          beforeSummary: `${prev.projects.length} projects`,
          afterSummary: `${validated.projects.length} projects from ${file.name}`,
        });
        nextDb = appendAuditEntries(nextDb, [audit]);
        return nextDb;
      }, false);
      setDataNotice(`Imported ${validated.projects.length} validated project(s) from ${file.name}.`);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to validate workspace JSON.');
    }
  };

  const totalLedgerCredits = filteredLedger.reduce((sum, item) => sum + item.credits, 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Sub-Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Settings size={14} className="text-[var(--accent-amber)] shrink-0" />
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            Workspace &amp; Project Settings — {activeProject.title}
          </span>
        </div>
        <span className="font-mono-tech text-[10px] text-[var(--text-label)] shrink-0">
          ACTIVE ROLE: {currentUser.role.toUpperCase()}
          {!allowMembers ? ' (MEMBER EDITS REQUIRE OWNER OR PRODUCER)' : ''}
        </span>
      </div>

      {/* Main Split: Category Rail + Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside className="w-[220px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] p-2 space-y-1">
          {(
            [
              ['members', 'Members & Roles', Users],
              ['project', 'Project & Alerts', Sliders],
              ['credits', 'Usage & Credits', CreditCard],
              ['audit', 'Audit & Versions', History],
              ['data', 'Data & Architecture', Database],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`w-full h-[30px] px-2.5 rounded-[var(--radius-sm)] flex items-center gap-2 text-[12px] cursor-pointer ${
                tab === id
                  ? 'bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </aside>

        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-4">
          {tab === 'members' && (
            <div className="max-w-5xl space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Studio Collaborators ({db.workspace.members.length})
                </span>
                <span className="px-2 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[10px] text-[var(--accent-amber-strong)]">
                  SIMULATED, NOT ENFORCED · CLIENT-ONLY RBAC
                </span>
              </div>

              {memberError && (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[var(--status-failed)] text-[11px] text-[var(--text-primary)] flex items-center gap-2">
                  <AlertTriangle size={13} className="text-[var(--status-failed)] shrink-0" />
                  <span>{memberError}</span>
                </div>
              )}
              {memberNotice && (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--status-approved-dim)] border border-[var(--status-approved)] text-[11px] text-[var(--text-primary)]">
                  {memberNotice}
                </div>
              )}

              {/* Collaborators Table */}
              <div className="rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] overflow-hidden">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[var(--surface-header)] border-b border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-label)]">
                      <th className="p-2.5">MEMBER</th>
                      <th className="p-2.5">EMAIL</th>
                      <th className="p-2.5">DEPARTMENT</th>
                      <th className="p-2.5 w-[160px]">ROLE</th>
                      <th className="p-2.5 w-[90px] text-right">ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {db.workspace.members.map((m) => (
                      <tr key={m.id} className="border-b border-[var(--divider-dark)]">
                        <td className="p-2.5 font-medium text-[var(--text-primary)]">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-6 h-6 rounded-[2px] font-mono-tech text-[10px] font-bold flex items-center justify-center text-[#111113] shrink-0"
                              style={{ backgroundColor: m.avatarColor }}
                            >
                              {m.initials}
                            </span>
                            <span>{m.name}</span>
                          </div>
                        </td>
                        <td className="p-2.5 font-mono-tech text-[11px] text-[var(--text-label)]">
                          {m.email}
                        </td>
                        <td className="p-2.5 text-[11px] text-[var(--text-label)]">
                          {m.department}
                        </td>
                        <td className="p-2.5">
                          <CustomSelect<Role>
                            ariaLabel={`Role for ${m.name}`}
                            compact
                            disabled={!allowMembers}
                            value={m.role}
                            options={ALL_ROLES.map((r) => ({ value: r, label: r }))}
                            onChange={(role) => handleRoleChange(m.id, role)}
                          />
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            disabled={!allowMembers}
                            onClick={() => handleRemoveMember(m.id)}
                            title={`Remove ${m.name}`}
                            className="h-[24px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] text-[var(--status-failed)] hover:bg-[var(--status-failed-dim)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2 size={11} />
                            <span>Remove</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Simulated Invite Collaborator */}
              <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <UserPlus size={13} className="text-[var(--accent-amber)]" />
                    Invite Collaborator (Simulated)
                  </span>
                  <span className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                    NO EMAILS SENT · LOCAL WORKSPACE ONLY
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
                  <div className="space-y-1">
                    <span className="text-[10px] text-[var(--text-muted)]">Full Name</span>
                    <CustomTextInput
                      ariaLabel="Invite member name"
                      disabled={!allowMembers}
                      value={inviteName}
                      placeholder="e.g. Elena Park"
                      onChange={setInviteName}
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] text-[var(--text-muted)]">Email</span>
                    <CustomTextInput
                      ariaLabel="Invite member email"
                      disabled={!allowMembers}
                      value={inviteEmail}
                      placeholder="elena@studio.local"
                      onChange={setInviteEmail}
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] text-[var(--text-muted)]">Department</span>
                    <CustomTextInput
                      ariaLabel="Invite member department"
                      disabled={!allowMembers}
                      value={inviteDept}
                      onChange={setInviteDept}
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] text-[var(--text-muted)]">Role</span>
                    <CustomSelect<Role>
                      ariaLabel="Invite member role"
                      disabled={!allowMembers}
                      value={inviteRole}
                      options={ALL_ROLES.map((r) => ({ value: r, label: r }))}
                      onChange={setInviteRole}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!allowMembers}
                    onClick={handleInviteMember}
                    className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Add Member
                  </button>
                </div>
              </div>

              {/* Role-Capability Matrix Viewer */}
              <div className="rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] overflow-hidden">
                <div className="h-[28px] px-3 panel-header-bar flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-[var(--accent-amber)]" />
                    Role-Capability Matrix
                  </span>
                  <span className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                    READ-ONLY POLICY VIEWER
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[10px]">
                    <thead>
                      <tr className="border-b border-[var(--divider-dark)] font-mono-tech text-[9px] text-[var(--text-muted)]">
                        <th className="p-2">ROLE</th>
                        {ALL_CAPABILITIES.map((cap) => (
                          <th key={cap} className="p-2 text-center whitespace-nowrap">
                            {CAPABILITY_LABELS[cap]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {ALL_ROLES.map((role) => {
                        const caps = getCapabilitiesForRole(role);
                        return (
                          <tr
                            key={role}
                            title={getRoleDescription(role)}
                            className={`border-b border-[var(--divider-dark)] ${
                              role === currentUser.role ? 'bg-[var(--accent-amber-dim)]/40' : ''
                            }`}
                          >
                            <td className="p-2 font-mono-tech font-semibold text-[var(--text-primary)] whitespace-nowrap">
                              {role}
                            </td>
                            {ALL_CAPABILITIES.map((cap) => {
                              const allowed = caps.includes(cap);
                              return (
                                <td key={cap} className="p-2 text-center font-mono-tech">
                                  <span
                                    className={
                                      allowed
                                        ? 'text-[var(--status-approved)] font-bold'
                                        : 'text-[var(--text-muted)] opacity-45'
                                    }
                                  >
                                    {allowed ? '✓' : '—'}
                                  </span>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'project' && (
            <div className="max-w-3xl space-y-4">
              <div className="p-4 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-3">
                <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Project Configuration
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--text-label)]">Project Title</span>
                    <CustomTextInput
                      ariaLabel="Project Title"
                      disabled={!allowProjectEdit}
                      value={activeProject.title}
                      onChange={(v) => updateProjectField('title', v)}
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--text-label)]">Aspect Ratio</span>
                    <CustomSelect<'16:9' | '2.39:1' | '1.85:1'>
                      ariaLabel="Project Aspect Ratio"
                      disabled={!allowProjectEdit}
                      value={activeProject.aspectRatio}
                      options={[
                        { value: '2.39:1', label: '2.39:1 Scope' },
                        { value: '1.85:1', label: '1.85:1 Flat' },
                        { value: '16:9', label: '16:9 HD' },
                      ]}
                      onChange={(v) => updateProjectField('aspectRatio', v)}
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--text-label)]">Project Frame Rate (FPS)</span>
                    <CustomSelect<'24' | '25' | '30'>
                      ariaLabel="Project FPS"
                      disabled={!allowProjectEdit}
                      value={String(activeProject.fps ?? 24) as '24' | '25' | '30'}
                      options={[
                        { value: '24', label: '24 fps (Cinema)' },
                        { value: '25', label: '25 fps (PAL)' },
                        { value: '30', label: '30 fps (Broadcast)' },
                      ]}
                      onChange={(v) => updateProjectField('fps', Number(v) as 24 | 25 | 30)}
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[var(--text-label)]">
                      Default Shot Duration (sec)
                    </span>
                    <CustomSelect<'3' | '4' | '5' | '6' | '8'>
                      ariaLabel="Default Shot Duration"
                      disabled={!allowProjectEdit}
                      value={String(activeProject.defaultShotDurationSec ?? 4) as '3' | '4' | '5' | '6' | '8'}
                      options={[
                        { value: '3', label: '3.0s' },
                        { value: '4', label: '4.0s' },
                        { value: '5', label: '5.0s' },
                        { value: '6', label: '6.0s' },
                        { value: '8', label: '8.0s' },
                      ]}
                      onChange={(v) => updateProjectField('defaultShotDurationSec', Number(v))}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--text-label)]">Genre</span>
                  <CustomTextInput
                    ariaLabel="Project Genre"
                    disabled={!allowProjectEdit}
                    value={activeProject.genre}
                    onChange={(v) => updateProjectField('genre', v)}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] text-[var(--text-label)]">Logline</span>
                  <CustomTextArea
                    ariaLabel="Project Logline"
                    disabled={!allowProjectEdit}
                    rows={3}
                    value={activeProject.logline}
                    onChange={(v) => updateProjectField('logline', v)}
                  />
                </div>
              </div>

              {/* Per-User Notification Preferences */}
              <div className="p-4 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                    Notification Preferences — {currentUser.name}
                  </span>
                  <span className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                    SAVED PER COLLABORATOR
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      ['mentions', '@Mentions in Review notes'],
                      ['replies', 'Threaded replies to notes'],
                      ['approvals', 'Approval requests & invalidations'],
                      ['failedJobs', 'Failed generation or analysis jobs'],
                      ['staleExports', 'Stale Handoff export warnings'],
                    ] as const
                  ).map(([prefKey, label]) => (
                    <label
                      key={prefKey}
                      className="flex items-center justify-between p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-primary)] cursor-pointer"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={userNotifPrefs[prefKey]}
                        onChange={() => toggleNotifPref(prefKey)}
                        className="accent-[var(--accent-amber)] cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'credits' && (
            <div className="max-w-5xl space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)]">
                  <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    AVAILABLE CREDITS
                  </div>
                  <div className="font-mono-tech text-[18px] font-bold text-[var(--accent-amber)] mt-1">
                    {db.workspace.creditLimit > 0
                      ? `${db.workspace.creditBalance} / ${db.workspace.creditLimit}`
                      : 'Unlimited (Local)'}
                  </div>
                </div>
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)]">
                  <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    FILTERED CONSUMED
                  </div>
                  <div className="font-mono-tech text-[18px] font-bold text-[var(--text-primary)] mt-1">
                    {totalLedgerCredits} CR
                  </div>
                </div>
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)]">
                  <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    MODE
                  </div>
                  <div className="font-mono-tech text-[14px] font-semibold text-[var(--status-approved)] mt-1">
                    SIMULATED LEDGER (LOCAL)
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="w-[210px]">
                  <CustomSelect<string>
                    ariaLabel="Filter credits by project"
                    compact
                    value={creditProjectFilter}
                    options={[
                      { value: 'all', label: 'All Projects' },
                      ...db.projects.map((p) => ({ value: p.id, label: p.title })),
                    ]}
                    onChange={setCreditProjectFilter}
                  />
                </div>
                <div className="w-[180px]">
                  <CustomSelect<string>
                    ariaLabel="Filter credits by kind"
                    compact
                    value={creditKindFilter}
                    options={creditKinds.map((k) => ({
                      value: k,
                      label: k === 'all' ? 'All Job Kinds' : k,
                    }))}
                    onChange={setCreditKindFilter}
                  />
                </div>
              </div>

              <div className="rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] overflow-hidden">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[var(--surface-header)] border-b border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-label)]">
                      <th className="p-2.5">JOB / OPERATION</th>
                      <th className="p-2.5">PROJECT</th>
                      <th className="p-2.5">KIND</th>
                      <th className="p-2.5">CREDITS</th>
                      <th className="p-2.5">TIMESTAMP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLedger.map((entry) => (
                      <tr key={entry.id} className="border-b border-[var(--divider-dark)]">
                        <td className="p-2.5 text-[var(--text-primary)]">{entry.label}</td>
                        <td className="p-2.5 text-[var(--text-label)]">
                          {db.projects.find((p) => p.id === entry.projectId)?.title ?? entry.projectId}
                        </td>
                        <td className="p-2.5 font-mono-tech text-[var(--text-label)]">{entry.kind}</td>
                        <td className="p-2.5 font-mono-tech text-[var(--accent-amber)]">
                          -{entry.credits}
                        </td>
                        <td className="p-2.5 font-mono-tech text-[var(--text-muted)]">
                          {entry.createdAt.slice(0, 16).replace('T', ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="max-w-5xl space-y-4">
              {/* Immutable Audit Log */}
              <div className="rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] overflow-hidden">
                <div className="p-2.5 panel-header-bar flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                      Immutable Audit Log ({auditEntries.length})
                    </span>
                    <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--status-approved-dim)] border border-[var(--status-approved)] font-mono-tech text-[9px] text-[var(--status-approved)]">
                      APPEND-ONLY IN CODE · LOCAL STORAGE EDITABLE
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextDownload(
                        `audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
                        exportAuditLogCsv(auditEntries),
                        'text/csv;charset=utf-8'
                      )
                    }
                    className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download size={11} />
                    <span>Export Audit CSV</span>
                  </button>
                </div>

                <div className="p-2.5 border-b border-[var(--divider-dark)] grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[var(--surface-well)]">
                  <CustomTextInput
                    ariaLabel="Search audit log"
                    value={auditSearch}
                    placeholder="Filter actor, action, entity…"
                    onChange={setAuditSearch}
                  />
                  <CustomSelect<'all' | AuditCategory>
                    ariaLabel="Filter audit category"
                    compact
                    value={auditCategoryFilter}
                    options={AUDIT_CATEGORIES}
                    onChange={setAuditCategoryFilter}
                  />
                  <CustomSelect<'all' | 'active'>
                    ariaLabel="Filter audit scope"
                    compact
                    value={auditProjectFilter}
                    options={[
                      { value: 'all', label: 'All Projects' },
                      { value: 'active', label: `Active (${activeProject.title})` },
                    ]}
                    onChange={setAuditProjectFilter}
                  />
                </div>

                <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="border-b border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-muted)] bg-[var(--surface-header)]">
                        <th className="p-2">#</th>
                        <th className="p-2">TIME</th>
                        <th className="p-2">ACTOR</th>
                        <th className="p-2">CAT</th>
                        <th className="p-2">ACTION &amp; ENTITY</th>
                        <th className="p-2">BEFORE → AFTER</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditEntries.map((entry) => (
                        <tr key={entry.id} className="border-b border-[var(--divider-dark)]">
                          <td className="p-2 font-mono-tech text-[var(--text-muted)]">
                            {entry.sequence}
                          </td>
                          <td className="p-2 font-mono-tech text-[10px] text-[var(--text-muted)] whitespace-nowrap">
                            {entry.createdAt.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td className="p-2 text-[var(--text-primary)] whitespace-nowrap">
                            {entry.actorName}{' '}
                            <span className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                              ({entry.actorRole})
                            </span>
                          </td>
                          <td className="p-2 font-mono-tech text-[9px] text-[var(--accent-amber)] uppercase">
                            {entry.category}
                          </td>
                          <td className="p-2 text-[var(--text-primary)]">
                            {entry.action}{' '}
                            <span className="font-mono-tech text-[10px] text-[var(--text-label)]">
                              [{entry.entityLabel}]
                            </span>
                          </td>
                          <td className="p-2 font-mono-tech text-[10px] text-[var(--text-label)]">
                            {entry.beforeSummary} → {entry.afterSummary}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Project Version Snapshots */}
              <div className="rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] overflow-hidden">
                <div className="h-[28px] px-3 panel-header-bar flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    Project Version Snapshots ({activeProject.versionHistory.length})
                  </span>
                </div>
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-muted)]">
                      <th className="p-2">VER</th>
                      <th className="p-2">LABEL</th>
                      <th className="p-2">SUMMARY</th>
                      <th className="p-2">DATE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeProject.versionHistory.map((ver) => (
                      <tr key={ver.id} className="border-b border-[var(--divider-dark)]">
                        <td className="p-2 font-mono-tech text-[var(--accent-amber)]">
                          v{ver.versionNumber}
                        </td>
                        <td className="p-2 font-medium text-[var(--text-primary)]">{ver.label}</td>
                        <td className="p-2 text-[var(--text-label)]">{ver.summary}</td>
                        <td className="p-2 font-mono-tech text-[var(--text-muted)]">
                          {ver.createdAt.slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'data' && (
            <div className="max-w-4xl space-y-4">
              {dataError && (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[var(--status-failed)] text-[11px] text-[var(--text-primary)]">
                  {dataError}
                </div>
              )}
              {dataNotice && (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--status-approved-dim)] border border-[var(--status-approved)] text-[11px] text-[var(--text-primary)]">
                  {dataNotice}
                </div>
              )}

              <div className="p-4 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-3">
                <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Workspace Data Management
                </div>
                <p className="text-[11px] text-[var(--text-label)]">
                  Export the full local IndexedDB workspace snapshot as JSON, restore a saved JSON snapshot, or reset all seeded demo projects cleanly.
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleExportDemoJson}
                    className="h-[28px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Export Full Demo JSON</span>
                  </button>

                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImportDemoJson(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="h-[28px] px-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload size={13} />
                    <span>Import Demo JSON</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void resetDemoData();
                      setDataNotice('Demo workspace restored to seeded initial state.');
                    }}
                    className="h-[28px] px-3 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[var(--status-failed)] text-[11px] text-[var(--status-failed)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    <span>Reset Demo Workspace</span>
                  </button>
                </div>
              </div>

              {/* Local-First Architecture Panel */}
              <div className="p-4 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                <div className="flex items-center gap-2">
                  <Info size={14} className="text-[var(--accent-amber)]" />
                  <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                    Local-First Architecture — Security &amp; Storage Scope
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-label)] leading-relaxed">
                  Director&apos;s Ghost runs 100% offline-capable in your browser with zero external API keys, authentication servers, or required network calls:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  {[
                    ['AI & Frame Generation', 'MockAIProvider derives beats, coverage, and continuity checks deterministically from confirmed scripts; local SVG/Canvas frames and manifest assets are used instead of remote AI models.'],
                    ['Persistence & Blobs', 'Browser IndexedDB (with memory fallback) stores workspace state, audit history, and uploaded Develop reference images locally.'],
                    ['Authentication & RBAC', 'SIMULATED, not enforced: collaborator role switcher runs strictly in the browser so you can preview Owner, Director, Cinematographer, Producer, Reviewer, and Viewer workflows without a server.'],
                    ['Share Links & Passcodes', 'SIMULATED, not enforced: review links preview locally via #/review-link/<token> using SHA-256 passcode hashing, constant-time comparison, generic errors, and attempt lockout—not a substitute for server auth.'],
                    ['Audit Log Storage', 'Append-only in the repository layer, but stored in local browser IndexedDB which any user with DevTools can edit or clear.'],
                    ['Exports & Packaging', 'Storyboard PDF, Shot List PDF/CSV/XLSX, and Crew One-Sheet generate entirely client-side with formula-injection neutralization and zero remote fonts or assets.'],
                    ['Audio & Pre-Viz', 'Animatic timeline uses local Web Audio tone/bed placeholders and Three.js procedural geometry with zero external textures.'],
                  ].map(([title, desc]) => (
                    <div
                      key={title}
                      className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1"
                    >
                      <div className="font-mono-tech text-[10px] font-semibold text-[var(--accent-amber)] uppercase">
                        {title}
                      </div>
                      <div className="text-[var(--text-label)] leading-snug">{desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
