import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Edit3, Check, RefreshCw, Camera, Clock, Maximize2 } from 'lucide-react';
import type { Shot } from '../data/mockScene';

interface StoryboardCanvasProps {
  shot: Shot;
  direction: 1 | -1;
  isPlaying: boolean;
  playbackProgress: number;
  onCameraNoteChange: (note: string) => void;
  onDialogueChange: (dialogue: string) => void;
  onRegenerate?: () => void;
  isRegenerating?: boolean;
}

const PLACEHOLDER_PREFIX = 'data:image/svg+xml';

interface ShotInfoTagProps {
  icon: React.FC<{ size?: number }>;
  label: string;
  color?: string;
}

function ShotInfoTag({ icon: Icon, label, color }: ShotInfoTagProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: '3px 8px',
        borderRadius: 'var(--radius-sm)',
        background: 'rgba(8,8,10,0.75)',
        backdropFilter: 'blur(6px)',
        border: '1px solid rgba(255,255,255,0.06)',
        fontSize: 10,
        fontFamily: 'var(--font-mono)',
        color: color ?? 'rgba(255,255,255,0.75)',
      }}
    >
      <Icon size={10} />
      {label}
    </div>
  );
}

function AIBadge({ label = 'AI Suggested' }: { label?: string }) {
  return (
    <motion.div
      animate={{ opacity: [0.6, 1, 0.6] }}
      transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        padding: '2px 6px',
        borderRadius: 'var(--radius-sm)',
        background: 'var(--accent-violet-dim)',
        border: '1px solid rgba(139,127,232,0.2)',
        fontSize: 9,
        fontWeight: 600,
        color: 'var(--accent-violet)',
        fontFamily: 'var(--font-mono)',
        letterSpacing: '0.03em',
        userSelect: 'none',
      }}
    >
      <Sparkles size={8} />
      {label}
    </motion.div>
  );
}

interface EditableFieldProps {
  value: string;
  onChange: (v: string) => void;
  isAI: boolean;
  placeholder: string;
  multiline?: boolean;
}

function EditableField({ value, onChange, isAI, placeholder, multiline = false }: EditableFieldProps) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleBlur = () => {
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const sharedStyle: React.CSSProperties = {
    width: '100%',
    background: editing ? 'var(--bg-hover)' : 'transparent',
    border: editing ? '1px solid var(--border-bold)' : '1px solid transparent',
    borderRadius: 'var(--radius-sm)',
    padding: editing ? '8px 10px' : '0',
    fontSize: 13,
    color: value ? 'var(--text-primary)' : 'var(--text-muted)',
    fontFamily: 'var(--font-mono)',
    lineHeight: 1.6,
    transition: 'all var(--duration-fast) ease',
    cursor: editing ? 'text' : 'pointer',
    resize: 'none',
    outline: 'none',
  };

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
        {isAI && !editing && <AIBadge />}
        {saved && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{ display: 'flex', alignItems: 'center', gap: 3 }}
          >
            <Check size={10} color="var(--accent-amber)" />
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Saved</span>
          </motion.div>
        )}
        {!editing && (
          <motion.div
            whileHover={{ opacity: 1 }}
            style={{ opacity: 0.25, cursor: 'pointer', marginLeft: 'auto' }}
            onClick={() => setEditing(true)}
          >
            <Edit3 size={11} color="var(--text-secondary)" />
          </motion.div>
        )}
      </div>
      {multiline ? (
        <textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={handleBlur}
          placeholder={placeholder}
          rows={editing ? 4 : 2}
          style={sharedStyle}
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={handleBlur}
          placeholder={placeholder}
          style={sharedStyle}
        />
      )}
    </div>
  );
}

export const StoryboardCanvas: React.FC<StoryboardCanvasProps> = ({
  shot,
  direction,
  isPlaying,
  playbackProgress,
  onCameraNoteChange,
  onDialogueChange,
  onRegenerate,
  isRegenerating = false,
}) => {
  const isFailed = shot.imageUrl?.startsWith(PLACEHOLDER_PREFIX) ?? false;
  const kenBurnsScale = isPlaying && !isFailed ? 1 + playbackProgress * 0.08 : 1.0;

  const typeColor = {
    'WIDE': '#4A7FA8', 'MS': '#6B9E6B', 'CU': '#C4823D',
    'ECU': '#C4603D', 'OTS': '#8B6BBE', 'POV': '#BE6B8B',
    'INSERT': '#8B8B3D', 'TWO-SHOT': '#3D8B8B',
  }[shot.type] || '#fff';

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        padding: 'var(--space-5)',
        gap: 'var(--space-4)',
      }}
    >
      <AnimatePresence mode="wait" custom={direction}>
        <motion.div
          key={shot.id}
          custom={direction}
          variants={{
            enter: (d: number) => ({ x: d * 60, opacity: 0, scale: 0.97 }),
            center: { x: 0, opacity: 1, scale: 1 },
            exit: (d: number) => ({ x: d * -60, opacity: 0, scale: 0.97 }),
          }}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ type: 'spring', stiffness: 300, damping: 35, duration: 0.3 }}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', flex: 1 }}
        >
          {/* Main storyboard frame */}
          <div
            style={{
              position: 'relative',
              borderRadius: 'var(--radius-lg)',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-xl)',
              background: '#000',
              flex: '0 0 auto',
              aspectRatio: '16/9',
              maxHeight: 'calc(100vh - 380px)',
              border: '1px solid rgba(255,255,255,0.04)',
            }}
          >
            {/* Film edge accent — subtle amber line at top */}
            <div
              style={{
                position: 'absolute',
                top: 0, left: 0, right: 0,
                height: 2,
                background: `linear-gradient(90deg, var(--accent-amber) 0%, transparent 80%)`,
                zIndex: 3,
                opacity: 0.6,
              }}
            />

            {/* Image area */}
            <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
              <motion.img
                src={shot.imageUrl}
                alt={`Shot ${shot.number}`}
                animate={{
                  scale: kenBurnsScale,
                  x: isPlaying ? playbackProgress * 12 - 6 : 0,
                }}
                transition={{ ease: 'linear', duration: 0 }}
                style={{
                  width: '100%', height: '100%',
                  objectFit: 'cover', display: 'block',
                  transformOrigin: 'center center',
                  filter: 'grayscale(0.2) brightness(0.78) contrast(1.05)',
                }}
              />
            </div>

            {/* Top-left HUD: shot number + type */}
            <div
              style={{
                position: 'absolute',
                top: 12, left: 14,
                zIndex: 3,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12, fontWeight: 700,
                  color: 'rgba(255,255,255,0.9)',
                  padding: '3px 8px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(8,8,10,0.75)',
                  backdropFilter: 'blur(6px)',
                  border: '1px solid rgba(255,255,255,0.06)',
                  letterSpacing: '0.06em',
                }}
              >
                {String(shot.number).padStart(2, '0')}
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10, fontWeight: 700,
                  color: typeColor,
                  padding: '3px 8px',
                  borderRadius: 'var(--radius-sm)',
                  background: `rgba(8,8,10,0.75)`,
                  backdropFilter: 'blur(6px)',
                  border: `1px solid ${typeColor}44`,
                  letterSpacing: '0.04em',
                }}
              >
                {shot.type}
              </div>
            </div>

            {/* Middle-right info tags stack */}
            <div
              style={{
                position: 'absolute',
                top: 12, right: 14,
                zIndex: 3,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                alignItems: 'flex-end',
              }}
            >
              <ShotInfoTag icon={Camera} label={shot.lens} />
              <ShotInfoTag icon={Clock} label={`${shot.duration}s`} color="var(--accent-amber)" />
            </div>

            {/* Bottom-left: dialogue overlay (if exists) */}
            {shot.dialogue && (
              <div
                style={{
                  position: 'absolute',
                  bottom: 14,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 3,
                  textAlign: 'center',
                  maxWidth: '70%',
                }}
              >
                <div
                  style={{
                    display: 'inline-block',
                    padding: '4px 14px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(8,8,10,0.8)',
                    backdropFilter: 'blur(6px)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <span
                    style={{
                      fontFamily: 'var(--font-ui)',
                      fontSize: 12,
                      color: 'rgba(255,255,255,0.85)',
                      fontStyle: 'italic',
                      lineHeight: 1.5,
                    }}
                  >
                    "{shot.dialogue}"
                  </span>
                </div>
              </div>
            )}

            {/* Movement badge — bottom right */}
            <div
              style={{
                position: 'absolute',
                bottom: 14, right: 14,
                zIndex: 3,
              }}
            >
              <ShotInfoTag icon={Maximize2} label={shot.movement} />
            </div>

            {/* Regenerate overlay */}
            {(isFailed || isRegenerating) && onRegenerate && (
              <div
                style={{
                  position: 'absolute', inset: 0,
                  zIndex: 5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(8,8,10,0.6)',
                  backdropFilter: 'blur(4px)',
                }}
              >
                <motion.button
                  onClick={onRegenerate}
                  disabled={isRegenerating}
                  whileTap={{ scale: 0.95 }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '9px 18px',
                    borderRadius: 'var(--radius-md)',
                    background: isRegenerating ? 'rgba(139,127,232,0.12)' : 'var(--accent-amber)',
                    border: isRegenerating ? '1px solid var(--accent-violet)' : 'none',
                    color: isRegenerating ? 'var(--accent-violet)' : 'var(--bg-base)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: '0.03em',
                    cursor: isRegenerating ? 'wait' : 'pointer',
                    transition: 'all var(--duration-fast) ease',
                  }}
                >
                  <RefreshCw size={13} style={isRegenerating ? { animation: 'spin 1.5s linear infinite' } : {}} />
                  {isRegenerating ? 'Generating…' : 'Regenerate'}
                </motion.button>
              </div>
            )}

            {/* Playback progress bar */}
            {isPlaying && (
              <div
                style={{
                  position: 'absolute',
                  bottom: 0, left: 0, right: 0,
                  height: 2,
                  background: 'rgba(255,255,255,0.06)',
                  zIndex: 4,
                }}
              >
                <motion.div
                  style={{
                    height: '100%',
                    background: 'var(--accent-amber)',
                    width: `${playbackProgress * 100}%`,
                    boxShadow: '0 0 6px var(--accent-amber)',
                  }}
                />
              </div>
            )}
          </div>

          {/* Notes section */}
          <div
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-mid)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-4)',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 'var(--space-4)',
            }}
          >
            <div>
              <p
                style={{
                  fontSize: 10, fontWeight: 600,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  marginBottom: 8,
                }}
              >
                Camera Note
              </p>
              <EditableField
                value={shot.cameraNote}
                onChange={onCameraNoteChange}
                isAI={shot.aiGenerated.cameraNote}
                placeholder="Add camera direction…"
                multiline
              />
            </div>
            <div>
              <p
                style={{
                  fontSize: 10, fontWeight: 600,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  marginBottom: 8,
                }}
              >
                Dialogue / Action
              </p>
              <EditableField
                value={shot.dialogue}
                onChange={onDialogueChange}
                isAI={shot.aiGenerated.dialogue}
                placeholder="No dialogue in this shot…"
                multiline
              />
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
