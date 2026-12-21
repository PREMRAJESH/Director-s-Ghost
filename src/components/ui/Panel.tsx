import React from 'react';

interface PanelProps {
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const Panel: React.FC<PanelProps> = ({
  title,
  subtitle,
  headerRight,
  children,
  className = '',
}) => {
  return (
    <section
      className={`bg-[var(--bg-panel)] border border-[var(--divider-dark)] rounded-[var(--radius-md)] flex flex-col min-h-0 overflow-hidden ${className}`}
    >
      {(title || headerRight) && (
        <header className="h-[28px] shrink-0 px-2.5 border-b border-[var(--divider-dark)] bg-[var(--bg-raised)] flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            {title && (
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <span className="text-[11px] text-[var(--text-muted)] truncate">{subtitle}</span>
            )}
          </div>
          {headerRight && <div className="flex items-center gap-1.5 shrink-0">{headerRight}</div>}
        </header>
      )}
      <div className="flex-1 min-h-0 overflow-auto">{children}</div>
    </section>
  );
};
