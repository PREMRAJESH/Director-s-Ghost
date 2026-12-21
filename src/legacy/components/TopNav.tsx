import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Film, Layers, Palette, Download, Edit3, Check } from 'lucide-react';
import type { Scene } from '../data/mockScene';

interface TopNavProps {
  scene: Scene;
  activeTab: 'storyboard' | 'shotlist' | 'moodboard' | 'export';
  onTabChange: (tab: 'storyboard' | 'shotlist' | 'moodboard' | 'export') => void;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

interface Tab {
  id: 'storyboard' | 'shotlist' | 'moodboard' | 'export';
  label: string;
  icon: React.FC<{ size?: number }>;
  isSecondary?: boolean;
}

export const TopNav: React.FC<TopNavProps> = ({ scene, activeTab, onTabChange }) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [title, setTitle] = useState(scene.title);
  const [isSaved, setIsSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const tabs: Tab[] = [
    { id: 'storyboard', label: 'Storyboard', icon: Film },
    { id: 'shotlist', label: 'Shot List', icon: Layers },
    { id: 'moodboard', label: 'Mood Board', icon: Palette, isSecondary: true },
    { id: 'export', label: 'Export', icon: Download, isSecondary: true },
  ];

  const handleTitleClick = () => {
    setIsEditingTitle(true);
    setTimeout(() => inputRef.current?.focus(), 10);
  };

  const handleTitleBlur = () => {
    setIsEditingTitle(false);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  useEffect(() => {
    setTitle(scene.title);
  }, [scene.title]);

  return (
    <nav
      style={{
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-mid)',
        height: 48,
        display: 'flex',
        alignItems: 'center',
        padding: '0 var(--space-4)',
        gap: 'var(--space-4)',
        flexShrink: 0,
        position: 'relative',
        zIndex: 50,
      }}
    >
      {/* Logo */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginRight: 4,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: 20,
            height: 20,
            borderRadius: '50%',
            border: '1.5px solid var(--accent-amber)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--accent-amber)' }} />
        </div>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            fontWeight: 600,
            color: 'var(--accent-amber)',
            letterSpacing: '0.08em',
          }}
        >
          DG
        </span>
      </div>

      <div style={{ width: 1, height: 20, background: 'var(--border-mid)' }} />

      {/* Scene title */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: '0 1 260px' }}>
        {isEditingTitle ? (
          <input
            ref={inputRef}
            value={title}
            onChange={e => setTitle(e.target.value)}
            onBlur={handleTitleBlur}
            onKeyDown={e => { if (e.key === 'Enter') inputRef.current?.blur(); }}
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              fontWeight: 500,
              color: 'var(--text-primary)',
              background: 'var(--bg-hover)',
              border: '1px solid var(--border-bold)',
              borderRadius: 'var(--radius-sm)',
              padding: '3px 8px',
              width: '100%',
            }}
          />
        ) : (
          <motion.button
            onClick={handleTitleClick}
            whileHover={{ opacity: 0.8 }}
            whileTap={{ scale: 0.98 }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'none',
              border: 'none',
              cursor: 'text',
              padding: '2px 4px',
              borderRadius: 'var(--radius-sm)',
              minWidth: 0,
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'var(--text-secondary)',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {title}
            </span>
            <Edit3 size={10} color="var(--text-faint)" />
          </motion.button>
        )}
      </div>

      {/* Autosave indicator */}
      {isSaved && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          style={{ display: 'flex', alignItems: 'center', gap: 4 }}
        >
          <Check size={11} color="var(--accent-amber)" />
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Saved</span>
        </motion.div>
      )}

      <div style={{ flex: 1 }} />

      {/* Stats */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '3px 10px',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-mid)',
          borderRadius: 'var(--radius-sm)',
        }}
      >
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
          {scene.shots.length} shots · {formatTime(scene.totalDuration)}
        </span>
      </div>

      <div style={{ width: 1, height: 20, background: 'var(--border-mid)' }} />

      {/* Tab bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        {tabs.map(({ id, label, icon: Icon, isSecondary }) => {
          const isActive = activeTab === id;
          return (
            <motion.button
              key={id}
              onClick={() => onTabChange(id)}
              whileTap={{ scale: 0.96 }}
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'none',
                border: 'none',
                color: isActive ? 'var(--text-primary)' : isSecondary ? 'var(--text-muted)' : 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: isActive ? 600 : 400,
                transition: 'color var(--duration-fast) ease',
              }}
            >
              <Icon size={13} />
              {label}
              {/* Active underline indicator */}
              {isActive && (
                <motion.div
                  layoutId="nav-underline"
                  style={{
                    position: 'absolute',
                    bottom: -2,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: '70%',
                    height: 2,
                    borderRadius: 1,
                    background: 'var(--accent-amber)',
                  }}
                />
              )}
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
};
