import React from 'react';
import { AlertTriangle, WifiOff, Inbox } from 'lucide-react';
import { Button } from './Button';

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}> = ({ title, description, action, icon }) => (
  <div className="border border-[var(--divider-light)] bg-[var(--bg-panel)] rounded-[var(--radius-md)] p-5 text-center flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
    <div className="text-[var(--text-muted)]">{icon ?? <Inbox size={16} />}</div>
    <div>
      <h3 className="text-[12px] font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">{description}</p>
    </div>
    {action && <div className="mt-1">{action}</div>}
  </div>
);

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-2" aria-busy="true" aria-label="Loading workspace content">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="h-9 rounded-[var(--radius-sm)] bg-[var(--bg-panel)] border border-[var(--divider-dark)] animate-pulse"
      />
    ))}
  </div>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Error', message, onRetry }) => (
  <div
    role="alert"
    className="border border-[rgba(217,100,94,0.45)] bg-[var(--status-failed-dim)] rounded-[var(--radius-md)] p-4 flex items-start gap-2.5"
  >
    <AlertTriangle size={16} className="text-[var(--status-failed)] shrink-0 mt-0.5" />
    <div className="flex-1 min-w-0">
      <h3 className="text-[12px] font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{message}</p>
      {onRetry && (
        <div className="mt-2.5">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}
    </div>
  </div>
);

export const OfflineBanner: React.FC<{ onGoOnline?: () => void }> = ({ onGoOnline }) => (
  <div
    role="status"
    className="px-3 py-1 bg-[var(--accent-amber-dim)] border-b border-[var(--accent-amber-border)] flex items-center justify-between gap-2 text-[11px]"
  >
    <div className="flex items-center gap-1.5 text-[var(--accent-amber-strong)]">
      <WifiOff size={14} />
      <span>Offline mode active. Edits remain in memory.</span>
    </div>
    {onGoOnline && (
      <Button variant="secondary" size="sm" onClick={onGoOnline}>
        Reconnect
      </Button>
    )}
  </div>
);
