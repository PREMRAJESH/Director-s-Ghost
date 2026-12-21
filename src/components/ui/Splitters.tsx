import React, { useState } from 'react';

interface SplitterProps {
  onResize: (deltaPx: number) => void;
  onResizeEnd?: () => void;
  orientation: 'vertical' | 'horizontal';
  label: string;
}

export const PanelSplitter: React.FC<SplitterProps> = ({
  onResize,
  onResizeEnd,
  orientation,
  label,
}) => {
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
    let lastPos = orientation === 'vertical' ? e.clientX : e.clientY;

    const onMove = (ev: PointerEvent) => {
      const current = orientation === 'vertical' ? ev.clientX : ev.clientY;
      const delta = current - lastPos;
      if (delta !== 0) {
        onResize(delta);
        lastPos = current;
      }
    };

    const onUp = () => {
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onResizeEnd?.();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (orientation === 'vertical') {
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        onPointerDown={handlePointerDown}
        className={`w-[5px] shrink-0 cursor-col-resize relative flex items-center justify-center group transition-colors ${
          dragging ? 'bg-[var(--accent-amber-dim)]' : 'bg-[var(--divider-dark)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        <div
          className={`w-px h-full transition-colors ${
            dragging ? 'bg-[var(--accent-amber)]' : 'bg-[var(--divider-light)] group-hover:bg-[var(--accent-amber)]'
          }`}
        />
      </div>
    );
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={label}
      onPointerDown={handlePointerDown}
      className={`h-[5px] shrink-0 cursor-row-resize relative flex items-center justify-center group transition-colors ${
        dragging ? 'bg-[var(--accent-amber-dim)]' : 'bg-[var(--divider-dark)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      <div
        className={`h-px w-full transition-colors ${
          dragging ? 'bg-[var(--accent-amber)]' : 'bg-[var(--divider-light)] group-hover:bg-[var(--accent-amber)]'
        }`}
      />
    </div>
  );
};
