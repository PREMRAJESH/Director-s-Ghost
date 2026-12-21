import React, { useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, SkipBack } from 'lucide-react';
import type { Shot } from '../data/mockScene';

interface TimelineProps {
  shots: Shot[];
  activeIndex: number;
  isPlaying: boolean;
  globalProgress: number;
  elapsedTime: number;
  totalDuration: number;
  onShotSelect: (index: number) => void;
  onSeek: (pct: number) => void;
  onTogglePlayback: () => void;
  onReset: () => void;
}

function getPacingColor(score: number): string {
  if (score < 0.33) {
    const t = score / 0.33;
    return `rgb(${Math.round(30 + t * 80)},${Math.round(80 + t * 40)},${Math.round(160 - t * 40)})`;
  } else if (score < 0.66) {
    const t = (score - 0.33) / 0.33;
    return `rgb(${Math.round(110 + t * 100)},${Math.round(120 - t * 20)},${Math.round(120 - t * 80)})`;
  } else {
    const t = (score - 0.66) / 0.34;
    return `rgb(${Math.round(210 + t * 30)},${Math.round(100 - t * 60)},${Math.round(40 - t * 20)})`;
  }
}

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const Timeline: React.FC<TimelineProps> = ({
  shots,
  activeIndex,
  isPlaying,
  globalProgress,
  elapsedTime,
  totalDuration,
  onShotSelect,
  onSeek,
  onTogglePlayback,
  onReset,
}) => {
  const [tooltipShot, setTooltipShot] = useState<{ shot: Shot; x: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const scrubberRef = useRef<HTMLDivElement>(null);

  const handleScrubberClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(pct);
  }, [onSeek]);

  const handleScrubberMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (isDragging) {
      const rect = scrubberRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      onSeek(pct);
    }
  }, [isDragging, onSeek]);

  return (
    <div
      style={{
        background: 'var(--bg-surface)',
        borderTop: '1px solid var(--border-mid)',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: 8,
      }}
    >
      {/* Controls row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '7px 14px 0',
          height: 36,
        }}
      >
        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={onReset}
          style={{
            width: 26,
            height: 26,
            borderRadius: '50%',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-mid)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'var(--text-muted)',
          }}
        >
          <SkipBack size={10} />
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={onTogglePlayback}
          style={{
            width: 30,
            height: 30,
            borderRadius: '50%',
            background: isPlaying ? 'var(--accent-amber)' : 'var(--bg-elevated)',
            border: `1px solid ${isPlaying ? 'var(--accent-amber)' : 'var(--border-mid)'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: isPlaying ? 'var(--bg-base)' : 'var(--text-primary)',
            boxShadow: isPlaying ? '0 0 10px var(--accent-amber-glow)' : 'none',
            transition: 'all var(--duration-fast) ease',
          }}
        >
          {isPlaying ? <Pause size={12} /> : <Play size={12} style={{ marginLeft: 1 }} />}
        </motion.button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 3, marginLeft: 6 }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--accent-amber)', fontWeight: 600 }}>
            {formatTime(elapsedTime)}
          </span>
          <span style={{ color: 'var(--text-faint)', fontSize: 11 }}>/</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
            {formatTime(totalDuration)}
          </span>
        </div>

        <div style={{ flex: 1 }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 10, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
            Shot {activeIndex + 1}/{shots.length}
          </span>
        </div>
      </div>

      {/* Filmstrip */}
      <div
        ref={scrubberRef}
        onClick={handleScrubberClick}
        onMouseDown={() => setIsDragging(true)}
        onMouseUp={() => setIsDragging(false)}
        onMouseLeave={() => { setIsDragging(false); setTooltipShot(null); }}
        onMouseMove={handleScrubberMouseMove}
        style={{
          position: 'relative',
          height: 56,
          margin: '5px 14px 0',
          cursor: 'pointer',
          display: 'flex',
          borderRadius: 'var(--radius-sm)',
          overflow: 'hidden',
          border: '1px solid var(--border-mid)',
          background: 'var(--bg-base)',
        }}
      >
        {shots.map((shot, i) => {
          const widthPct = (shot.duration / totalDuration) * 100;
          const isActive = i === activeIndex;

          return (
            <motion.div
              key={shot.id}
              animate={{ opacity: isActive ? 1 : 0.55 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => { e.stopPropagation(); onShotSelect(i); }}
              style={{
                width: `${widthPct}%`,
                height: '100%',
                position: 'relative',
                overflow: 'hidden',
                borderRight: '1px solid rgba(0,0,0,0.5)',
                flexShrink: 0,
              }}
              onMouseEnter={() => {
                const rect = scrubberRef.current?.getBoundingClientRect();
                if (rect) {
                  let acc = 0;
                  for (let j = 0; j < i; j++) acc += shots[j].duration / totalDuration;
                  setTooltipShot({ shot, x: (acc + widthPct / 200) * rect.width });
                }
              }}
              onMouseLeave={() => setTooltipShot(null)}
            >
              <img
                src={shot.imageUrl}
                alt=""
                style={{
                  width: '100%', height: '100%',
                  objectFit: 'cover', display: 'block',
                  pointerEvents: 'none',
                  filter: 'grayscale(0.2) brightness(0.78) contrast(1.05)',
                }}
              />
              {isActive && (
                <div
                  style={{
                    position: 'absolute', inset: 0,
                    border: '2px solid var(--accent-amber)',
                    boxSizing: 'border-box',
                    pointerEvents: 'none',
                  }}
                />
              )}
              <div
                style={{
                  position: 'absolute',
                  bottom: 2, left: 3,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 8, fontWeight: 700,
                  color: 'rgba(255,255,255,0.8)',
                  background: 'rgba(0,0,0,0.6)',
                  padding: '0px 3px',
                  borderRadius: 2,
                  lineHeight: '14px',
                  pointerEvents: 'none',
                }}
              >
                {String(shot.number).padStart(2, '0')}
              </div>
            </motion.div>
          );
        })}

        {/* Playhead */}
        <motion.div
          style={{
            position: 'absolute',
            top: 0, bottom: 0,
            left: `${globalProgress * 100}%`,
            width: 2,
            background: 'var(--accent-amber)',
            boxShadow: '0 0 6px var(--accent-amber)',
            zIndex: 10,
            pointerEvents: 'none',
            transform: 'translateX(-50%)',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: -4, left: '50%',
              transform: 'translateX(-50%) rotate(45deg)',
              width: 6, height: 6,
              background: 'var(--accent-amber)',
              boxShadow: '0 0 4px var(--accent-amber)',
            }}
          />
        </motion.div>

        {/* Tooltip */}
        <AnimatePresence>
          {tooltipShot && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.12 }}
              style={{
                position: 'absolute',
                bottom: '100%',
                left: `${tooltipShot.x}px`,
                transform: 'translateX(-50%)',
                marginBottom: 5,
                background: 'var(--bg-overlay)',
                border: '1px solid var(--border-mid)',
                borderRadius: 'var(--radius-sm)',
                padding: '5px 8px',
                whiteSpace: 'nowrap',
                zIndex: 20,
                maxWidth: 220,
                pointerEvents: 'none',
              }}
            >
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-primary)', fontWeight: 600 }}>
                Shot {tooltipShot.shot.number}
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-secondary)', marginLeft: 4 }}>
                {tooltipShot.shot.pacingScore > 0.6
                  ? 'dialogue-heavy'
                  : tooltipShot.shot.pacingScore > 0.35
                  ? 'moderate'
                  : 'lingering'}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Pacing heatmap */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '3px 14px 0',
        }}
      >
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            fontWeight: 600,
            color: 'var(--text-faint)',
            letterSpacing: '0.06em',
            flexShrink: 0,
            userSelect: 'none',
          }}
        >
          PACE
        </span>

        <div
          style={{
            flex: 1,
            height: 6,
            display: 'flex',
            gap: 1,
            borderRadius: 3,
            overflow: 'hidden',
          }}
        >
          {shots.map((shot, i) => (
            <div
              key={shot.id}
              style={{
                flex: shot.duration,
                background: getPacingColor(shot.pacingScore),
                borderRadius: shots.length === 1 ? 3 : i === 0 ? '3px 0 0 3px' : i === shots.length - 1 ? '0 3px 3px 0' : 0,
                opacity: 0.75,
                cursor: 'default',
                transition: 'opacity 0.1s',
              }}
              onMouseOver={e => (e.currentTarget.style.opacity = '1')}
              onMouseOut={e => (e.currentTarget.style.opacity = '0.75')}
            />
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <div style={{ width: 6, height: 6, borderRadius: '1px', background: 'rgb(30,80,160)' }} />
            <span style={{ fontSize: 9, color: 'var(--text-faint)' }}>slow</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <div style={{ width: 6, height: 6, borderRadius: '1px', background: 'rgb(235,50,20)' }} />
            <span style={{ fontSize: 9, color: 'var(--text-faint)' }}>dense</span>
          </div>
        </div>
      </div>
    </div>
  );
};
