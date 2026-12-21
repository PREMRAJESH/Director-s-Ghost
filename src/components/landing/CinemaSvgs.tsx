import React from 'react';
import { motion } from 'framer-motion';

export const ApertureReticleSvg: React.FC<{
  size?: number;
  className?: string;
}> = ({ size = 220, className = '' }) => {
  const ticks = Array.from({ length: 24 }, (_, i) => i * 15);
  const blades = Array.from({ length: 6 }, (_, i) => i * 60);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 240 240"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Outer focal-length ring */}
      <circle
        cx="120"
        cy="120"
        r="112"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="1"
      />

      {/* Slowly rotating degree ring */}
      <motion.g
        style={{ originX: '120px', originY: '120px' }}
        animate={{ rotate: 360 }}
        transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
      >
        {ticks.map((deg) => (
          <line
            key={deg}
            x1="120"
            y1={deg % 45 === 0 ? '10' : '16'}
            x2="120"
            y2="24"
            stroke={deg % 90 === 0 ? '#e8a33d' : 'currentColor'}
            strokeOpacity={deg % 90 === 0 ? 0.7 : 0.25}
            strokeWidth={deg % 90 === 0 ? '1.5' : '1'}
            transform={`rotate(${deg} 120 120)`}
          />
        ))}
        <circle
          cx="120"
          cy="120"
          r="94"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="4 6"
        />
      </motion.g>

      {/* Counter-rotating optical iris blades */}
      <motion.g
        style={{ originX: '120px', originY: '120px' }}
        animate={{ rotate: -360 }}
        transition={{ duration: 64, repeat: Infinity, ease: 'linear' }}
      >
        {blades.map((deg) => (
          <path
            key={deg}
            d="M120 56 L168 92 L144 120"
            stroke="currentColor"
            strokeOpacity="0.24"
            strokeWidth="1"
            transform={`rotate(${deg} 120 120)`}
          />
        ))}
        <circle
          cx="120"
          cy="120"
          r="52"
          stroke="#e8a33d"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
      </motion.g>

      {/* Precision center crosshair */}
      <line x1="106" y1="120" x2="114" y2="120" stroke="#e8a33d" strokeWidth="1.2" strokeOpacity="0.85" />
      <line x1="126" y1="120" x2="134" y2="120" stroke="#e8a33d" strokeWidth="1.2" strokeOpacity="0.85" />
      <line x1="120" y1="106" x2="120" y2="114" stroke="#e8a33d" strokeWidth="1.2" strokeOpacity="0.85" />
      <line x1="120" y1="126" x2="120" y2="134" stroke="#e8a33d" strokeWidth="1.2" strokeOpacity="0.85" />
      <circle cx="120" cy="120" r="2.5" fill="#e8a33d" fillOpacity="0.9" />
    </svg>
  );
};

export const ApertureMarkSvg: React.FC<{ size?: number; className?: string }> = ({
  size = 20,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <circle cx="12" cy="12" r="9.5" stroke="#e8a33d" strokeWidth="1.25" strokeOpacity="0.85" />
    <circle cx="12" cy="12" r="5" stroke="#e8a33d" strokeWidth="1" strokeOpacity="0.6" />
    <line x1="12" y1="2.5" x2="12" y2="7" stroke="#e8a33d" strokeWidth="1.1" strokeOpacity="0.85" />
    <line x1="12" y1="17" x2="12" y2="21.5" stroke="#e8a33d" strokeWidth="1.1" strokeOpacity="0.85" />
    <line x1="2.5" y1="12" x2="7" y2="12" stroke="#e8a33d" strokeWidth="1.1" strokeOpacity="0.85" />
    <line x1="17" y1="12" x2="21.5" y2="12" stroke="#e8a33d" strokeWidth="1.1" strokeOpacity="0.85" />
    <circle cx="12" cy="12" r="1.6" fill="#e8a33d" />
  </svg>
);

const FLOW_NODES = [
  { x: 64, label: 'Script', sub: 'FDX · PDF · Fountain' },
  { x: 256, label: "Director's Desk", sub: 'Beats & Continuity' },
  { x: 448, label: 'Visual Bibles', sub: 'Cast · Props · LUTs' },
  { x: 640, label: 'Board & 3D', sub: 'Shots & Pre-Viz' },
  { x: 832, label: 'Animatic', sub: '24 fps · Web Audio' },
  { x: 1024, label: 'Handoff', sub: 'PDF · XLSX · CSV' },
];

export const PipelineFlowSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`w-full overflow-x-auto ${className}`}>
    <svg
      viewBox="0 0 1088 92"
      fill="none"
      className="w-full min-w-[760px] h-auto"
      role="img"
      aria-label="Pre-production dataflow from Script through Director's Desk, Visual Bibles, Board and 3D Pre-Viz, Animatic, and Handoff exports"
    >
      {/* Base hairline track */}
      <line x1="64" y1="30" x2="1024" y2="30" stroke="#2c2c36" strokeWidth="1.5" />

      {/* Animated amber signal pulse gliding along the pipeline */}
      <motion.line
        x1="64"
        y1="30"
        x2="1024"
        y2="30"
        stroke="#e8a33d"
        strokeWidth="2"
        strokeDasharray="68 900"
        initial={{ strokeDashoffset: 68 }}
        animate={{ strokeDashoffset: -960 }}
        transition={{ duration: 4.8, repeat: Infinity, ease: 'linear' }}
      />

      {/* Nodes */}
      {FLOW_NODES.map((node, i) => (
        <g key={node.label}>
          <rect
            x={node.x - 10}
            y="20"
            width="20"
            height="20"
            rx="2"
            fill="#121216"
            stroke="#3a3a45"
            strokeWidth="1.2"
          />
          <motion.circle
            cx={node.x}
            cy="30"
            r="3.2"
            fill="#e8a33d"
            initial={{ opacity: 0.4 }}
            animate={{ opacity: [0.35, 1, 0.35] }}
            transition={{
              duration: 2.4,
              repeat: Infinity,
              delay: i * 0.35,
              ease: 'easeInOut',
            }}
          />
          <text
            x={node.x}
            y="62"
            textAnchor="middle"
            fill="#ececf0"
            fontSize="12"
            fontWeight="600"
            fontFamily="var(--font-ui)"
          >
            {node.label}
          </text>
          <text
            x={node.x}
            y="80"
            textAnchor="middle"
            fill="#8f8f9a"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
          >
            {node.sub}
          </text>
        </g>
      ))}
    </svg>
  </div>
);

export const CameraFrustumSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 220 96"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    {/* Camera body */}
    <rect x="14" y="34" width="32" height="28" rx="2" stroke="#e8a33d" strokeWidth="1.2" fill="#18181f" />
    <polygon points="46,41 58,36 58,60 46,55" stroke="#e8a33d" strokeWidth="1.1" fill="#18181f" />

    {/* Frustum rays */}
    <line x1="58" y1="36" x2="196" y2="12" stroke="#6c6c78" strokeWidth="1" strokeDasharray="3 4" />
    <line x1="58" y1="60" x2="196" y2="84" stroke="#6c6c78" strokeWidth="1" strokeDasharray="3 4" />
    <line x1="58" y1="48" x2="196" y2="48" stroke="#e8a33d" strokeOpacity="0.45" strokeWidth="1" />

    {/* Animated focal plane */}
    <motion.rect
      y="16"
      width="8"
      height="64"
      rx="1"
      stroke="#e8a33d"
      strokeWidth="1.2"
      fill="rgba(232,163,61,0.12)"
      initial={{ x: 96 }}
      animate={{ x: [96, 156, 96] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: [0.16, 1, 0.3, 1] }}
    />

    {/* Target frame plane */}
    <rect x="196" y="12" width="12" height="72" rx="1" stroke="#ececf0" strokeOpacity="0.45" strokeWidth="1.2" />
    <text x="14" y="84" fill="#8f8f9a" fontSize="9.5" fontFamily="var(--font-mono)">
      35mm · 2.39:1
    </text>
  </svg>
);

export const FilmSprocketRail: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 1200 10"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`w-full h-[10px] opacity-40 ${className}`}
  >
    <line x1="0" y1="0.5" x2="1200" y2="0.5" stroke="#2c2c36" strokeWidth="1" />
    <line x1="0" y1="9.5" x2="1200" y2="9.5" stroke="#2c2c36" strokeWidth="1" />
    {Array.from({ length: 48 }, (_, i) => (
      <rect
        key={i}
        x={i * 25 + 6}
        y="2.5"
        width="10"
        height="5"
        rx="1"
        fill="#2c2c36"
      />
    ))}
  </svg>
);
