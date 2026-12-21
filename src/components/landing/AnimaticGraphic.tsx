import React from 'react';
import { motion } from 'framer-motion';

const TRACK_CLIPS = [
  { label: '1/1 · WS', start: 0, width: 22, tone: '#2d2d34' },
  { label: '1/2 · MS', start: 23, width: 16, tone: '#383842' },
  { label: '1/3 · CU', start: 40, width: 14, tone: '#2c2c33' },
  { label: '1/4 · OTS', start: 55, width: 21, tone: '#3b372e' },
  { label: '1/5 · ECU', start: 77, width: 12, tone: '#2d2d34' },
  { label: '1/6 · WS', start: 90, width: 10, tone: '#27272d' },
];

const WAVE_BARS = Array.from({ length: 58 }, (_, i) => {
  const s = Math.sin(i * 0.55) * 0.5 + 0.5;
  const c = Math.cos(i * 0.23) * 0.35 + 0.65;
  return Math.max(14, Math.min(92, Math.round(s * c * 100)));
});

const PACING_POINTS =
  '0,72 10,64 20,66 30,48 40,52 50,30 60,38 70,18 80,26 90,46 100,58';

export const AnimaticGraphic: React.FC = () => {
  return (
    <div className="w-full h-full flex flex-col justify-between bg-[#0f0f12] border border-[#24242a] rounded-[3px] p-4 select-none">
      {/* Top ruler */}
      <div className="flex items-center justify-between text-[11px] font-mono-tech text-[#8f8f9a] border-b border-[#222228] pb-2">
        <span>00:00:00:00</span>
        <span>00:00:18:12</span>
        <span>00:00:36:00</span>
        <span>24 fps</span>
      </div>

      {/* Track stack */}
      <div className="relative space-y-2.5 my-4">
        {/* V1 Video Track */}
        <div className="flex items-center gap-3">
          <span className="w-7 text-[10px] font-mono-tech text-[#9a9aa6] shrink-0">V1</span>
          <div className="relative flex-1 h-8">
            {TRACK_CLIPS.map((clip) => (
              <div
                key={clip.label}
                style={{
                  left: `${clip.start}%`,
                  width: `${clip.width}%`,
                  backgroundColor: clip.tone,
                }}
                className="absolute top-0 bottom-0 rounded-[2px] border border-[#42424c] px-2 flex items-center overflow-hidden"
              >
                <span className="text-[10px] font-mono-tech text-[#e4e4ea] whitespace-nowrap truncate">
                  {clip.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* A1 Dialogue Waveform */}
        <div className="flex items-center gap-3">
          <span className="w-7 text-[10px] font-mono-tech text-[#9a9aa6] shrink-0">A1</span>
          <div className="flex-1 h-8 rounded-[2px] bg-[#16161b] border border-[#24242c] px-1.5 flex items-center justify-between gap-[2px]">
            {WAVE_BARS.map((h, i) => (
              <span
                key={i}
                style={{ height: `${h}%` }}
                className="flex-1 rounded-[1px] bg-[#7ba3cc]/65"
              />
            ))}
          </div>
        </div>

        {/* A2 Score */}
        <div className="flex items-center gap-3">
          <span className="w-7 text-[10px] font-mono-tech text-[#9a9aa6] shrink-0">A2</span>
          <div className="flex-1 h-6 rounded-[2px] bg-[#16161b] border border-[#24242c] px-2 flex items-center justify-between">
            <span className="text-[10px] font-mono-tech text-[#9a9aa6]">Ambient bow drone · -14 dB</span>
            <span className="text-[10px] font-mono-tech text-[#7b7b86]">Stereo</span>
          </div>
        </div>

        {/* Pacing Intensity Curve */}
        <div className="flex items-center gap-3 pt-1">
          <span className="w-7 text-[10px] font-mono-tech text-[#9a9aa6] shrink-0">PX</span>
          <div className="flex-1 h-10 rounded-[2px] bg-[#141418] border border-[#22222a] overflow-hidden">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id="dgPacingGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e8a33d" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#e8a33d" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <polygon
                points={`0,100 ${PACING_POINTS} 100,100`}
                fill="url(#dgPacingGrad)"
              />
              <polyline
                points={PACING_POINTS}
                fill="none"
                stroke="#e8a33d"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        </div>

        {/* Animated Amber Playhead */}
        <motion.div
          aria-hidden="true"
          className="absolute top-0 bottom-0 left-[44%] w-px bg-[#e8a33d] pointer-events-none"
          initial={{ x: -30 }}
          whileInView={{ x: 65 }}
          viewport={{ once: false, amount: 0.3 }}
          transition={{ duration: 4.2, ease: [0.16, 1, 0.3, 1], repeat: Infinity, repeatType: 'reverse' }}
        >
          <span className="block -ml-[4px] -mt-[2px] w-[9px] h-[6px] bg-[#e8a33d] rounded-[1px]" />
        </motion.div>
      </div>

      {/* Bottom meta */}
      <div className="flex items-center justify-between text-[11px] text-[#9a9aa6] border-t border-[#222228] pt-2">
        <span>Cut 01 — Board Assembly</span>
        <span className="font-mono-tech tabular-nums">6 shots · 4 audio stems</span>
      </div>
    </div>
  );
};
