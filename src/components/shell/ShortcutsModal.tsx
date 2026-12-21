import React from 'react';
import { X, Keyboard } from 'lucide-react';
import { useStudio } from '../../state/useStudio';

const SHORTCUT_GROUPS: Array<{ title: string; items: Array<[string, string]> }> = [
  {
    title: 'Transport & Playback',
    items: [
      ['Space', 'Play / Pause'],
      ['J', 'Shuttle Reverse (-1x / -2x)'],
      ['K', 'Pause Shuttle'],
      ['L', 'Shuttle Forward (1x / 2x)'],
      ['I', 'Mark In'],
      ['O', 'Mark Out'],
      ['Home', 'Go to Timeline Start'],
    ],
  },
  {
    title: 'Navigation & Editing',
    items: [
      ['← / → / ↑ / ↓', 'Step Previous / Next Shot'],
      ['[ / ]', 'Previous / Next Scene'],
      ['G / V', 'Grid Mode / Large Viewer'],
      ['⌘K / Ctrl+K', 'Command Palette'],
      ['⌘O / Ctrl+O', 'Project Manager'],
      ['⌘Z / ⇧⌘Z', 'Undo / Redo'],
      ['F11', 'Toggle Fullscreen'],
      ['?', 'Keyboard Shortcuts'],
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const { shortcutsOpen, setShortcutsOpen } = useStudio();

  if (!shortcutsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={() => setShortcutsOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard Shortcuts"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[var(--bg-panel)] border border-[var(--divider-light)] rounded-[var(--radius-md)] shadow-2xl overflow-hidden"
      >
        <header className="h-[34px] px-3 bg-[var(--bg-raised)] border-b border-[var(--divider-dark)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard size={16} className="text-[var(--accent-amber)]" />
            <span className="text-[12px] font-semibold text-[var(--text-primary)]">
              Keyboard Shortcuts
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            aria-label="Close Keyboard Shortcuts"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </header>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--divider-dark)] pb-1">
                {group.title}
              </div>
              <div className="space-y-1.5">
                {group.items.map(([keys, desc]) => (
                  <div key={keys} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[var(--text-secondary)]">{desc}</span>
                    <kbd className="px-1.5 py-0.5 rounded-[2px] bg-[var(--bg-input)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--accent-amber)]">
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
