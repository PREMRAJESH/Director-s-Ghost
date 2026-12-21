import React, { useRef, useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { runPipeline } from '../lib/pipeline';
import type { PipelineProgress } from '../lib/pipeline';
import type { Scene } from '../data/mockScene';

const TYPING_LINES = [
  'INT. ABANDONED LIGHTHOUSE — DUSK',
  'EXT. RAIN-SLICKED ALLEY — NIGHT',
  'INT. INTERROGATION ROOM — 3AM',
  'EXT. CARGO SHIP DECK — DAWN',
];

function useTypingPlaceholder(active: boolean) {
  const [displayed, setDisplayed] = useState('');
  const [lineIdx, setLineIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!active) { setDisplayed(''); return; }
    const line = TYPING_LINES[lineIdx];
    const delay = deleting ? 28 : charIdx === line.length ? 1800 : 52;
    const t = setTimeout(() => {
      if (!deleting && charIdx < line.length) {
        setDisplayed(line.slice(0, charIdx + 1));
        setCharIdx(c => c + 1);
      } else if (!deleting && charIdx === line.length) {
        setDeleting(true);
      } else if (deleting && charIdx > 0) {
        setDisplayed(line.slice(0, charIdx - 1));
        setCharIdx(c => c - 1);
      } else {
        setDeleting(false);
        setLineIdx(l => (l + 1) % TYPING_LINES.length);
      }
    }, delay);
    return () => clearTimeout(t);
  }, [active, charIdx, deleting, lineIdx]);
  return displayed;
}

const FILMSTRIP_FRAMES = [
  { seed: 'lighthouse-wide', label: 'SHOT 01 · WIDE', type: 'EST.' },
  { seed: 'lighthouse-ots', label: 'SHOT 04 · OTS', type: 'DIAL.' },
  { seed: 'lighthouse-ecu', label: 'SHOT 05 · ECU', type: 'TURN' },
  { seed: 'lighthouse-twoshot', label: 'SHOT 06 · TWO-SHOT', type: 'RES.' },
  { seed: 'lighthouse-final', label: 'SHOT 08 · WIDE', type: 'END' },
];

function FilmstripPanel() {
  const [activeFrame, setActiveFrame] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setActiveFrame(f => (f + 1) % FILMSTRIP_FRAMES.length), 3200);
    return () => clearInterval(id);
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: 'var(--bg-base)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Top rail */}
      <div style={{ height: 24, flexShrink: 0, background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-mid)', display: 'flex', alignItems: 'center', padding: '0 10px', gap: 8, overflow: 'hidden' }}>
        {Array.from({ length: 24 }).map((_, i) => (
          <div key={i} style={{ width: 16, height: 10, borderRadius: 1, border: '1px solid rgba(255,255,255,0.06)', flexShrink: 0, background: 'rgba(0,0,0,0.5)' }} />
        ))}
      </div>

      {/* Main frame */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <AnimatePresence mode="sync">
          <motion.div
            key={activeFrame}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: 'easeInOut' }}
            style={{ position: 'absolute', inset: 0 }}
          >
            <img
              src=""
              alt={FILMSTRIP_FRAMES[activeFrame].label}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: 'saturate(0.65) contrast(1.1) brightness(0.8)' }}
            />
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(8,8,10,0.4) 0%, transparent 25%, transparent 70%, rgba(8,8,10,0.7) 100%)', pointerEvents: 'none' }} />
          </motion.div>
        </AnimatePresence>

        <div style={{ position: 'absolute', top: 12, left: 16, display: 'flex', alignItems: 'center', gap: 6, pointerEvents: 'none', zIndex: 2 }}>
          <div style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--accent-violet)' }} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 8, color: 'var(--accent-violet)', letterSpacing: '0.12em', fontWeight: 600, textTransform: 'uppercase' }}>Sample</span>
        </div>

        <div style={{ position: 'absolute', bottom: 14, left: 20, display: 'flex', alignItems: 'center', gap: 8, pointerEvents: 'none' }}>
          <div style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--accent-amber)' }} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--accent-amber)', letterSpacing: '0.08em', fontWeight: 600 }}>{FILMSTRIP_FRAMES[activeFrame].label}</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>{FILMSTRIP_FRAMES[activeFrame].type}</span>
        </div>

        <div style={{ position: 'absolute', top: 12, right: 16, fontFamily: 'var(--font-mono)', fontSize: 9, color: 'rgba(255,255,255,0.15)', letterSpacing: '0.1em', pointerEvents: 'none' }}>
          {String(activeFrame + 1).padStart(2, '0')}/{FILMSTRIP_FRAMES.length}
        </div>

        <div style={{ position: 'absolute', bottom: 14, right: 16, display: 'flex', gap: 4, pointerEvents: 'none' }}>
          {FILMSTRIP_FRAMES.map((_, i) => (
            <div key={i} style={{ width: i === activeFrame ? 14 : 4, height: 2, borderRadius: 1, background: i === activeFrame ? 'var(--accent-amber)' : 'rgba(255,255,255,0.12)', transition: 'width 0.4s ease' }} />
          ))}
        </div>
      </div>

      {/* Thumbnail rail */}
      <div style={{ height: 60, flexShrink: 0, background: 'var(--bg-surface)', borderTop: '1px solid var(--border-mid)', display: 'flex', alignItems: 'center', padding: '0 6px', gap: 3, overflow: 'hidden' }}>
        {FILMSTRIP_FRAMES.map((frame, i) => (
          <div key={i} style={{ flex: 1, height: 44, borderRadius: 2, overflow: 'hidden', border: i === activeFrame ? '1px solid var(--accent-amber)' : '1px solid rgba(255,255,255,0.05)', opacity: i === activeFrame ? 1 : 0.4, transition: 'all 0.4s ease' }}>
            <img src="" alt={frame.label} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'saturate(0.55)' }} />
          </div>
        ))}
      </div>

      {/* Bottom rail */}
      <div style={{ height: 20, flexShrink: 0, background: 'var(--bg-surface)', borderTop: '1px solid var(--border-mid)', display: 'flex', alignItems: 'center', padding: '0 10px', gap: 8, overflow: 'hidden' }}>
        {Array.from({ length: 24 }).map((_, i) => (
          <div key={i} style={{ width: 16, height: 8, borderRadius: 1, border: '1px solid rgba(255,255,255,0.05)', flexShrink: 0, background: 'rgba(0,0,0,0.5)' }} />
        ))}
      </div>
    </div>
  );
}

function ApertureLoader({ progress }: { progress: number }) {
  const blades = 8;
  const rotation = progress * 360;
  return (
    <div style={{ position: 'relative', width: 44, height: 44, flexShrink: 0 }}>
      <svg viewBox="0 0 64 64" style={{ width: 44, height: 44 }}>
        {Array.from({ length: blades }).map((_, i) => {
          const angle = (i / blades) * 360 + rotation;
          const rad = (angle * Math.PI) / 180;
          const cx = 32 + Math.cos(rad) * 14;
          const cy = 32 + Math.sin(rad) * 14;
          return (
            <ellipse key={i} cx={cx} cy={cy} rx={5} ry={2} transform={`rotate(${angle + 90} ${cx} ${cy})`}
              fill="var(--accent-amber)" opacity={(0.3 + (i / blades) * 0.7) * progress} />
          );
        })}
        <circle cx="32" cy="32" r="6" fill="none" stroke="var(--accent-amber)" strokeWidth="1.5" opacity={progress} />
      </svg>
    </div>
  );
}

interface HeroInputProps {
  onGenerate: (scene: Scene) => void;
}

export const HeroInput: React.FC<HeroInputProps> = ({ onGenerate }) => {
  const [scriptText, setScriptText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<PipelineProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef(false);

  const typingPlaceholder = useTypingPlaceholder(!scriptText && !isGenerating);

  const handleGenerate = useCallback(async () => {
    if (!scriptText.trim() || isGenerating || rateLimited) return;
    setIsGenerating(true);
    setError(null);
    setProgress({ step: 'parse', stepLabel: 'Blocking the scene…', pct: 5 });
    abortRef.current = false;
    try {
      const scene = await runPipeline(scriptText, (p) => { if (!abortRef.current) setProgress(p); });
      if (!abortRef.current) onGenerate(scene);
    } catch (e) {
      if (!abortRef.current) {
        setError((e as Error).message ?? 'Unknown error');
        setIsGenerating(false);
        setProgress(null);
      }
    } finally {
      if (!abortRef.current) { setRateLimited(true); setTimeout(() => setRateLimited(false), 3000); }
    }
  }, [scriptText, isGenerating, rateLimited, onGenerate]);

  const handleRetry = useCallback(() => {
    setError(null); setIsGenerating(false); setProgress(null);
  }, []);

  const PLACEHOLDER = `INT. ABANDONED LIGHTHOUSE — DUSK

VERA (40s, weathered, sharp-eyed) stands in the doorway, backlit by dying amber light. She surveys the room — dust, rot, something wrong.

She crosses to a shelf. Picks up a MATCHBOOK.

Her jaw tightens.

VERA
(quiet)
How?

From the shadows: MARCUS (50s, grey-faced) steps forward.

MARCUS
You got my message.

VERA
I thought you were dead.

MARCUS
I am. You're the only one who knows it.`;

  const loadPct = progress?.pct ?? 0;
  const stepLabel = progress?.stepLabel ?? 'Initialising…';

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', display: 'flex', background: 'var(--bg-base)' }}>
      {/* LEFT — Input */}
      <div style={{ width: '42%', minWidth: 360, maxWidth: 500, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '56px 44px 48px 48px', position: 'relative', zIndex: 2, borderRight: '1px solid var(--border-mid)', background: 'var(--bg-base)', flexShrink: 0 }}>
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.05 }} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 36 }}>
          <div style={{ width: 30, height: 30, borderRadius: '50%', border: '1.5px solid var(--accent-amber)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent-amber)' }} />
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, color: 'var(--accent-amber)', letterSpacing: '0.08em' }}>Director's Ghost</span>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.15 }} style={{ marginBottom: 10 }}>
          <h1 style={{ fontSize: 'clamp(32px, 3.8vw, 44px)', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.03em', lineHeight: 1.1 }}>
            Every shot,<br />before you shoot.
          </h1>
        </motion.div>

        <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.25 }} style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.7, marginBottom: 28, maxWidth: 360 }}>
          Paste a scene. Walk away with a storyboard, shot list, animatic, and mood board.
        </motion.p>

        {/* Input card */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.35 }} style={{ background: 'var(--bg-surface)', border: `1px solid ${error ? 'var(--accent-amber)' : 'var(--border-mid)'}`, borderRadius: 'var(--radius-md)', overflow: 'hidden', transition: 'border-color 0.2s' }}>
          {/* Header bar */}
          <div style={{ padding: '7px 14px', borderBottom: '1px solid var(--border-mid)', display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-elevated)' }}>
            <div style={{ display: 'flex', gap: 5 }}>
              {['#3A3A40', '#3A3A40', '#3A3A40'].map((c, i) => (
                <div key={i} style={{ width: 7, height: 7, borderRadius: '50%', background: c }} />
              ))}
            </div>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-faint)', letterSpacing: '0.06em', marginLeft: 4 }}>SCENE / SCRIPT</span>
          </div>

          <div style={{ position: 'relative' }}>
            <textarea
              ref={textareaRef}
              value={scriptText}
              onChange={e => setScriptText(e.target.value)}
              placeholder={scriptText ? PLACEHOLDER : ''}
              disabled={isGenerating}
              rows={12}
              style={{ width: '100%', background: 'transparent', padding: '14px 16px', fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.8, color: 'var(--text-primary)', border: 'none', outline: 'none', display: 'block', resize: 'none', position: 'relative', zIndex: 1 }}
            />
            {!scriptText && !isGenerating && (
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, padding: '14px 16px', fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.8, color: 'var(--text-muted)', pointerEvents: 'none', whiteSpace: 'pre-wrap', zIndex: 0 }}>
                {typingPlaceholder}
                <motion.span animate={{ opacity: [1, 0, 1] }} transition={{ duration: 0.9, repeat: Infinity }} style={{ display: 'inline-block', width: 1, height: '1em', background: 'var(--text-muted)', verticalAlign: 'text-bottom', marginLeft: 1 }} />
              </div>
            )}
          </div>

          {/* Action row */}
          <div style={{ padding: '9px 14px', borderTop: '1px solid var(--border-mid)', display: 'flex', alignItems: 'center', gap: 10, background: 'var(--bg-elevated)', minHeight: 52 }}>
            <AnimatePresence mode="wait">
              {error ? (
                <motion.div key="error" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                  <div style={{ width: 3, height: 3, borderRadius: '50%', background: 'var(--accent-amber)', flexShrink: 0 }} />
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', flex: 1, lineHeight: 1.4 }}>Couldn't break down this scene right now.</span>
                  <motion.button onClick={handleRetry} whileTap={{ scale: 0.95 }} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 10px', background: 'var(--accent-amber-dim)', border: '1px solid var(--accent-amber)', borderRadius: 'var(--radius-sm)', color: 'var(--accent-amber)', fontSize: 10, cursor: 'pointer', fontFamily: 'var(--font-mono)', letterSpacing: '0.03em', flexShrink: 0 }}>
                    <RefreshCw size={10} />
                    RETRY
                  </motion.button>
                </motion.div>
              ) : isGenerating ? (
                <motion.div key="generating" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
                  <ApertureLoader progress={loadPct / 100} />
                  <div style={{ flex: 1 }}>
                    <div style={{ height: 18, overflow: 'hidden', marginBottom: 5 }}>
                      <AnimatePresence mode="wait">
                        <motion.span key={stepLabel} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35 }} style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)', letterSpacing: '0.03em' }}>{stepLabel}</motion.span>
                      </AnimatePresence>
                    </div>
                    <div style={{ height: 2, background: 'var(--border-mid)', borderRadius: 1, overflow: 'hidden' }}>
                      <motion.div style={{ height: '100%', background: 'var(--accent-amber)', boxShadow: '0 0 4px var(--accent-amber)', borderRadius: 1 }} animate={{ width: `${loadPct}%` }} transition={{ ease: 'easeOut', duration: 0.4 }} />
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                  <span style={{ fontSize: 10, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
                    {scriptText.length > 0 ? `${scriptText.split(/\s+/).filter(Boolean).length} words` : ''}
                  </span>
                  <div style={{ flex: 1 }} />
                  {scriptText.length === 0 && (
                    <motion.button whileTap={{ scale: 0.96 }} onClick={() => setScriptText(PLACEHOLDER)} style={{ padding: '3px 8px', background: 'transparent', border: 'none', color: 'var(--text-faint)', fontSize: 10, cursor: 'pointer', fontFamily: 'var(--font-mono)', letterSpacing: '0.04em', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                      load sample
                    </motion.button>
                  )}
                  <motion.button
                    onClick={handleGenerate}
                    whileTap={{ scale: 0.97 }}
                    disabled={scriptText.length < 5 || rateLimited}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '7px 18px',
                      background: scriptText.length > 4 && !rateLimited ? 'var(--accent-amber)' : 'var(--bg-overlay)',
                      border: 'none', borderRadius: 'var(--radius-sm)',
                      color: scriptText.length > 4 && !rateLimited ? 'var(--bg-base)' : 'var(--text-muted)',
                      fontSize: 12, fontWeight: 800,
                      cursor: scriptText.length > 4 && !rateLimited ? 'pointer' : 'not-allowed',
                      fontFamily: 'var(--font-mono)', letterSpacing: '0.05em',
                      transition: 'background 0.2s ease, color 0.2s ease',
                    }}
                    animate={scriptText.length > 10 && !rateLimited ? { boxShadow: ['0 0 0px transparent', '0 0 12px var(--accent-amber-glow)', '0 0 0px transparent'] } : { boxShadow: '0 0 0px transparent' }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                  >
                    GENERATE
                    <ChevronRight size={12} />
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Footer */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.55 }} style={{ display: 'flex', alignItems: 'center', gap: 0, marginTop: 20, borderTop: '1px solid var(--border-mid)', paddingTop: 14 }}>
          {[
            { label: 'STORYBOARD', value: '4–12 shots' },
            { label: 'ANIMATIC', value: 'auto-timed' },
            { label: 'MOOD BOARD', value: 'live palette' },
          ].map(({ label, value }, i) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, paddingRight: i < 2 ? 16 : 0, borderRight: i < 2 ? '1px solid var(--border-mid)' : 'none', marginRight: i < 2 ? 16 : 0 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 8, color: 'var(--text-faint)', letterSpacing: '0.08em' }}>{label}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--accent-amber)', fontWeight: 600 }}>{value}</span>
            </div>
          ))}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 5, padding: '3px 8px', background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)', borderRadius: 'var(--radius-sm)', flexShrink: 0 }}>
            <div style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--accent-violet)' }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 8, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>Built with IBM Bob</span>
          </div>
        </motion.div>
      </div>

      {/* RIGHT — Filmstrip */}
      <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, delay: 0.2, ease: 'easeOut' }} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <FilmstripPanel />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to right, var(--bg-base) 0%, transparent 10%)', pointerEvents: 'none', zIndex: 2 }} />
      </motion.div>
    </div>
  );
};
