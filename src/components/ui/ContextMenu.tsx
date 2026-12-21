import React, { useEffect } from 'react';

export interface ContextMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const left = typeof window !== 'undefined' ? Math.min(x, window.innerWidth - 224) : x;
  const top = typeof window !== 'undefined' ? Math.min(y, window.innerHeight - items.length * 28 - 20) : y;

  return (
    <div className="fixed inset-0 z-50" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div
        role="menu"
        style={{ left: Math.max(8, left), top: Math.max(8, top) }}
        onClick={(e) => e.stopPropagation()}
        className="fixed w-52 bg-[var(--bg-raised)] border border-[var(--divider-dark)] rounded-[var(--radius-md)] shadow-lg py-1"
      >
        {items.map((item) => (
          <React.Fragment key={item.id}>
            {item.dividerBefore && <div className="my-1 border-t border-[var(--divider-dark)]" />}
            <button
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                if (!item.disabled) {
                  item.onSelect();
                  onClose();
                }
              }}
              className={`w-full px-2.5 h-[26px] flex items-center justify-between gap-2 text-left text-[11px] transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                item.danger
                  ? 'text-[var(--status-failed)] hover:bg-[var(--status-failed-dim)]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--accent-amber-dim)] hover:text-[var(--accent-amber-strong)]'
              }`}
            >
              <span className="truncate">{item.label}</span>
              {item.shortcut && (
                <span className="font-mono-tech text-[10px] text-[var(--text-muted)] shrink-0">
                  {item.shortcut}
                </span>
              )}
            </button>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
