import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface CustomSelectProps<T extends string> {
  value: T;
  options: Array<SelectOption<T>>;
  disabled?: boolean;
  ariaLabel: string;
  compact?: boolean;
  onChange: (value: T) => void;
}

export function CustomSelect<T extends string>({
  value,
  options,
  disabled = false,
  ariaLabel,
  compact = false,
  onChange,
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value)
    )
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const selected = options.find((o) => o.value === value);

  const openMenu = () => {
    if (disabled) return;
    const idx = options.findIndex((o) => o.value === value);
    setHighlightIdx(idx >= 0 ? idx : 0);
    setOpen((prev) => !prev);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const opt = options[highlightIdx];
      if (opt && !opt.disabled) {
        onChange(opt.value);
        setOpen(false);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={openMenu}
        onKeyDown={handleKeyDown}
        className={`w-full px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border flex items-center justify-between gap-1.5 text-[12px] transition-colors cursor-pointer active:bg-[var(--bg-active)] disabled:opacity-45 disabled:cursor-not-allowed ${
          compact ? 'h-[24px] text-[11px]' : 'h-[26px]'
        } ${
          open
            ? 'border-[var(--accent-amber)] text-[var(--text-primary)]'
            : 'border-[var(--divider-light)] text-[var(--text-primary)] hover:border-[var(--border-bold)]'
        }`}
      >
        <span className="truncate">{selected?.label ?? value}</span>
        <ChevronDown size={14} className="text-[var(--text-label)] shrink-0" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 right-0 min-w-[132px] top-[calc(100%+2px)] z-50 bg-[var(--surface-header)] border border-[var(--border-bold)] rounded-[var(--radius-md)] shadow-xl py-1 max-h-52 overflow-y-auto"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightIdx;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => {
                  if (!opt.disabled) {
                    onChange(opt.value);
                    setOpen(false);
                  }
                }}
                className={`w-full h-[26px] px-2 flex items-center justify-between gap-2 text-left text-[12px] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[var(--accent-amber-dim)] text-[var(--accent-amber-strong)] font-medium'
                    : isHighlighted
                      ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                      : 'text-[var(--text-primary)]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check size={13} className="text-[var(--accent-amber)] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface CustomToggleProps {
  checked: boolean;
  disabled?: boolean;
  ariaLabel: string;
  label?: string;
  onChange: (next: boolean) => void;
}

export const CustomToggle: React.FC<CustomToggleProps> = ({
  checked,
  disabled = false,
  ariaLabel,
  label,
  onChange,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed group"
    >
      <span
        className={`w-[30px] h-[16px] rounded-[2px] border p-[2px] flex items-center transition-colors ${
          checked
            ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber)] justify-end'
            : 'bg-[var(--surface-well)] border-[var(--divider-light)] group-hover:border-[var(--border-bold)] justify-start'
        }`}
      >
        <span
          className={`w-[10px] h-[10px] rounded-[1px] transition-colors ${
            checked ? 'bg-[var(--accent-amber)]' : 'bg-[var(--text-muted)]'
          }`}
        />
      </span>
      {label && (
        <span className="text-[12px] text-[var(--text-primary)]">{label}</span>
      )}
    </button>
  );
};

interface CustomTextAreaProps {
  value: string;
  disabled?: boolean;
  rows?: number;
  placeholder?: string;
  ariaLabel: string;
  onChange: (value: string) => void;
}

export const CustomTextArea: React.FC<CustomTextAreaProps> = ({
  value,
  disabled = false,
  rows = 2,
  placeholder,
  ariaLabel,
  onChange,
}) => (
  <textarea
    rows={rows}
    disabled={disabled}
    aria-label={ariaLabel}
    placeholder={placeholder}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className="w-full px-2 py-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] hover:border-[var(--border-bold)] focus:outline-none focus:border-[var(--accent-amber)] disabled:opacity-50 disabled:cursor-not-allowed resize-none selectable-text"
  />
);

interface CustomTextInputProps {
  value: string;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel: string;
  onChange: (value: string) => void;
}

export const CustomTextInput: React.FC<CustomTextInputProps> = ({
  value,
  disabled = false,
  placeholder,
  ariaLabel,
  onChange,
}) => (
  <input
    type="text"
    disabled={disabled}
    aria-label={ariaLabel}
    placeholder={placeholder}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className="h-[26px] w-full px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] hover:border-[var(--border-bold)] focus:outline-none focus:border-[var(--accent-amber)] disabled:opacity-50 disabled:cursor-not-allowed selectable-text"
  />
);
