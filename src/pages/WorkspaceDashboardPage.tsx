import React, { useMemo, useState } from 'react';
import {
  FolderKanban,
  Plus,
  LayoutGrid,
  List,
  Search,
  CheckCircle2,
  Clock,
  Users,
  Activity,
  ArrowUpRight,
  FileText,
  Compass,
  Clapperboard,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { canEditScript, canEditShots } from '../lib/permissions';
import { computeProjectMetrics, formatRuntimeMMSS } from '../lib/projectMetrics';
import { getProjectStill } from '../lib/demoStills';
import { NewProjectDialog } from '../components/shell/NewProjectDialog';
import { BrandMark } from '../components/ui/BrandLogo';

type ViewMode = 'cards' | 'table';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export const WorkspaceDashboardPage: React.FC = () => {
  const { db, currentUser, storageBackend, navigate, openWalkthrough, loadSampleScene } = useStudio();
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [query, setQuery] = useState('');
  const [newProjectOpen, setNewProjectOpen] = useState(false);

  const canCreate = canEditScript(currentUser.role) || canEditShots(currentUser.role);

  const projectsWithMetrics = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (db?.projects ?? []).filter((p) => {
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.genre.toLowerCase().includes(q) ||
        p.logline.toLowerCase().includes(q)
      );
    });
    return list.map((project) => ({
      project,
      metrics: computeProjectMetrics(project),
    }));
  }, [db?.projects, query]);

  const workspaceTotals = useMemo(() => {
    const all = (db?.projects ?? []).map((p) => ({
      project: p,
      metrics: computeProjectMetrics(p),
    }));
    const totalShots = all.reduce((s, item) => s + item.project.shots.length, 0);
    const totalPending = all.reduce((s, item) => s + item.metrics.pendingApprovals, 0);
    const avgCompletion =
      all.length > 0
        ? Math.round(
            all.reduce((s, item) => s + item.metrics.completionPercent, 0) / all.length
          )
        : 0;
    return { totalShots, totalPending, avgCompletion };
  }, [db?.projects]);

  const recentWorkspaceActivity = useMemo(() => {
    if (!db) return [];
    const memberMap = new Map(db.workspace.members.map((m) => [m.id, m]));
    return db.projects
      .flatMap((p) =>
        p.activities.map((act) => ({
          ...act,
          projectTitle: p.title,
          actor: memberMap.get(act.actorId),
        }))
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 14);
  }, [db]);

  if (!db) return null;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Sub-Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <FolderKanban size={14} className="text-[var(--accent-amber)] shrink-0" />
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            {`Workspace Dashboard — ${db.workspace.name}`}
          </span>
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)] hidden sm:inline">
            {`${db.projects.length} PRODUCTIONS · ${storageBackend.toUpperCase()}`}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <Search
              size={13}
              className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              type="text"
              aria-label="Filter Workspace Projects"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter productions…"
              className="h-[24px] w-44 pl-7 pr-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-amber)]"
            />
          </div>

          <div className="flex items-center bg-[var(--surface-well)] border border-[var(--divider-dark)] rounded-[var(--radius-sm)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-label="Cards View"
              className={`h-[20px] px-2 rounded-[2px] flex items-center gap-1 text-[11px] cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid size={12} />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table View"
              className={`h-[20px] px-2 rounded-[2px] flex items-center gap-1 text-[11px] cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List size={12} />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => openWalkthrough(0)}
            title="Start First-Time Walkthrough"
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Compass size={12} className="text-[var(--accent-amber)]" />
            <span className="hidden sm:inline">Guide</span>
          </button>

          <button
            type="button"
            disabled={!canCreate}
            onClick={() => setNewProjectOpen(true)}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus size={13} />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Split */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left/Center: KPI Strip + Projects Cards/Table */}
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-4 space-y-4">
          {/* Dense KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)]">
              <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                Productions
              </div>
              <div className="font-mono-tech text-[18px] font-semibold text-[var(--text-primary)] mt-0.5">
                {db.projects.length}
              </div>
            </div>
            <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)]">
              <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                Avg Completion
              </div>
              <div className="font-mono-tech text-[18px] font-semibold text-[var(--accent-amber)] mt-0.5">
                {`${workspaceTotals.avgCompletion}%`}
              </div>
            </div>
            <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)]">
              <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                Pending Approvals
              </div>
              <div className="font-mono-tech text-[18px] font-semibold text-[var(--text-primary)] mt-0.5">
                {workspaceTotals.totalPending}
              </div>
            </div>
            <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)]">
              <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                Total Shots · Scenes
              </div>
              <div className="font-mono-tech text-[14px] font-semibold text-[var(--text-primary)] mt-1">
                {`${workspaceTotals.totalShots} SHOTS · ${db.projects.reduce((sum, p) => sum + p.scenes.length, 0)} SC`}
              </div>
            </div>
          </div>

          {/* Projects List: Cards or Table */}
          {db.projects.length === 0 ? (
            <div className="p-10 rounded-[4px] bg-[var(--surface-panel)] border border-dashed border-[#2d2d39] flex flex-col items-center text-center gap-4">
              <BrandMark size={44} />
              <div className="space-y-1.5 max-w-lg">
                <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[#f5f5f7]">
                  Start your first production
                </h2>
                <p className="text-[13px] text-[#9a9aa6] leading-relaxed">
                  Create a fresh slate or paste a Fountain screenplay directly in the dialog. Your scripts, visual bibles, storyboards, and exports stay private in local browser storage.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono-tech text-[#8f8f9a]">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#101014] border border-[#24242e]">
                  <FileText size={11} className="text-[#e8a33d]" />
                  <span>FOUNTAIN · FDX · TXT · PDF · DOCX</span>
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => setNewProjectOpen(true)}
                    className="h-[36px] px-5 rounded-[3px] bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-strong)] text-[#111113] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus size={14} />
                    <span>Create First Production</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const pid = loadSampleScene();
                    navigate({ name: 'project', projectId: pid, stage: 'board' });
                    openWalkthrough(0);
                  }}
                  className="h-[36px] px-5 rounded-[3px] border border-[#3a3a46] bg-[#16161d] hover:border-[var(--accent-amber)] text-[#f2f2f4] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Clapperboard size={14} className="text-[var(--accent-amber)]" />
                  <span>Load Sample Scene &amp; Tour</span>
                </button>
              </div>
            </div>
          ) : projectsWithMetrics.length === 0 ? (
            <div className="p-8 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] text-center text-[12px] text-[var(--text-muted)]">
              No productions match &ldquo;{query}&rdquo;.
            </div>
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
              {projectsWithMetrics.map(({ project, metrics }) => {
                const still = getProjectStill(project.id, project.title);
                const latestActivity = project.activities[0];
                return (
                  <article
                    key={project.id}
                    className="group rounded-[3px] bg-[var(--surface-panel)] border border-[#2a2a33] hover:border-[var(--accent-amber)]/80 flex flex-col overflow-hidden transition-colors"
                  >
                    <div className="relative aspect-[16/8.2] w-full overflow-hidden bg-[#0b0b0e]">
                      <img
                        src={still.src}
                        alt={still.alt}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.04]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-panel)] via-[var(--surface-panel)]/20 to-transparent" />
                      <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-[10px] font-mono-tech tabular-nums text-[#f2f2f4]">
                        <span>{project.genre.toUpperCase()}</span>
                        <span className="text-[var(--accent-amber)] font-semibold">{project.aspectRatio}</span>
                      </div>
                      <div className="absolute bottom-2 left-3 right-3">
                        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#f5f5f7] truncate">
                          {project.title}
                        </h2>
                      </div>
                    </div>

                    <div className="px-3 pt-1.5 pb-2 border-b border-[var(--divider-dark)]">
                      <p className="text-[11px] text-[var(--text-label)] line-clamp-2 leading-snug">
                        {project.logline}
                      </p>
                    </div>

                    <div className="p-2.5 space-y-2.5 text-[11px] flex-1 flex flex-col justify-between">
                      {/* Completion bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between font-mono-tech text-[10px]">
                          <span className="text-[var(--text-label)]">COMPLETION</span>
                          <span className="text-[var(--text-primary)] font-semibold">
                            {`${metrics.completionPercent}%`}
                          </span>
                        </div>
                        <div className="h-[5px] rounded-[2px] bg-[var(--surface-well)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--accent-amber)]"
                            style={{ width: `${metrics.completionPercent}%` }}
                          />
                        </div>
                      </div>

                      {/* Counts Row */}
                      <div className="grid grid-cols-3 gap-1.5 font-mono-tech text-[10px]">
                        <div className="px-2 py-1 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                          <div className="text-[var(--text-muted)]">SCENES</div>
                          <div className="text-[var(--text-primary)] font-semibold">
                            {project.scenes.length}
                          </div>
                        </div>
                        <div className="px-2 py-1 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                          <div className="text-[var(--text-muted)]">SHOTS</div>
                          <div className="text-[var(--text-primary)] font-semibold">
                            {`${project.shots.length} (${formatRuntimeMMSS(metrics.estRuntimeSec)})`}
                          </div>
                        </div>
                        <div className="px-2 py-1 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                          <div className="text-[var(--text-muted)]">PENDING</div>
                          <div
                            className={`font-semibold ${
                              metrics.pendingApprovals > 0
                                ? 'text-[var(--accent-amber)]'
                                : 'text-[var(--status-approved)]'
                            }`}
                          >
                            {metrics.pendingApprovals}
                          </div>
                        </div>
                      </div>

                      {/* Collaborators & Last Activity */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--divider-dark)]">
                        <div className="flex items-center -space-x-1">
                          {db.workspace.members.slice(0, 4).map((m) => (
                            <span
                              key={m.id}
                              title={`${m.name} (${m.role})`}
                              className="w-5 h-5 rounded-[2px] border border-[var(--surface-panel)] font-mono-tech text-[9px] font-bold flex items-center justify-center text-[#111113]"
                              style={{ backgroundColor: m.avatarColor }}
                            >
                              {m.initials}
                            </span>
                          ))}
                        </div>
                        <span className="font-mono-tech text-[10px] text-[var(--text-muted)] truncate">
                          {latestActivity
                            ? `${latestActivity.action} · ${formatShortDate(latestActivity.createdAt)}`
                            : `Updated ${formatShortDate(project.updatedAt)}`}
                        </span>
                      </div>

                      {/* Open Stage Actions */}
                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            navigate({
                              name: 'project',
                              projectId: project.id,
                              stage: 'overview',
                            })
                          }
                          className="h-[26px] rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <span>Overview</span>
                          <ArrowUpRight size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigate({
                              name: 'project',
                              projectId: project.id,
                              stage: 'script',
                            })
                          }
                          className="h-[26px] rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] font-medium cursor-pointer"
                        >
                          Script
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigate({
                              name: 'project',
                              projectId: project.id,
                              stage: 'board',
                            })
                          }
                          className="h-[26px] rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] hover:bg-[var(--accent-amber-strong)] cursor-pointer"
                        >
                          Board
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] overflow-hidden">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[var(--surface-header)] border-b border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-label)]">
                    <th className="p-2.5">PRODUCTION</th>
                    <th className="p-2.5">ASPECT</th>
                    <th className="p-2.5">SCENES / SHOTS</th>
                    <th className="p-2.5">COMPLETION</th>
                    <th className="p-2.5">PENDING</th>
                    <th className="p-2.5">UPDATED</th>
                    <th className="p-2.5 text-right">OPEN</th>
                  </tr>
                </thead>
                <tbody>
                  {projectsWithMetrics.map(({ project, metrics }) => (
                    <tr
                      key={project.id}
                      className="border-b border-[var(--divider-dark)] hover:bg-[var(--surface-header)]/40"
                    >
                      <td className="p-2.5">
                        <div className="font-semibold text-[12px] text-[var(--text-primary)]">
                          {project.title}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {project.genre} · {project.lifecycleState.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="p-2.5 font-mono-tech text-[var(--accent-amber)]">
                        {project.aspectRatio}
                      </td>
                      <td className="p-2.5 font-mono-tech text-[var(--text-primary)]">
                        {`${project.scenes.length} SC · ${project.shots.length} SHOTS`}
                      </td>
                      <td className="p-2.5 font-mono-tech">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-[5px] rounded-[2px] bg-[var(--surface-well)] overflow-hidden">
                            <div
                              className="h-full bg-[var(--accent-amber)]"
                              style={{ width: `${metrics.completionPercent}%` }}
                            />
                          </div>
                          <span>{`${metrics.completionPercent}%`}</span>
                        </div>
                      </td>
                      <td className="p-2.5 font-mono-tech">
                        {metrics.pendingApprovals > 0 ? (
                          <span className="text-[var(--accent-amber)] inline-flex items-center gap-1">
                            <Clock size={11} />
                            {metrics.pendingApprovals}
                          </span>
                        ) : (
                          <span className="text-[var(--status-approved)] inline-flex items-center gap-1">
                            <CheckCircle2 size={11} />
                            0
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 font-mono-tech text-[var(--text-muted)]">
                        {formatShortDate(project.updatedAt)}
                      </td>
                      <td className="p-2.5 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            navigate({
                              name: 'project',
                              projectId: project.id,
                              stage: 'overview',
                            })
                          }
                          className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] cursor-pointer"
                        >
                          Overview
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigate({
                              name: 'project',
                              projectId: project.id,
                              stage: 'board',
                            })
                          }
                          className="h-[22px] px-2 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] cursor-pointer"
                        >
                          Board
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>

        {/* Right Rail: Collaborators + Cross-Project Activity */}
        <aside className="w-[310px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0">
          <div className="p-3 border-b border-[var(--divider-dark)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] inline-flex items-center gap-1.5">
                <Users size={12} className="text-[var(--accent-amber)]" />
                <span>{`Collaborators (${db.workspace.members.length})`}</span>
              </span>
              <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                ACTIVE: {currentUser.role.toUpperCase()}
              </span>
            </div>
            <div className="space-y-1">
              {db.workspace.members.map((m) => (
                <div
                  key={m.id}
                  className="px-2 py-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-5 h-5 rounded-[2px] font-mono-tech text-[9px] font-bold flex items-center justify-center text-[#111113] shrink-0"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {m.initials}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                        {m.name}
                      </div>
                      <div className="font-mono-tech text-[9px] text-[var(--text-muted)] truncate">
                        {m.department}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-tech text-[10px] text-[var(--accent-amber)] shrink-0">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="h-[28px] shrink-0 px-3 panel-header-bar flex items-center gap-1.5">
            <Activity size={12} className="text-[var(--accent-amber)]" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Recent Activity
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
            {recentWorkspaceActivity.length === 0 ? (
              <div className="p-4 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-dashed border-[var(--divider-dark)] text-center text-[11px] text-[var(--text-muted)] leading-relaxed">
                No activity yet. Create a project or import a script to begin tracking production history.
              </div>
            ) : (
              recentWorkspaceActivity.map((ev) => (
                <div
                  key={ev.id}
                  className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-0.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)] truncate">
                      {ev.actor?.name ?? ev.actorId}
                    </span>
                    <span className="font-mono-tech text-[9px] text-[var(--text-muted)] shrink-0">
                      {formatShortDate(ev.createdAt)}
                    </span>
                  </div>
                  <div className="text-[var(--text-label)]">
                    {ev.action}{' '}
                    <span className="text-[var(--accent-amber)]">{ev.targetLabel}</span>
                  </div>
                  <div className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                    {ev.projectTitle}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      <NewProjectDialog open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
    </div>
  );
};
