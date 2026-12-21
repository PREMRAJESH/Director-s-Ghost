import React from 'react';

export type BadgeTone =
  | 'neutral'
  | 'amber'
  | 'approved'
  | 'review'
  | 'locked'
  | 'failed'
  | 'draft'
  | 'ai'
  | 'fact';

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

const TONE_MAP: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--divider-light)]',
  amber: 'bg-[var(--accent-amber-dim)] text-[var(--accent-amber-strong)] border-[var(--accent-amber-border)]',
  approved: 'bg-[var(--status-approved-dim)] text-[var(--status-approved)] border-[rgba(89,179,110,0.4)]',
  review: 'bg-[var(--status-review-dim)] text-[var(--accent-amber-strong)] border-[var(--accent-amber-border)]',
  locked: 'bg-[var(--status-locked-dim)] text-[var(--status-locked)] border-[rgba(123,163,204,0.4)]',
  failed: 'bg-[var(--status-failed-dim)] text-[var(--status-failed)] border-[rgba(217,100,94,0.45)]',
  draft: 'bg-[var(--bg-input)] text-[var(--text-muted)] border-[var(--divider-light)]',
  ai: 'bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--divider-light)]',
  fact: 'bg-[var(--bg-input)] text-[var(--text-primary)] border-[var(--border-bold)]',
};

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium font-mono-tech border rounded-[var(--radius-sm)] leading-none whitespace-nowrap shrink-0 ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
};
