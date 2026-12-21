import React, { useState } from 'react';

interface ScrubNumberFieldProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  unit?: string;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (next: number) => void;
}

export const ScrubNumberField: React.FC<ScrubNumberFieldProps> = ({
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  unit = '',
  disabled = false,
  ariaLabel,
  onChange,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => value.toFixed(decimals));
  const [scrubbing, setScrubbing] = useState(false);

  const clampAndRound = (raw: number): number => {
    const clamped = Math.min(max, Math.max(min, raw));
    const factor = 1 / step;
    const rounded = Math.round(clamped * factor) / factor;
    return Number(rounded.toFixed(decimals));
  };

  const enterEditMode = () => {
    setDraft(value.toFixed(decimals));
    setEditing(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || editing || e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startVal = value;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 3) {
        moved = true;
        setScrubbing(true);
      }
      if (moved) {
        const deltaSteps = Math.round(dx / 6);
        const next = clampAndRound(startVal + deltaSteps * step);
        onChange(next);
      }
    };

    const onUp = () => {
      setScrubbing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!moved) {
        enterEditMode();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const commitDraft = () => {
    setEditing(false);
    const parsed = Number.parseFloat(draft);
    if (!Number.isNaN(parsed)) {
      onChange(clampAndRound(parsed));
    }
  };

  if (editing && !disabled) {
    return (
      <input
        type="text"
        inputMode="decimal"
        autoFocus
        aria-label={ariaLabel}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commitDraft();
          if (e.key === 'Escape') {
            setEditing(false);
          }
        }}
        className="h-[26px] w-full px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--accent-amber)] font-mono-tech text-[12px] text-[var(--text-primary)] focus:outline-none selectable-text"
      />
    );
  }

  return (
    <div
      role="spinbutton"
      aria-label={ariaLabel}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={disabled ? -1 : 0}
      title={disabled ? 'Read-only for current role' : 'Drag horizontally to scrub or click to edit'}
      onPointerDown={handlePointerDown}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === 'Enter') enterEditMode();
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          onChange(clampAndRound(value + step));
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(clampAndRound(value - step));
        }
      }}
      className={`h-[26px] w-full px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border flex items-center justify-between font-mono-tech text-[12px] transition-colors ${
        disabled
          ? 'border-[var(--divider-dark)] text-[var(--text-muted)] cursor-not-allowed'
          : scrubbing
            ? 'border-[var(--accent-amber)] text-[var(--accent-amber)] cursor-ew-resize'
            : 'border-[var(--divider-light)] text-[var(--text-primary)] hover:border-[var(--border-bold)] cursor-ew-resize'
      }`}
    >
      <span>{value.toFixed(decimals)}</span>
      {unit && <span className="text-[11px] text-[var(--text-label)]">{unit}</span>}
    </div>
  );
};
