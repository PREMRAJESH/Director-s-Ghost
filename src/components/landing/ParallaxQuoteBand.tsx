import React, { useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Film } from 'lucide-react';
import { ApertureReticleSvg } from './CinemaSvgs';

interface ParallaxQuoteBandProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  image: string;
  alt: string;
}

export const ParallaxQuoteBand: React.FC<ParallaxQuoteBandProps> = ({
  scrollContainerRef,
  image,
  alt,
}) => {
  const bandRef = useRef<HTMLElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const { scrollYProgress } = useScroll({
    container: scrollContainerRef,
    target: bandRef,
    offset: ['start end', 'end start'],
  });

  const mediaY = useTransform(scrollYProgress, [0, 1], ['-8%', '8%']);
  const mediaScale = useTransform(scrollYProgress, [0, 0.5, 1], [1.1, 1.03, 1.08]);
  const textY = useTransform(scrollYProgress, [0.1, 0.9], ['12%', '-10%']);

  return (
    <section
      ref={bandRef}
      aria-label="Production Philosophy"
      className="relative w-full min-h-[420px] md:min-h-[500px] overflow-hidden flex items-center justify-center bg-[#0b0b0d] border-y border-[#23232c]"
    >
      {/* Full-bleed edge-to-edge harbor photography with balanced exposure */}
      <motion.div
        aria-hidden="true"
        style={{ y: mediaY, scale: mediaScale }}
        className="absolute inset-0 will-change-transform"
      >
        {imgFailed ? (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#17171d] to-[#0b0b0d] text-[#8f8f9a]">
            <Film size={28} className="text-[#e8a33d]/60" />
          </div>
        ) : (
          <img
            src={image}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center opacity-80"
          />
        )}
        {/* Soft balanced scrim preserving full-width edge photography */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d]/85 via-[#0b0b0d]/42 to-[#0b0b0d]/80" />
      </motion.div>

      {/* Flanking animated optical SVG reticles eliminating empty side margins */}
      <div
        aria-hidden="true"
        className="hidden lg:flex pointer-events-none absolute inset-x-0 max-w-[1360px] mx-auto px-10 items-center justify-between text-[#f2f2f4]"
      >
        <ApertureReticleSvg size={200} className="opacity-55" />
        <ApertureReticleSvg size={200} className="opacity-55" />
      </div>

      {/* Subtle architectural viewfinder framing rules */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 md:inset-x-10 inset-y-6 border border-[#f5f5f7]/12 rounded-[2px]" />

      <motion.div
        style={{ y: textY }}
        className="relative z-10 max-w-[820px] mx-auto px-6 md:px-10 py-16 text-center space-y-5 will-change-transform"
      >
        <p className="text-[13px] font-medium text-[#e8a33d] tracking-[0.02em]">
          Single Source of Truth
        </p>
        <blockquote
          style={{ textWrap: 'balance' }}
          className="text-[clamp(1.75rem,3.4vw,2.9rem)] font-bold tracking-[-0.03em] leading-[1.12] text-[#f5f5f7]"
        >
          Change one lens on the Board and every shot list, PDF packet, animatic cut, and continuity report stays in lockstep.
        </blockquote>
        <p className="text-[14px] md:text-[15px] text-[#d2d2dc] max-w-[560px] mx-auto leading-relaxed">
          Built locally on IndexedDB with deterministic Zod schemas, immutable audit logs, and zero cloud round-trips.
        </p>
      </motion.div>
    </section>
  );
};
