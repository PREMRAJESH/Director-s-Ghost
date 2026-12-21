import React, { useRef, useState } from 'react';
import { motion, Reorder } from 'framer-motion';
import { GripVertical } from 'lucide-react';
import type { Shot } from '../data/mockScene';

interface ShotCardProps {
  shot: Shot;
  isActive: boolean;
  onClick: () => void;
  index: number;
}

const shotTypeColors: Record<string, string> = {
  'WIDE': '#4A7FA8',
  'MS': '#6B9E6B',
  'CU': '#C4823D',
  'ECU': '#C4603D',
  'OTS': '#8B6BBE',
  'POV': '#BE6B8B',
  'INSERT': '#8B8B3D',
  'TWO-SHOT': '#3D8B8B',
};

export const ShotCard: React.FC<ShotCardProps> = ({ shot, isActive, onClick, index: _index }) => {
  const [isHovered, setIsHovered] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  return (
    <Reorder.Item
      value={shot}
      id={shot.id}
      style={{ listStyle: 'none' }}
      whileDrag={{
        scale: 1.03,
        boxShadow: 'var(--shadow-xl)',
        zIndex: 100,
        cursor: 'grabbing',
      }}
      dragElastic={0.1}
      dragConstraints={{ top: 0, bottom: 0 }}
    >
      <motion.div
        ref={cardRef}
        layout
        layoutId={`shot-card-${shot.id}`}
        onClick={onClick}
        onHoverStart={() => setIsHovered(true)}
        onHoverEnd={() => setIsHovered(false)}
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.99 }}
        animate={{ scale: isActive ? 1.01 : 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '9px 10px 9px 8px',
          borderRadius: 'var(--radius-md)',
          background: isActive ? 'var(--bg-overlay)' : 'transparent',
          border: `1px solid ${isActive ? 'rgba(232,163,61,0.2)' : 'transparent'}`,
          borderLeft: `2.5px solid ${isActive ? 'var(--accent-amber)' : 'transparent'}`,
          cursor: 'pointer',
          position: 'relative',
          userSelect: 'none',
          transition: 'background var(--duration-fast) ease, border-color var(--duration-fast) ease',
        }}
      >
        {isActive && (
          <motion.div
            layoutId="shot-card-active-glow"
            style={{
              position: 'absolute', inset: 0,
              borderRadius: 'var(--radius-md)',
              background: 'linear-gradient(90deg, rgba(232,163,61,0.05) 0%, transparent 100%)',
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Thumbnail — 16:9 aspect ratio */}
        <div
          style={{
            width: 72,
            borderRadius: 3,
            overflow: 'hidden',
            flexShrink: 0,
            background: 'var(--bg-elevated)',
            position: 'relative',
            aspectRatio: '16/9',
          }}
        >
          <img
            src={shot.imageUrl}
            alt={`Shot ${shot.number}`}
            style={{
              width: '100%', height: '100%',
              objectFit: 'cover', display: 'block',
              filter: 'grayscale(0.2) brightness(0.78) contrast(1.05)',
            }}
            loading="lazy"
          />
          {/* Shot number badge on thumbnail */}
          <div
            style={{
              position: 'absolute', bottom: 2, left: 2,
              fontFamily: 'var(--font-mono)',
              fontSize: 8, fontWeight: 700,
              color: 'rgba(255,255,255,0.85)',
              background: 'rgba(0,0,0,0.65)',
              padding: '0px 4px',
              borderRadius: 2,
              lineHeight: '15px',
            }}
          >
            {String(shot.number).padStart(2, '0')}
          </div>
        </div>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
            <span
              style={{
                fontSize: 9,
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
                color: shotTypeColors[shot.type] || 'var(--text-muted)',
                background: `${shotTypeColors[shot.type]}18` || 'var(--bg-elevated)',
                padding: '1px 5px',
                borderRadius: 2,
                letterSpacing: '0.04em',
                lineHeight: '16px',
              }}
            >
              {shot.type}
            </span>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                color: 'var(--text-faint)',
              }}
            >
              {shot.lens}
            </span>
          </div>
          <p
            style={{
              fontSize: 11,
              color: 'var(--text-secondary)',
              lineHeight: 1.4,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {shot.cameraNote.slice(0, 70)}{shot.cameraNote.length > 70 ? '…' : ''}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-faint)' }}>
              {shot.duration}s
            </span>
            {shot.dialogue && (
              <>
                <span style={{ color: 'var(--text-faint)', fontSize: 9 }}>·</span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 9, color: 'var(--text-muted)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    maxWidth: 80,
                  }}
                >
                  "{shot.dialogue.slice(0, 40)}{shot.dialogue.length > 40 ? '…' : ''}"
                </span>
              </>
            )}
          </div>
        </div>

        {/* Drag handle */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: isHovered ? 0.4 : 0,
            transition: 'opacity 0.15s',
            cursor: 'grab',
            padding: 2,
          }}
        >
          <GripVertical size={13} color="var(--text-muted)" />
        </div>
      </motion.div>
    </Reorder.Item>
  );
};

interface ShotListPanelProps {
  shots: Shot[];
  activeIndex: number;
  onShotSelect: (index: number) => void;
  onReorder: (shots: Shot[]) => void;
}

export const ShotListPanel: React.FC<ShotListPanelProps> = ({
  shots,
  activeIndex,
  onShotSelect,
  onReorder,
}) => {
  return (
    <div
      style={{
        width: 280,
        flexShrink: 0,
        background: 'var(--bg-surface)',
        borderRight: '1px solid var(--border-mid)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '10px var(--space-4)',
          borderBottom: '1px solid var(--border-mid)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span
          style={{
            fontSize: 10,
            fontWeight: 600,
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
          }}
        >
          Shot List
        </span>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            color: 'var(--text-faint)',
          }}
        >
          {shots.length}
        </span>
      </div>

      {/* List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-2)' }}>
        <Reorder.Group
          axis="y"
          values={shots}
          onReorder={onReorder}
          style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
        >
          {shots.map((shot, i) => (
            <ShotCard
              key={shot.id}
              shot={shot}
              index={i}
              isActive={i === activeIndex}
              onClick={() => onShotSelect(i)}
            />
          ))}
        </Reorder.Group>
      </div>
    </div>
  );
};
