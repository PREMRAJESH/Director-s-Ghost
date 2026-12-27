import React from 'react';
import {
  X,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Ban,
  Cpu,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { canRunAIJobs } from '../../lib/permissions';
import { Button } from '../ui/Button';
import type { GenerationJob } from '../../types/studio';

function formatKindLabel(kind: GenerationJob['kind']): string {
  return kind.replace(/_/g, ' ').toUpperCase();
}

export const JobsDrawer: React.FC = () => {
  const {
    db,
    activeProject,
    currentUser,
    jobsDrawerOpen,
    setJobsDrawerOpen,
    retryJob,
    cancelJob,
    clearCompletedJobs,
  } = useStudio();

  if (!jobsDrawerOpen) return null;

  const jobs = activeProject?.jobs ?? [];
  const activeJobs = jobs.filter((j) => j.status === 'running' || j.status === 'queued');
  const failedJobs = jobs.filter((j) => j.status === 'failed');
  const historyJobs = jobs.filter((j) => j.status === 'succeeded' || j.status === 'cancelled');

  const canRun = canRunAIJobs(currentUser.role);
  const creditBalance = db?.workspace.creditBalance ?? 0;
  const creditLimit = db?.workspace.creditLimit ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/55"
        onClick={() => setJobsDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside
        aria-label="Jobs & Generation Queue"
        className="relative z-10 w-full max-w-[400px] h-full bg-[var(--bg-panel)] border-l border-[var(--divider-dark)] flex flex-col"
      >
        <header className="h-[34px] px-3 border-b border-[var(--divider-dark)] bg-[var(--bg-raised)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu size={14} className="text-[var(--accent-amber)] shrink-0" />
            <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
              Jobs &amp; Queue
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)] truncate">
              {activeProject?.title ?? 'Workspace'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
              {creditLimit > 0 ? `${creditBalance}/${creditLimit} CR` : 'LOCAL QUEUE'}
            </span>
            <button
              type="button"
              onClick={() => setJobsDrawerOpen(false)}
              aria-label="Close Jobs Drawer"
              className="h-[24px] w-[24px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {jobs.length === 0 && (
            <div className="p-4 rounded-[var(--radius-sm)] bg-[var(--bg-input)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-muted)] text-center">
              No generation or analysis jobs queued for {activeProject?.title ?? 'this project'}.
            </div>
          )}

          {/* Active & Queued */}
          {activeJobs.length > 0 && (
            <section className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-amber)]">
                Active &amp; Queued ({activeJobs.length})
              </div>
              <div className="space-y-2">
                {activeJobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-input)] border border-[var(--accent-amber-border)] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                          {job.label ?? job.targetId}
                        </div>
                        <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                          {formatKindLabel(job.kind)} · Attempt {job.attempt}/{job.maxAttempts}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => cancelJob(job.id)}
                        disabled={!canRun}
                      >
                        Cancel
                      </Button>
                    </div>
                    <div className="space-y-1">
                      <div className="h-[5px] w-full rounded-full bg-[var(--bg-app)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--accent-amber)] transition-all duration-150"
                          style={{ width: `${Math.max(4, Math.min(100, job.progress))}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between font-mono-tech text-[10px] text-[var(--text-muted)]">
                        <span>{job.status.toUpperCase()}</span>
                        <span>{job.progress}%</span>
                      </div>
                    </div>
                    {job.errorMessage && (
                      <div className="text-[10px] text-[var(--accent-amber)] leading-snug">
                        {job.errorMessage}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Failed / Action Needed */}
          {failedJobs.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--status-failed)]">
                <AlertTriangle size={13} />
                <span>Action Needed ({failedJobs.length})</span>
              </div>
              <div className="space-y-2">
                {failedJobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[rgba(217,100,94,0.45)] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                          {job.label ?? job.targetId}
                        </div>
                        <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                          {formatKindLabel(job.kind)} · Attempt {job.attempt}/{job.maxAttempts}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        leftIcon={<RefreshCw size={12} />}
                        onClick={() => retryJob(job.id)}
                        disabled={!canRun}
                      >
                        Retry
                      </Button>
                    </div>
                    <p className="text-[11px] text-[var(--status-failed)] leading-snug">
                      {job.errorMessage ?? 'Job failed.'}
                    </p>
                    {job.validationErrors && job.validationErrors.length > 0 && (
                      <ul className="space-y-0.5 pt-1 border-t border-[rgba(217,100,94,0.25)] font-mono-tech text-[10px] text-[var(--text-secondary)]">
                        {job.validationErrors.map((err, i) => (
                          <li key={i} className="leading-snug">
                            • {err}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Completed & History */}
          {historyJobs.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  History ({historyJobs.length})
                </span>
                {activeProject && (
                  <button
                    type="button"
                    onClick={() => clearCompletedJobs(activeProject.id)}
                    className="text-[10px] font-mono-tech text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={11} />
                    Clear
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {historyJobs.map((job) => {
                  const isOk = job.status === 'succeeded';
                  return (
                    <div
                      key={job.id}
                      className="p-2 rounded-[var(--radius-sm)] bg-[var(--bg-input)] border border-[var(--divider-dark)] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-primary)] font-medium truncate">
                          {isOk ? (
                            <CheckCircle2 size={13} className="text-[var(--status-approved)] shrink-0" />
                          ) : (
                            <Ban size={13} className="text-[var(--text-muted)] shrink-0" />
                          )}
                          <span className="truncate">{job.label ?? job.targetId}</span>
                        </span>
                        <span className="font-mono-tech text-[10px] text-[var(--text-muted)] shrink-0">
                          {job.creditCost > 0 ? `${job.creditCost} CR` : job.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="font-mono-tech text-[10px] text-[var(--text-muted)] truncate">
                        {formatKindLabel(job.kind)} · {job.providerName ?? 'MockAIProvider'} ·{' '}
                        {job.modelVersion} · {job.promptVersion}
                      </div>
                      {job.partialSuccessMessage && (
                        <div className="text-[10px] text-[var(--accent-amber)] leading-snug">
                          {job.partialSuccessMessage}
                        </div>
                      )}
                      {!isOk && job.errorMessage && (
                        <div className="text-[10px] text-[var(--text-muted)] leading-snug">
                          {job.errorMessage}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
};
