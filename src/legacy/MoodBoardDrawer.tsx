import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check, Copy, Sun, Palette, Film, Hash, Camera } from 'lucide-react';
import type { Scene } from '../data/mockScene';

interface MoodBoardDrawerProps {
  scene: Scene;
  isOpen: boolean;
  onClose: () => void;
}

export const MoodBoardDrawer: React.FC<MoodBoardDrawerProps> = ({ scene, isOpen, onClose }) => {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [hoveredRef, setHoveredRef] = useState<string | null>(null);

  const handleCopy = async (hex: string) => {
    try { await navigator.clipboard.writeText(hex); } catch { /* noop */ }
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 2000);
  };

  const paletteColors = scene.moodBoard.palette;
  const dominant = paletteColors[0]?.hex ?? '#1A1410';

  // Gather unique mood tags from all shots
  const allTags = Array.from(new Set(scene.shots.flatMap(s => s.moodTags))).filter(Boolean);

  // Shot-type distribution for the composition mini-section
  const typeCount = new Map<string, number>();
  for (const s of scene.shots) {
    typeCount.set(s.type, (typeCount.get(s.type) ?? 0) + 1);
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: 'fixed', inset: 0,
              background: 'rgba(0,0,0,0.6)',
              backdropFilter: 'blur(2px)',
              zIndex: 90,
            }}
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 280, damping: 30 }}
            style={{
              position: 'fixed', right: 0, top: 0, bottom: 0,
              width: 440,
              background: 'var(--bg-surface)',
              borderLeft: '1px solid var(--border-mid)',
              zIndex: 100,
              display: 'flex', flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '-8px 0 40px rgba(0,0,0,0.5)',
            }}
          >
            {/* Header with gradient */}
            <div
              style={{
                position: 'relative',
                padding: '20px 24px 16px',
                borderBottom: '1px solid var(--border-mid)',
                flexShrink: 0,
                background: `linear-gradient(135deg, ${dominant}22 0%, var(--bg-surface) 80%)`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                    <Palette size={14} color="var(--accent-amber)" />
                    <h2
                      style={{
                        fontSize: '15px', fontWeight: 700,
                        color: 'var(--text-primary)', letterSpacing: '-0.01em',
                      }}
                    >
                      Mood Board
                    </h2>
                  </div>
                  <p
                    style={{
                      fontSize: '11px', color: 'var(--text-muted)',
                      lineHeight: 1.5, marginTop: 2,
                    }}
                  >
                    {scene.moodBoard.tone.split('—')[0]?.trim() ?? scene.logline}
                  </p>
                </div>
                <motion.button
                  whileTap={{ scale: 0.92 }}
                  onClick={onClose}
                  style={{
                    width: 28, height: 28, borderRadius: '50%',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-mid)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', color: 'var(--text-muted)', flexShrink: 0,
                  }}
                >
                  <X size={13} />
                </motion.button>
              </div>

              {/* Scene slug */}
              <div
                style={{
                  marginTop: 10, display: 'flex', gap: 12, flexWrap: 'wrap',
                  fontSize: '10px', color: 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                <span>{scene.shots.length} shots · {scene.totalDuration}s</span>
                <span>{scene.location}</span>
                <span>{scene.timeOfDay}</span>
              </div>
            </div>

            {/* Scrollable content */}
            <div
              style={{
                flex: 1, overflowY: 'auto', padding: '20px 24px 32px',
                display: 'flex', flexDirection: 'column', gap: 20,
              }}
            >
              {/* ── Color Palette ── */}
              <section>
                <div
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    marginBottom: 10,
                  }}
                >
                  <div
                    style={{
                      width: 8, height: 8, borderRadius: '50%',
                      background: dominant,
                      border: '1px solid rgba(255,255,255,0.15)',
                    }}
                  />
                  <span
                    style={{
                      fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)',
                      textTransform: 'uppercase', letterSpacing: '0.08em',
                    }}
                  >
                    Color Palette
                  </span>
                  <span style={{ fontSize: '9px', color: 'var(--text-muted)', marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
                    {paletteColors.length} colors
                  </span>
                </div>

                <div
                  style={{
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    border: '1px solid var(--border-mid)',
                    background: 'var(--bg-elevated)',
                  }}
                >
                  {/* Color bar */}
                  <div style={{ display: 'flex', height: 36 }}>
                    {paletteColors.map((s, i) => {
                      const w = `${100 / paletteColors.length}%`;
                      return (
                        <motion.button
                          key={s.hex}
                          initial={{ width: 0 }}
                          animate={{ width: w }}
                          transition={{ delay: i * 0.04, duration: 0.3 }}
                          onClick={() => handleCopy(s.hex)}
                          title={`${s.label} — ${s.hex}`}
                          style={{
                            width: w, height: '100%',
                            background: s.hex,
                            border: 'none', cursor: 'pointer',
                            position: 'relative',
                            transition: 'filter 0.15s',
                          }}
                          onMouseEnter={e => (e.currentTarget.style.filter = 'brightness(1.2)')}
                          onMouseLeave={e => (e.currentTarget.style.filter = 'none')}
                        >
                          {copiedHex === s.hex && (
                            <div
                              style={{
                                position: 'absolute', inset: 0,
                                background: 'rgba(0,0,0,0.4)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                              }}
                            >
                              <Check size={12} color="#fff" />
                            </div>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Color details */}
                  <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {paletteColors.map((s, i) => {
                      const coverage = Math.round((1 - i / paletteColors.length) * 100);
                      return (
                        <motion.button
                          key={s.hex}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.03 + 0.15 }}
                          onClick={() => handleCopy(s.hex)}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 8,
                            background: 'none', border: 'none', cursor: 'pointer',
                            padding: '3px 0',
                          }}
                        >
                          <div
                            style={{
                              width: 14, height: 14, borderRadius: 3,
                              background: s.hex, flexShrink: 0,
                              border: '1px solid rgba(255,255,255,0.08)',
                            }}
                          />
                          <span
                            style={{
                              fontSize: '10px', fontFamily: 'var(--font-mono)',
                              color: 'var(--text-muted)', width: 62,
                              textAlign: 'left',
                            }}
                          >
                            {s.hex}
                          </span>
                          <span
                            style={{
                              fontSize: '11px', color: 'var(--text-secondary)',
                              width: 90, textAlign: 'left',
                            }}
                          >
                            {s.label}
                          </span>
                          <div
                            style={{
                              flex: 1, height: 4,
                              background: 'var(--bg-base)',
                              borderRadius: 2, overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${coverage}%`, height: '100%',
                                background: s.hex, borderRadius: 2,
                                opacity: 0.8,
                              }}
                            />
                          </div>
                          <span
                            style={{
                              fontSize: '9px', fontFamily: 'var(--font-mono)',
                              color: 'var(--text-muted)', width: 30, textAlign: 'right',
                            }}
                          >
                            {coverage}%
                          </span>
                          {copiedHex === s.hex && (
                            <Copy size={10} color="var(--accent-amber)" />
                          )}
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Copy all button */}
                  <div
                    style={{
                      borderTop: '1px solid var(--border-mid)',
                      padding: '7px 12px',
                    }}
                  >
                    <button
                      onClick={() => {
                        const allHex = paletteColors.map(s => s.hex).join(', ');
                        navigator.clipboard.writeText(allHex).catch(() => {});
                        setCopiedHex('__all__');
                        setTimeout(() => setCopiedHex(null), 2000);
                      }}
                      style={{
                        background: 'none', border: 'none', cursor: 'pointer',
                        fontSize: '10px', color: 'var(--text-muted)',
                        fontFamily: 'var(--font-mono)',
                        display: 'flex', alignItems: 'center', gap: 5,
                      }}
                    >
                      {copiedHex === '__all__' ? (
                        <><Check size={11} color="var(--accent-amber)" /> Copied</>
                      ) : (
                        <><Copy size={11} /> Copy all hex values</>
                      )}
                    </button>
                  </div>
                </div>
              </section>

              {/* ── Lighting Reference ── */}
              <section>
                <div
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    marginBottom: 10,
                  }}
                >
                  <Sun size={12} color="var(--accent-amber)" />
                  <span
                    style={{
                      fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)',
                      textTransform: 'uppercase', letterSpacing: '0.08em',
                    }}
                  >
                    Lighting Reference
                  </span>
                </div>
                <div
                  style={{
                    position: 'relative',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-mid)',
                    background: `linear-gradient(135deg, ${dominant}33, var(--bg-elevated) 70%)`,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute', top: 0, left: 0,
                      width: 3, height: '100%',
                      background: `linear-gradient(to bottom, ${dominant}, var(--accent-amber))`,
                    }}
                  />
                  <div style={{ padding: '14px 16px' }}>
                    <p
                      style={{
                        fontSize: '12px', color: 'var(--text-secondary)',
                        lineHeight: 1.7, fontStyle: 'italic',
                      }}
                    >
                      "{scene.moodBoard.lightingRef}"
                    </p>
                  </div>
                </div>
              </section>

              {/* ── Tone & Influence ── */}
              <section>
                <div
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    marginBottom: 10,
                  }}
                >
                  <Film size={12} color="var(--text-muted)" />
                  <span
                    style={{
                      fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)',
                      textTransform: 'uppercase', letterSpacing: '0.08em',
                    }}
                  >
                    Tone & Influence
                  </span>
                </div>
                <div
                  style={{
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-mid)',
                    background: 'var(--bg-elevated)',
                    padding: '14px 16px',
                  }}
                >
                  <p
                    style={{
                      fontSize: '12px', color: 'var(--text-secondary)',
                      lineHeight: 1.7,
                    }}
                  >
                    {scene.moodBoard.tone}
                  </p>
                </div>
              </section>

              {/* ── Composition ── */}
              {typeCount.size > 0 && (
                <section>
                  <div
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      marginBottom: 10,
                    }}
                  >
                    <Camera size={12} color="var(--text-muted)" />
                    <span
                      style={{
                        fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)',
                        textTransform: 'uppercase', letterSpacing: '0.08em',
                      }}
                    >
                      Shot Composition
                    </span>
                    <span style={{ fontSize: '9px', color: 'var(--text-muted)', marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
                      {scene.shots.length} frames
                    </span>
                  </div>
                  <div
                    style={{
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-mid)',
                      background: 'var(--bg-elevated)',
                      padding: '12px 14px',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 4, height: 20, marginBottom: 10 }}>
                      {Array.from(typeCount.entries()).map(([type, count]) => {
                        const pct = (count / scene.shots.length) * 100;
                        return (
                          <div
                            key={type}
                            title={`${type}: ${count} (${Math.round(pct)}%)`}
                            style={{
                              width: `${pct}%`, height: '100%',
                              borderRadius: 3,
                              background: type === 'WIDE' ? 'var(--accent-amber)' :
                                          type === 'CU' || type === 'ECU' ? 'var(--accent-violet)' :
                                          '#5C5A66',
                              opacity: 0.8,
                            }}
                          />
                        );
                      })}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {Array.from(typeCount.entries()).map(([type, count]) => (
                        <div
                          key={type}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 4,
                            fontSize: '10px', color: 'var(--text-muted)',
                            fontFamily: 'var(--font-mono)',
                            background: 'var(--bg-base)',
                            padding: '2px 7px',
                            borderRadius: 'var(--radius-sm)',
                          }}
                        >
                          <span style={{ color: type === 'WIDE' ? 'var(--accent-amber)' :
                                              type === 'CU' || type === 'ECU' ? 'var(--accent-violet)' :
                                              'var(--text-muted)' }}>
                            ●
                          </span>
                          {type}
                          <span style={{ color: 'var(--text-muted)' }}>×{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {/* ── Mood Keywords ── */}
              {allTags.length > 0 && (
                <section>
                  <div
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      marginBottom: 10,
                    }}
                  >
                    <Hash size={12} color="var(--text-muted)" />
                    <span
                      style={{
                        fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)',
                        textTransform: 'uppercase', letterSpacing: '0.08em',
                      }}
                    >
                      Mood Keywords
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {allTags.map((tag, i) => (
                      <motion.span
                        key={tag}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.03 }}
                        style={{
                          fontSize: '10px', color: 'var(--accent-amber)',
                          background: 'var(--accent-amber-dim)',
                          padding: '3px 9px',
                          borderRadius: 20,
                          fontFamily: 'var(--font-mono)',
                          letterSpacing: '0.02em',
                        }}
                      >
                        {tag}
                      </motion.span>
                    ))}
                  </div>
                </section>
              )}

              {/* ── Visual References ── */}
              <section>
                <div
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    marginBottom: 10,
                  }}
                >
                  <ImageIcon size={12} color="var(--text-muted)" />
                  <span
                    style={{
                      fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)',
                      textTransform: 'uppercase', letterSpacing: '0.08em',
                    }}
                  >
                    Visual References
                  </span>
                  <span style={{ fontSize: '9px', color: 'var(--text-muted)', marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
                    {scene.moodBoard.references.length} frames
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                  }}
                >
                  {scene.moodBoard.references.map((ref, i) => (
                    <motion.div
                      key={ref.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 + 0.2, type: 'spring', stiffness: 300, damping: 30 }}
                      onMouseEnter={() => setHoveredRef(ref.id)}
                      onMouseLeave={() => setHoveredRef(null)}
                      style={{
                        borderRadius: 'var(--radius-sm)',
                        overflow: 'hidden',
                        border: `1px solid ${hoveredRef === ref.id ? dominant + '66' : 'var(--border-mid)'}`,
                        background: 'var(--bg-elevated)',
                        display: 'flex', flexDirection: 'column',
                        transition: 'border-color 0.2s',
                        gridColumn: i === 0 ? '1 / -1' : undefined,
                      }}
                    >
                      <div
                        style={{
                          position: 'relative',
                          overflow: 'hidden',
                          aspectRatio: i === 0 ? '16 / 7' : '16 / 9',
                          background: 'var(--bg-base)',
                        }}
                      >
                        <img
                          src={ref.url}
                          alt={ref.caption}
                          style={{
                            width: '100%', height: '100%',
                            objectFit: 'cover', display: 'block',
                            transition: 'transform 0.4s ease, filter 0.3s',
                            transform: hoveredRef === ref.id ? 'scale(1.06)' : 'scale(1)',
                            filter: hoveredRef === ref.id ? 'brightness(1.1)' : 'brightness(0.85)',
                          }}
                          loading="lazy"
                        />
                        {/* Gradient overlay at bottom */}
                        <div
                          style={{
                            position: 'absolute', bottom: 0, left: 0, right: 0,
                            height: '50%',
                            background: 'linear-gradient(transparent, rgba(0,0,0,0.6))',
                            pointerEvents: 'none',
                          }}
                        />
                        {/* Shot number badge */}
                        <div
                          style={{
                            position: 'absolute', top: 6, right: 6,
                            background: 'rgba(0,0,0,0.6)',
                            backdropFilter: 'blur(4px)',
                            borderRadius: 'var(--radius-sm)',
                            padding: '1px 5px',
                            fontSize: '9px', fontFamily: 'var(--font-mono)',
                            color: 'var(--text-muted)',
                            border: '1px solid rgba(255,255,255,0.06)',
                          }}
                        >
                          #{String(i + 1).padStart(2, '0')}
                        </div>
                      </div>
                      <div style={{ padding: '6px 8px' }}>
                        <p
                          style={{
                            fontSize: '9px', color: 'var(--text-muted)',
                            lineHeight: 1.4, fontStyle: 'italic',
                            overflow: 'hidden', textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {ref.caption}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </section>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};

// Inline icon component to avoid importing Image icon if not in lucide
const ImageIcon: React.FC<{ size?: number; color?: string }> = ({ size = 12, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </svg>
);
