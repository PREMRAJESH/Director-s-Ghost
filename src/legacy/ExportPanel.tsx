import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, FileText, Film, Palette, Check, Loader } from 'lucide-react';
import type { Scene } from '../data/mockScene';
import { exportShotListPdf, exportStoryboardPdf } from '../lib/pdfExport';

interface ExportAction {
  id: string;
  icon: React.FC<{ size?: number; color?: string }>;
  label: string;
  sublabel: string;
  accentColor: string;
  available: boolean;
}

type ExportState = 'idle' | 'preparing' | 'done';

interface ExportPanelProps {
  scene: Scene;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({ scene }) => {
  const [exportStates, setExportStates] = useState<Record<string, ExportState>>({});
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const totalRuntime = scene.shots.reduce((acc, s) => acc + s.duration, 0);
  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return m > 0 ? `${m}m ${rem}s` : `${s}s`;
  };

  const handleExport = async (id: string, available: boolean) => {
    if (!available) return;
    setExportStates(prev => ({ ...prev, [id]: 'preparing' }));
    try {
      if (id === 'shotlist-pdf') {
        await exportShotListPdf(scene);
      } else if (id === 'storyboard-pdf') {
        await exportStoryboardPdf(scene);
      }
      setExportStates(prev => ({ ...prev, [id]: 'done' }));
    } catch (err) {
      console.error('[ExportPanel] PDF export failed:', err);
      setExportStates(prev => ({ ...prev, [id]: 'idle' }));
      return;
    }
    setTimeout(() => {
      setExportStates(prev => ({ ...prev, [id]: 'idle' }));
    }, 2500);
  };

  const handleCopyPalette = async () => {
    const hex = scene.moodBoard.palette.map(s => s.hex).join(', ');
    try { await navigator.clipboard.writeText(hex); } catch { /* noop */ }
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 2500);
  };

  const EXPORT_ACTIONS: ExportAction[] = [
    {
      id: 'shotlist-pdf',
      icon: FileText,
      label: 'Export Shot List',
      sublabel: 'PDF · Shot #, type, lens, camera note, dialogue',
      accentColor: 'var(--accent-amber)',
      available: true,
    },
    {
      id: 'storyboard-pdf',
      icon: Film,
      label: 'Export Storyboard',
      sublabel: 'PDF · One panel per page, formatted storyboard packet',
      accentColor: 'var(--accent-violet)',
      available: true,
    },
    {
      id: 'palette',
      icon: Palette,
      label: 'Copy Mood Board Palette',
      sublabel: `${scene.moodBoard.palette.length} hex values · click to copy`,
      accentColor: 'var(--accent-amber)',
      available: true,
    },
  ];

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: 'var(--bg-base)',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '20px 28px 16px',
          borderBottom: '1px solid var(--border-mid)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 4 }}>
          <h2
            style={{
              fontSize: 18,
              fontWeight: 700,
              color: 'var(--text-primary)',
              letterSpacing: '-0.02em',
            }}
          >
            Export
          </h2>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: 'var(--text-muted)',
              letterSpacing: '0.06em',
            }}
          >
            {scene.title}
          </span>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          Package this scene for a production packet, share with collaborators, or archive your pre-viz.
        </p>
      </div>

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '20px 28px',
          display: 'flex',
          gap: 24,
        }}
      >
        {/* Left column */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Scene summary */}
          <div
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-mid)',
              borderRadius: 'var(--radius-md)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '10px 16px',
                borderBottom: '1px solid var(--border-mid)',
                background: 'var(--bg-elevated)',
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  color: 'var(--text-muted)',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}
              >
                Scene Summary
              </span>
            </div>

            <div style={{ padding: '16px', display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              {[
                { label: 'SCENE', value: scene.title.replace('INT. ', '').replace('EXT. ', '') },
                { label: 'SHOTS', value: String(scene.shots.length) },
                { label: 'RUNTIME', value: formatTime(totalRuntime) },
                { label: 'LOCATION', value: scene.location },
                { label: 'TIME', value: scene.timeOfDay },
              ].map(({ label, value }) => (
                <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 90 }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 9,
                      color: 'var(--text-faint)',
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                    }}
                  >
                    {label}
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 13,
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                    }}
                  >
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Shot grid */}
          <div
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-mid)',
              borderRadius: 'var(--radius-md)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '10px 16px',
                borderBottom: '1px solid var(--border-mid)',
                background: 'var(--bg-elevated)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  color: 'var(--text-muted)',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  flex: 1,
                }}
              >
                All Shots
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  color: 'var(--text-faint)',
                }}
              >
                {scene.shots.length} total
              </span>
            </div>

            {/* Column headers */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '40px 1fr 52px 64px 40px',
                gap: 0,
                padding: '6px 16px',
                borderBottom: '1px solid var(--border-mid)',
                background: 'var(--bg-elevated)',
              }}
            >
              {['#', 'CAMERA NOTE', 'TYPE', 'LENS', 'DUR.'].map(h => (
                <span
                  key={h}
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 9,
                    color: 'var(--text-faint)',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}
                >
                  {h}
                </span>
              ))}
            </div>

            <div style={{ maxHeight: 340, overflowY: 'auto' }}>
              {scene.shots.map((shot, i) => (
                <motion.div
                  key={shot.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.25 }}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '40px 1fr 52px 64px 40px',
                    gap: 0,
                    padding: '10px 16px',
                    borderBottom: '1px solid var(--border-mid)',
                    alignItems: 'center',
                    background: i % 2 === 0 ? 'transparent' : 'var(--bg-elevated)',
                  }}
                >
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      color: 'var(--accent-amber)',
                      fontWeight: 600,
                    }}
                  >
                    {String(shot.number).padStart(2, '0')}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                      paddingRight: 12,
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical' as const,
                    }}
                  >
                    {shot.cameraNote.substring(0, 100)}{shot.cameraNote.length > 100 ? '…' : ''}
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: 'var(--text-muted)',
                      fontWeight: 500,
                    }}
                  >
                    {shot.type}
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: 'var(--text-muted)',
                    }}
                  >
                    {shot.lens}
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: 'var(--text-muted)',
                    }}
                  >
                    {shot.duration}s
                  </span>
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        {/* Right column — export actions */}
        <div style={{ width: 280, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ padding: '10px 0 6px' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                color: 'var(--text-muted)',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              Export Options
            </span>
          </div>

          {EXPORT_ACTIONS.map((action, i) => {
            const state = exportStates[action.id] ?? 'idle';
            const isPalette = action.id === 'palette';
            const isPaletteCopied = isPalette && copiedHex !== null;

            return (
              <motion.button
                key={action.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                onClick={() => {
                  if (isPalette) {
                    handleCopyPalette();
                  } else {
                    handleExport(action.id, action.available);
                  }
                }}
                whileTap={{ scale: 0.98 }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '14px 16px',
                  background: 'var(--bg-surface)',
                  border: `1px solid ${state === 'done' || isPaletteCopied ? action.accentColor : 'var(--border-mid)'}`,
                  borderRadius: 'var(--radius-md)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  width: '100%',
                  transition: 'border-color 0.2s ease',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-surface)'; }}
              >
                {/* Icon */}
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 'var(--radius-sm)',
                    background: `${action.accentColor === 'var(--accent-amber)'
                      ? 'var(--accent-amber-dim)'
                      : 'var(--accent-violet-dim)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <AnimatePresence mode="wait">
                    {state === 'preparing' ? (
                      <motion.div
                        key="preparing"
                        initial={{ opacity: 0, rotate: -90 }}
                        animate={{ opacity: 1, rotate: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                      >
                        <Loader size={15} color={action.accentColor === 'var(--accent-amber)' ? '#E8A33D' : '#8B7FE8'}
                          style={{ animation: 'spin 1s linear infinite' }} />
                      </motion.div>
                    ) : state === 'done' || isPaletteCopied ? (
                      <motion.div
                        key="done"
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                      >
                        <Check size={15} color={action.accentColor === 'var(--accent-amber)' ? '#E8A33D' : '#8B7FE8'} />
                      </motion.div>
                    ) : (
                      <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                        <action.icon size={15} color={action.accentColor === 'var(--accent-amber)' ? '#E8A33D' : '#8B7FE8'} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Text */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: state === 'done' || isPaletteCopied
                        ? action.accentColor === 'var(--accent-amber)' ? 'var(--accent-amber)' : 'var(--accent-violet)'
                        : 'var(--text-primary)',
                      marginBottom: 2,
                      transition: 'color 0.2s ease',
                    }}
                  >
                    {state === 'preparing'
                      ? 'Preparing…'
                      : state === 'done'
                        ? 'Ready to download'
                        : isPaletteCopied
                          ? 'Copied!'
                          : action.label}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--text-muted)',
                      lineHeight: 1.4,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {action.sublabel}
                  </div>
                </div>

                {/* Arrow */}
                {state === 'idle' && !isPaletteCopied && (
                  <Download
                    size={13}
                    color="var(--text-faint)"
                    style={{ flexShrink: 0 }}
                  />
                )}
              </motion.button>
            );
          })}

          {/* Palette preview */}
          <div
            style={{
              marginTop: 8,
              padding: '12px 14px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-mid)',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 9,
                color: 'var(--text-faint)',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: 10,
              }}
            >
              Mood Board Palette
            </span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {scene.moodBoard.palette.map(swatch => (
                <div
                  key={swatch.hex}
                  title={`${swatch.label} — ${swatch.hex}`}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 'var(--radius-sm)',
                    background: swatch.hex,
                    border: '1px solid rgba(255,255,255,0.08)',
                    transition: 'transform 0.15s ease',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.15)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                />
              ))}
            </div>
          </div>

          {/* Coming soon note */}
          <div
            style={{
              padding: '10px 14px',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-mid)',
              borderRadius: 'var(--radius-sm)',
              marginTop: 4,
            }}
          >
            <p
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                color: 'var(--text-faint)',
                lineHeight: 1.6,
              }}
            >
              FDX, EDL, and Final Cut XML export — coming in v0.3
            </p>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};
