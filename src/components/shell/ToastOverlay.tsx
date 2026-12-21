import React from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { canRunAIJobs } from '../../lib/permissions';
import { Button } from '../ui/Button';

export const ToastOverlay: React.FC = () => {
  const {
    failureToasts,
    dismissFailureToast,
    retryJob,
    setJobsDrawerOpen,
    currentUser,
  } = useStudio();

  if (failureToasts.length === 0) return null;
  const canRun = canRunAIJobs(currentUser.role);

  return (
    <div
      aria-live="assertive"
      className="fixed bottom-7 right-3 z-40 flex flex-col gap-2 w-[340px] max-w-[calc(100vw-24px)] pointer-events-none"
    >
      {failureToasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          className="pointer-events-auto p-2.5 rounded-[var(--radius-md)] bg-[var(--bg-raised)] border border-[rgba(217,100,94,0.6)] shadow-lg space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle size={14} className="text-[var(--status-failed)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                  {toast.title}
                </div>
                <p className="text-[11px] text-[var(--status-failed)] leading-snug mt-0.5">
                  {toast.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissFailureToast(toast.id)}
              aria-label="Dismiss notification"
              className="h-[20px] w-[20px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setJobsDrawerOpen(true);
                dismissFailureToast(toast.id);
              }}
            >
              Open Jobs
            </Button>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<RefreshCw size={12} />}
              disabled={!canRun}
              onClick={() => retryJob(toast.jobId)}
            >
              Retry
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};
