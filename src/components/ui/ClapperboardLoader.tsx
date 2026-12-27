import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BrandMark } from './BrandLogo';

interface ClapperboardLoaderProps {
  /** Primary status caption shown beneath the slate */
  label?: string;
  /** Optional subtitle (e.g. production title or initialization step) */
  sublabel?: string;
  /** Compact inline mode vs. full-viewport theatrical boot overlay */
  compact?: boolean;
  /** Cycle continuously while loading (default true) */
  loop?: boolean;
  /** Scene/Take slate numbers */
  scene?: string;
  take?: string;
  roll?: string;
}

function formatRollingTimecode(frame: number): string {
  const fps = 24;
  const f = frame % fps;
  const totalSec = Math.floor(frame / fps);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600) % 24;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}

const STRIPE_COUNT = 8;

export const ClapperboardLoader: React.FC<ClapperboardLoaderProps> = ({
  compact = false,
  loop = true,
  scene = '01',
  take = '01',
  roll = 'A01',
}) => {
  const reducedMotion = useReducedMotion();
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      setFrame((prev) => prev + 1);
    }, 42); // ~24 fps cinema cadence
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  const widthClass = compact ? 'w-[196px]' : 'w-[280px] sm:w-[320px]';

  const clapGraphic = (
    <div className={`relative ${widthClass} select-none`} aria-hidden="true">
      {/* Subtle amber flash along the seam right when the sticks snap closed */}
      {!reducedMotion && (
        <motion.div
          className="absolute left-2 right-2 top-[34px] h-[2px] rounded-full bg-[#f5c06b] blur-[3px] pointer-events-none z-30"
          initial={{ opacity: 0, scaleX: 0.35 }}
          animate={{
            opacity: [0, 0, 0.95, 0, 0],
            scaleX: [0.35, 0.35, 1.08, 1.2, 0.35],
          }}
          transition={{
            duration: 1.55,
            times: [0, 0.44, 0.5, 0.62, 1],
            repeat: loop ? Infinity : 0,
            ease: 'easeOut',
          }}
        />
      )}

      {/* Subtle vertical recoil of the entire slate on impact */}
      <motion.div
        animate={
          reducedMotion
            ? undefined
            : {
                y: [0, -2, 3, 0, 0],
              }
        }
        transition={{
          duration: 1.55,
          times: [0, 0.42, 0.51, 0.62, 1],
          repeat: loop ? Infinity : 0,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="relative"
      >
        {/* Top Hinged Clapstick Arm */}
        <motion.div
          style={{ transformOrigin: '14px 100%' }}
          initial={{ rotate: reducedMotion ? 0 : -24 }}
          animate={
            reducedMotion
              ? { rotate: 0 }
              : {
                  rotate: [-24, -27, 0, 1.2, 0, -24],
                }
          }
          transition={{
            duration: 1.55,
            times: [0, 0.38, 0.49, 0.54, 0.68, 1],
            repeat: loop ? Infinity : 0,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="relative z-20 h-[26px] w-full rounded-t-[4px] overflow-hidden border border-[#3a3a45] bg-[#141418] shadow-lg"
        >
          <svg viewBox="0 0 320 26" className="w-full h-full block" preserveAspectRatio="none">
            <rect width="320" height="26" fill="#141418" />
            {Array.from({ length: STRIPE_COUNT }, (_, idx) => {
              const x = idx * 44 - 8;
              return (
                <polygon
                  key={idx}
                  points={`${x},26 ${x + 22},26 ${x + 34},0 ${x + 12},0`}
                  fill={idx % 2 === 0 ? '#f2f2f4' : '#e8a33d'}
                />
              );
            })}
            {/* Pivot screw rivet */}
            <circle cx="14" cy="18" r="3.5" fill="#101014" stroke="#f2f2f4" strokeWidth="1.2" />
          </svg>
        </motion.div>

        {/* Bottom Fixed Striped Stick */}
        <div className="relative z-10 h-[22px] w-full overflow-hidden border-x border-b border-[#34343e] bg-[#121216]">
          <svg viewBox="0 0 320 22" className="w-full h-full block" preserveAspectRatio="none">
            <rect width="320" height="22" fill="#121216" />
            {Array.from({ length: STRIPE_COUNT }, (_, idx) => {
              const x = idx * 44 - 8;
              return (
                <polygon
                  key={idx}
                  points={`${x},0 ${x + 22},0 ${x + 34},22 ${x + 12},22`}
                  fill={idx % 2 === 0 ? '#f2f2f4' : '#e8a33d'}
                  fillOpacity="0.95"
                />
              );
            })}
            {/* Steel hinge plate */}
            <path d="M0 0 H28 L34 22 H0 Z" fill="#1c1c23" stroke="#3c3c47" strokeWidth="1" />
            <circle cx="10" cy="7" r="1.9" fill="#9a9aa6" />
            <circle cx="10" cy="15" r="1.9" fill="#9a9aa6" />
            <circle cx="22" cy="11" r="1.9" fill="#9a9aa6" />
          </svg>
        </div>

        {/* Matte Obsidian Slate Body */}
        <div className="w-full rounded-b-[5px] border-x border-b border-[#2e2e38] bg-[#111115] shadow-2xl px-4 pt-3.5 pb-4 text-[#f5f5f7]">
          {/* Production Header Row */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#25252e]">
            <div className="flex items-center gap-2 min-w-0">
              <BrandMark size={compact ? 20 : 24} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] font-mono-tech uppercase tracking-[0.16em] text-[#8f8f9a]">
                  Production
                </div>
                <div className={`${compact ? 'text-[12px]' : 'text-[14px]'} font-semibold tracking-[-0.02em] truncate`}>
                  Director&apos;s Ghost
                </div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[9px] font-mono-tech uppercase tracking-[0.14em] text-[#8f8f9a]">
                Sync
              </div>
              <div className="text-[11px] font-mono-tech tabular-nums text-[#e8a33d] font-semibold">
                {formatRollingTimecode(frame)}
              </div>
            </div>
          </div>

          {/* Scene / Take / Roll Grid */}
          <div className="grid grid-cols-3 divide-x divide-[#25252e] pt-2.5 text-center">
            <div className="px-1">
              <div className="text-[9px] font-mono-tech uppercase tracking-[0.14em] text-[#8f8f9a]">
                Scene
              </div>
              <div className={`${compact ? 'text-[15px]' : 'text-[20px]'} font-mono-tech tabular-nums font-semibold text-[#f5f5f7] leading-tight mt-0.5`}>
                {scene}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[9px] font-mono-tech uppercase tracking-[0.14em] text-[#8f8f9a]">
                Take
              </div>
              <div className={`${compact ? 'text-[15px]' : 'text-[20px]'} font-mono-tech tabular-nums font-semibold text-[#e8a33d] leading-tight mt-0.5`}>
                {take}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[9px] font-mono-tech uppercase tracking-[0.14em] text-[#8f8f9a]">
                Roll
              </div>
              <div className={`${compact ? 'text-[15px]' : 'text-[20px]'} font-mono-tech tabular-nums font-semibold text-[#f5f5f7] leading-tight mt-0.5`}>
                {roll}
              </div>
            </div>
          </div>

          {/* Quiet Footer Spec Line */}
          {!compact && (
            <div className="mt-3 pt-2 border-t border-[#1e1e26] flex items-center justify-between text-[9px] font-mono-tech text-[#7c7c88] tracking-[0.08em]">
              <span>24 FPS · LOCAL</span>
              <span>ACTION</span>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );

  return clapGraphic;
};

export const ClapperboardLoaderScreen: React.FC<ClapperboardLoaderProps> = (props) => {
  const reducedMotion = useReducedMotion();

  if (props.compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={props.label ?? "Loading Director's Ghost"}
        className="flex flex-col items-center justify-center gap-4 p-6"
      >
        <ClapperboardLoader {...props} />
        {props.label && (
          <div className="text-[12px] font-medium text-[#d4d4de]">{props.label}</div>
        )}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={props.label ?? "Loading Director's Ghost"}
      className="fixed inset-0 z-[100] w-screen h-screen bg-[#09090c] flex flex-col items-center justify-center px-6 overflow-hidden"
    >
      {/* Subtle viewfinder corner hairlines */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-6 sm:inset-10">
        <span className="absolute top-0 left-0 w-7 h-7 border-t border-l border-[#f5f5f7]/15" />
        <span className="absolute top-0 right-0 w-7 h-7 border-t border-r border-[#f5f5f7]/15" />
        <span className="absolute bottom-0 left-0 w-7 h-7 border-b border-l border-[#f5f5f7]/15" />
        <span className="absolute bottom-0 right-0 w-7 h-7 border-b border-r border-[#f5f5f7]/15" />
      </div>

      {/* Subtle ambient warm pool behind the slate */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[420px] h-[280px] rounded-full bg-[#e8a33d]/[0.07] blur-[90px]"
      />

      <div className="relative z-10 flex flex-col items-center gap-8">
        <ClapperboardLoader {...props} />

        <div className="flex flex-col items-center gap-2.5 text-center">
          <div className="text-[15px] font-semibold tracking-[-0.015em] text-[#f5f5f7]">
            {props.label ?? "Preparing Director's Ghost"}
          </div>
          {props.sublabel && (
            <div className="text-[12px] text-[#9a9aa6]">
              {props.sublabel}
            </div>
          )}

          {/* Crisp amber progress track */}
          <div className="mt-2 w-[220px] h-[2px] bg-[#22222a] overflow-hidden rounded-full">
            <motion.div
              className="h-full w-1/2 bg-[#e8a33d]"
              initial={{ x: '-100%' }}
              animate={reducedMotion ? { x: '50%' } : { x: ['-100%', '200%'] }}
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : { duration: 1.55, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};
