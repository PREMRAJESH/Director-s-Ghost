import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  GitCompare,
  History,
  BookmarkPlus,
  ArrowUpRight,
  FolderKanban,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { canEditScript, canEditShots } from '../lib/permissions';
import { computeProjectMetrics, formatRuntimeMMSS } from '../lib/projectMetrics';
import { computeLineDiff } from '../lib/textDiff';
import { CustomSelect, CustomTextInput } from '../components/ui/NleControls';
import type { ProjectVersionSnapshot } from '../types/studio';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export const OverviewPage: React.FC = () => {
  const { db, activeProject, currentUser, updateDb, navigate } = useStudio();

  const versions = useMemo(
    () => activeProject?.script.versions ?? [],
    [activeProject?.script.versions]
  );

  const defaultCompareId =
    activeProject?.script.currentVersionId ??
    versions[versions.length - 1]?.id ??
    '';
  const defaultBaseId =
    versions.length > 1
      ? versions[versions.length - 2]!.id
      : versions[0]?.id ?? '';

  const [baseVersionId, setBaseVersionId] = useState<string>(defaultBaseId);
  const [compareVersionId, setCompareVersionId] = useState<string>(defaultCompareId);
  const [changesOnly, setChangesOnly] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState('');

  const resolvedCompare =
    versions.find((v) => v.id === compareVersionId) ??
    versions[versions.length - 1];
  const resolvedBase =
    versions.find((v) => v.id === baseVersionId) ??
    (versions.length > 1 ? versions[versions.length - 2] : versions[0]);

  const diff = useMemo(() => {
    if (!resolvedBase || !resolvedCompare) {
      return { lines: [], addedCount: 0, removedCount: 0, unchangedCount: 0 };
    }
    return computeLineDiff(resolvedBase.rawText, resolvedCompare.rawText);
  }, [resolvedBase, resolvedCompare]);

  if (!db || !activeProject) return null;

  const metrics = computeProjectMetrics(activeProject);
  const canEdit = canEditShots(currentUser.role) || canEditScript(currentUser.role);
  const getMemberName = (id: string) =>
    db.workspace.members.find((m) => m.id === id)?.name ?? id;

  const displayedDiffLines = changesOnly
    ? diff.lines.filter((l) => l.kind !== 'unchanged')
    : diff.lines;

  const createSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const nextNum =
      activeProject.versionHistory.reduce(
        (max, snap) => Math.max(max, snap.versionNumber),
        0
      ) + 1;
    const label = snapshotLabel.trim() || `Production Checkpoint v${nextNum}`;
    const now = new Date().toISOString();

    const newSnap: ProjectVersionSnapshot = {
      id: `snap-${activeProject.id}-${nextNum}-${Date.now()}`,
      projectId: activeProject.id,
      versionNumber: nextNum,
      label,
      authorId: currentUser.id,
      createdAt: now,
      summary: `${activeProject.scenes.length} scenes, ${metrics.approvedShots + metrics.lockedShots}/${activeProject.shots.length} shots approved/locked (${metrics.completionPercent}% complete).`,
      diffItems: [
        `Script v${resolvedCompare?.versionNumber ?? 1}`,
        `Board Rev ${activeProject.boardRevision}`,
      ],
      approvedOnly: false,
    };

    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              updatedAt: now,
              versionHistory: [newSnap, ...p.versionHistory],
              activities: [
                {
                  id: `act-${p.id}-${Date.now()}`,
                  projectId: p.id,
                  actorId: currentUser.id,
                  action: 'saved project snapshot',
                  targetLabel: `v${nextNum} · ${label}`,
                  createdAt: now,
                },
                ...p.activities,
              ],
            }
          : p
      ),
    }));
    setSnapshotLabel('');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Sub-Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <LayoutDashboard size={14} className="text-[var(--accent-amber)] shrink-0" />
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            {`Overview · ${activeProject.title}`}
          </span>
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--accent-amber)]">
            {activeProject.aspectRatio}
          </span>
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)] uppercase hidden sm:inline">
            {activeProject.lifecycleState.replace(/_/g, ' ')}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate({ name: 'workspace' })}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FolderKanban size={12} />
            <span>Workspace</span>
          </button>
          <button
            type="button"
            onClick={() =>
              navigate({ name: 'project', projectId: activeProject.id, stage: 'script' })
            }
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] cursor-pointer"
          >
            Open Script
          </button>
          <button
            type="button"
            onClick={() =>
              navigate({ name: 'project', projectId: activeProject.id, stage: 'board' })
            }
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] hover:bg-[var(--accent-amber-strong)] cursor-pointer"
          >
            Open Board
          </button>
        </div>
      </div>

      {/* Top Stats + Stage Completion Strip */}
      <div className="shrink-0 bg-[var(--surface-panel)] border-b border-[var(--divider-dark)] p-3 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
            <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
              Scenes
            </div>
            <div className="font-mono-tech text-[16px] font-semibold text-[var(--text-primary)]">
              {activeProject.scenes.length}
            </div>
          </div>
          <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
            <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
              Shots
            </div>
            <div className="font-mono-tech text-[16px] font-semibold text-[var(--text-primary)]">
              {activeProject.shots.length}{' '}
              <span className="text-[10px] text-[var(--status-approved)]">
                ({metrics.approvedShots + metrics.lockedShots} OK)
              </span>
            </div>
          </div>
          <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
            <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
              Pages
            </div>
            <div className="font-mono-tech text-[16px] font-semibold text-[var(--text-primary)]">
              {activeProject.script.pageCount}
            </div>
          </div>
          <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
            <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
              Est. Runtime
            </div>
            <div className="font-mono-tech text-[16px] font-semibold text-[var(--accent-amber)]">
              {formatRuntimeMMSS(metrics.estRuntimeSec)}
            </div>
          </div>
          <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
            <div className="font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
              Characters
            </div>
            <div className="font-mono-tech text-[16px] font-semibold text-[var(--text-primary)]">
              {activeProject.characters.length}{' '}
              <span className="text-[10px] text-[var(--text-muted)]">
                ({activeProject.script.detectedCast.length} cast)
              </span>
            </div>
          </div>
        </div>

        {/* Stage Completion Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {metrics.stages.map((st) => (
            <button
              key={st.stage}
              type="button"
              onClick={() =>
                navigate({
                  name: 'project',
                  projectId: activeProject.id,
                  stage: st.stage,
                  developSection: st.stage === 'develop' ? 'characters' : undefined,
                })
              }
              className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] hover:border-[var(--accent-amber)] text-left space-y-1 cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between font-mono-tech text-[10px]">
                <span className="font-semibold uppercase text-[var(--text-primary)] inline-flex items-center gap-1">
                  <span>{st.label}</span>
                  <ArrowUpRight size={10} className="text-[var(--text-muted)]" />
                </span>
                <span className="text-[var(--accent-amber)] font-semibold">
                  {`${st.percent}%`}
                </span>
              </div>
              <div className="h-[4px] rounded-[2px] bg-[var(--surface-panel)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent-amber)]"
                  style={{ width: `${st.percent}%` }}
                />
              </div>
              <div className="font-mono-tech text-[9px] text-[var(--text-muted)] truncate">
                {st.detail}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Split: ScriptVersions + Diff Viewer | Project Version Snapshots */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* ScriptVersions List */}
        <aside className="w-[240px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col min-h-0">
          <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              {`Script Drafts (${versions.length})`}
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
              IMMUTABLE
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
            {[...versions].reverse().map((ver) => {
              const isCompare = resolvedCompare?.id === ver.id;
              const isBase = resolvedBase?.id === ver.id;
              return (
                <button
                  key={ver.id}
                  type="button"
                  onClick={() => {
                    const idx = versions.findIndex((v) => v.id === ver.id);
                    setCompareVersionId(ver.id);
                    if (idx > 0) setBaseVersionId(versions[idx - 1]!.id);
                    else setBaseVersionId(ver.id);
                  }}
                  className={`w-full p-2 rounded-[var(--radius-sm)] border text-left space-y-1 cursor-pointer ${
                    isCompare
                      ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                      : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-tech text-[10px]">
                    <span className="font-semibold text-[var(--accent-amber)]">
                      {`v${ver.versionNumber}`}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {isCompare ? 'COMPARE (B)' : isBase ? 'BASE (A)' : formatShortDate(ver.createdAt)}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                    {ver.label}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] line-clamp-2">
                    {ver.summary}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Real Text Diff Viewer */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--surface-well)] overflow-hidden">
          <div className="h-[36px] shrink-0 px-3 bg-[var(--surface-panel)] border-b border-[var(--divider-dark)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitCompare size={13} className="text-[var(--accent-amber)] shrink-0" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Script Text Diff
              </span>
              <div className="w-[155px]">
                <CustomSelect<string>
                  ariaLabel="Base Version (A)"
                  compact
                  value={resolvedBase?.id ?? ''}
                  options={versions.map((v) => ({
                    value: v.id,
                    label: `A: v${v.versionNumber} · ${v.label}`,
                  }))}
                  onChange={setBaseVersionId}
                />
              </div>
              <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">vs</span>
              <div className="w-[155px]">
                <CustomSelect<string>
                  ariaLabel="Compare Version (B)"
                  compact
                  value={resolvedCompare?.id ?? ''}
                  options={versions.map((v) => ({
                    value: v.id,
                    label: `B: v${v.versionNumber} · ${v.label}`,
                  }))}
                  onChange={setCompareVersionId}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 font-mono-tech text-[10px]">
              <span className="text-[var(--status-approved)]">{`+${diff.addedCount}`}</span>
              <span className="text-[var(--status-failed)]">{`-${diff.removedCount}`}</span>
              <button
                type="button"
                onClick={() => setChangesOnly((v) => !v)}
                className={`h-[22px] px-2 rounded-[2px] border cursor-pointer ${
                  changesOnly
                    ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber)] text-[var(--accent-amber-strong)]'
                    : 'bg-[var(--surface-well)] border-[var(--divider-light)] text-[var(--text-label)]'
                }`}
              >
                {changesOnly ? 'Changes Only' : 'Full Context'}
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 font-mono-tech text-[11.5px] leading-relaxed">
            {displayedDiffLines.length === 0 ? (
              <div className="p-6 text-center text-[var(--text-muted)]">
                {versions.length === 0
                  ? 'No script versions recorded.'
                  : 'No line differences between selected versions.'}
              </div>
            ) : (
              <div className="rounded-[var(--radius-sm)] border border-[var(--divider-dark)] bg-[#141417] overflow-hidden">
                {displayedDiffLines.map((line, idx) => {
                  const rowBg =
                    line.kind === 'added'
                      ? 'bg-[rgba(89,179,110,0.12)] text-[#c6f0d0]'
                      : line.kind === 'removed'
                        ? 'bg-[rgba(217,100,94,0.12)] text-[#f7c5c2]'
                        : 'text-[var(--text-label)]';
                  const marker =
                    line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' ';
                  const markerColor =
                    line.kind === 'added'
                      ? 'text-[var(--status-approved)]'
                      : line.kind === 'removed'
                        ? 'text-[var(--status-failed)]'
                        : 'text-[var(--text-muted)]';

                  return (
                    <div
                      key={`${idx}-${line.oldLineNumber ?? 'n'}-${line.newLineNumber ?? 'n'}`}
                      className={`flex items-start border-b border-[var(--divider-dark)]/40 px-2 py-0.5 ${rowBg}`}
                    >
                      <span className="w-8 shrink-0 text-right pr-2 text-[10px] text-[var(--text-muted)] select-none">
                        {line.oldLineNumber ?? ''}
                      </span>
                      <span className="w-8 shrink-0 text-right pr-2 text-[10px] text-[var(--text-muted)] select-none">
                        {line.newLineNumber ?? ''}
                      </span>
                      <span className={`w-4 shrink-0 font-bold select-none ${markerColor}`}>
                        {marker}
                      </span>
                      <span className="flex-1 whitespace-pre-wrap break-words selectable-text">
                        {line.text.length > 0 ? line.text : ' '}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>

        {/* Right: Project Version Snapshots List */}
        <aside className="w-[320px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0">
          <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <History size={12} className="text-[var(--accent-amber)]" />
              <span>{`Version Snapshots (${activeProject.versionHistory.length})`}</span>
            </span>
          </div>

          {canEdit && (
            <form
              onSubmit={createSnapshot}
              className="p-2.5 border-b border-[var(--divider-dark)] flex gap-1.5"
            >
              <CustomTextInput
                ariaLabel="Snapshot Label"
                value={snapshotLabel}
                placeholder="Save checkpoint label…"
                onChange={setSnapshotLabel}
              />
              <button
                type="submit"
                aria-label="Save Snapshot"
                className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <BookmarkPlus size={12} />
                <span>Save</span>
              </button>
            </form>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
            {activeProject.versionHistory.map((snap) => (
              <div
                key={snap.id}
                className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px]">
                  <span className="font-semibold text-[var(--accent-amber)]">
                    {`v${snap.versionNumber}`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {snap.approvedOnly && (
                      <span className="px-1 py-0.2 rounded-[2px] bg-[var(--status-approved-dim)] text-[var(--status-approved)] text-[9px]">
                        APPROVED ONLY
                      </span>
                    )}
                    <span className="text-[var(--text-muted)]">
                      {formatShortDate(snap.createdAt)}
                    </span>
                  </div>
                </div>
                <div className="font-semibold text-[var(--text-primary)]">{snap.label}</div>
                <p className="text-[var(--text-label)] leading-snug">{snap.summary}</p>
                <div className="font-mono-tech text-[9px] text-[var(--text-muted)]">
                  {`By ${getMemberName(snap.authorId)}`}
                </div>
                {snap.diffItems.length > 0 && (
                  <ul className="pt-1 border-t border-[var(--divider-dark)] space-y-0.5 font-mono-tech text-[10px] text-[var(--text-label)]">
                    {snap.diffItems.map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
