import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ArrowUpRight, Film } from 'lucide-react';
import type { StudioStage } from '../../types/studio';
import { FilmSprocketRail } from './CinemaSvgs';

export interface ReelPlate {
  index: string;
  stage: StudioStage;
  title: string;
  sceneMeta: string;
  lensSpec: string;
  timecode: string;
  description: string;
  image: string;
  alt: string;
}

interface HorizontalFilmReelProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  plates: ReelPlate[];
  projectId: string;
  onOpenStage: (projectId: string, stage: StudioStage) => void;
}

const SafeReelImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#18181d] via-[#121216] to-[#0b0b0d] text-[#8f8f9a] ${className}`}
      >
        <Film size={24} className="text-[#e8a33d]/80" />
        <span className="text-[12px] px-4 text-center line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

interface ReelPlateCardProps {
  plate: ReelPlate;
  idx: number;
  total: number;
  progress: ReturnType<typeof useSpring>;
  onOpen: () => void;
}

const ReelPlateCard: React.FC<ReelPlateCardProps> = ({
  plate,
  idx,
  total,
  progress,
  onOpen,
}) => {
  const center = total > 1 ? idx / (total - 1) : 0;
  const imgX = useTransform(progress, [center - 0.45, center + 0.45], ['-5%', '5%']);

  return (
    <article className="group relative w-[min(66vw,780px)] shrink-0 flex flex-col">
      <div
        onClick={onOpen}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
        className="relative aspect-[16/9] max-h-[50vh] w-full rounded-[3px] overflow-hidden border border-[#2a2a34] group-hover:border-[#e8a33d]/85 bg-[#121216] transition-colors cursor-pointer"
      >
        <motion.div
          style={{ x: imgX }}
          className="w-[112%] -ml-[6%] h-full will-change-transform"
        >
          <SafeReelImage
            src={plate.image}
            alt={plate.alt}
            className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
        </motion.div>

        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d]/88 via-[#0b0b0d]/15 to-[#0b0b0d]/25 pointer-events-none" />

        {/* Ground-glass corner framing hairlines */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-3 w-[calc(100%-24px)] h-[calc(100%-24px)] opacity-50 group-hover:opacity-90 transition-opacity"
        >
          <path d="M0 10 V0 H10" stroke="#f5f5f7" strokeWidth="0.6" vectorEffect="non-scaling-stroke" fill="none" />
          <path d="M90 0 H100 V10" stroke="#f5f5f7" strokeWidth="0.6" vectorEffect="non-scaling-stroke" fill="none" />
          <path d="M0 90 V100 H10" stroke="#f5f5f7" strokeWidth="0.6" vectorEffect="non-scaling-stroke" fill="none" />
          <path d="M90 100 H100 V90" stroke="#f5f5f7" strokeWidth="0.6" vectorEffect="non-scaling-stroke" fill="none" />
        </svg>

        <div className="absolute inset-x-0 bottom-0 p-5 md:p-7 flex items-end justify-between gap-4">
          <div className="space-y-1 max-w-[500px] min-w-0">
            <div className="text-[11px] font-mono-tech tabular-nums text-[#e8a33d]">
              {`${plate.index} · ${plate.timecode} · ${plate.lensSpec}`}
            </div>
            <h3 className="text-[19px] md:text-[24px] font-semibold tracking-[-0.025em] leading-[1.15] text-[#f5f5f7] truncate">
              {plate.title}
            </h3>
            <p className="text-[13px] text-[#d4d4de] leading-snug line-clamp-2">
              {plate.description}
            </p>
          </div>

          <span className="h-[34px] px-3.5 rounded-[3px] border border-[#f5f5f7]/30 bg-[#0b0b0d]/75 group-hover:border-[#e8a33d] group-hover:bg-[#e8a33d] group-hover:text-[#0b0b0d] text-[#f5f5f7] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0">
            <span>Open Stage</span>
            <ArrowUpRight size={13} />
          </span>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-4 text-[11px] text-[#9a9aa6]">
        <span className="truncate">{plate.sceneMeta}</span>
        <span className="font-mono-tech tabular-nums shrink-0">{`Plate ${plate.index} / 0${total}`}</span>
      </div>
    </article>
  );
};

export const HorizontalFilmReel: React.FC<HorizontalFilmReelProps> = ({
  scrollContainerRef,
  plates,
  projectId,
  onOpenStage,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const trackViewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [maxTranslate, setMaxTranslate] = useState(0);
  const [activeIdx, setActiveIdx] = useState(0);

  const measure = useCallback(() => {
    const vp = trackViewportRef.current;
    const track = trackRef.current;
    if (!vp || !track) return;
    const delta = Math.max(0, track.scrollWidth - vp.clientWidth);
    setMaxTranslate(delta);
  }, []);

  useEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    if (trackViewportRef.current) ro.observe(trackViewportRef.current);
    if (trackRef.current) ro.observe(trackRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, plates.length]);

  const { scrollYProgress } = useScroll({
    container: scrollContainerRef,
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 170,
    damping: 30,
    restDelta: 0.0005,
  });

  // Exact pixel translation ensures Plate 05 lands cleanly inside the viewport on every screen size
  const railX = useTransform(smoothProgress, (latest) => -latest * maxTranslate);
  const progressScale = useTransform(smoothProgress, [0, 1], [0.05, 1]);

  useMotionValueEvent(smoothProgress, 'change', (latest) => {
    const nextIdx = Math.min(
      plates.length - 1,
      Math.max(0, Math.round(latest * (plates.length - 1))),
    );
    if (nextIdx !== activeIdx) {
      setActiveIdx(nextIdx);
    }
  });

  const jumpToPlate = (idx: number) => {
    const container = scrollContainerRef.current;
    const section = sectionRef.current;
    if (!container || !section) return;
    const scrollable = Math.max(1, section.offsetHeight - (container.clientHeight - 64));
    const ratio = plates.length > 1 ? idx / (plates.length - 1) : 0;
    container.scrollTo({
      top: section.offsetTop - 64 + scrollable * ratio,
      behavior: 'smooth',
    });
  };

  const activePlate = plates[activeIdx] ?? plates[0]!;

  return (
    <section
      id="showcase"
      ref={sectionRef}
      aria-label="Production Reel Showcase"
      className="relative w-full border-b border-[#1c1c22] bg-[#09090b]"
    >
      {/* Desktop sticky scroll-scrubbed horizontal cinema rail */}
      <div className="hidden md:block relative h-[340vh]">
        <div className="sticky top-[64px] h-[calc(100vh-64px)] flex flex-col justify-between overflow-x-clip py-6">
          {/* Top header row — always stays cleanly visible */}
          <div className="max-w-[1280px] w-full mx-auto px-6 md:px-10 flex items-end justify-between gap-6 shrink-0">
            <div className="space-y-1">
              <p className="text-[12px] font-medium text-[#e8a33d]">
                Production Reel
              </p>
              <h2
                style={{ textWrap: 'balance' }}
                className="text-[clamp(1.4rem,2.4vw,2rem)] font-bold tracking-[-0.03em] leading-[1.12] text-[#f5f5f7]"
              >
                Scroll the room from first draft to final packet.
              </h2>
            </div>

            <div className="text-right shrink-0 space-y-0.5">
              <div className="text-[16px] font-mono-tech tabular-nums font-semibold text-[#f5f5f7]">
                {activePlate.timecode}
              </div>
              <div className="text-[11px] text-[#8f8f9a] font-mono-tech tabular-nums">
                {`${activePlate.index} / 0${plates.length} · ${activePlate.lensSpec}`}
              </div>
            </div>
          </div>

          <div className="w-full space-y-3 my-auto">
            <FilmSprocketRail />

            {/* Measured viewport & pixel-translated track */}
            <div ref={trackViewportRef} className="w-full overflow-x-clip">
              <motion.div
                ref={trackRef}
                style={{ x: railX }}
                className="flex items-stretch gap-7 pl-6 md:pl-[max(2.5rem,calc((100vw-1280px)/2+2.5rem))] pr-6 md:pr-[max(2.5rem,calc((100vw-1280px)/2+2.5rem))] w-max will-change-transform"
              >
                {plates.map((plate, idx) => (
                  <ReelPlateCard
                    key={plate.index}
                    plate={plate}
                    idx={idx}
                    total={plates.length}
                    progress={smoothProgress}
                    onOpen={() => onOpenStage(projectId, plate.stage)}
                  />
                ))}
              </motion.div>
            </div>

            <FilmSprocketRail />
          </div>

          {/* Bottom interactive progress track */}
          <div className="max-w-[1280px] w-full mx-auto px-6 md:px-10 flex items-center gap-5 shrink-0">
            <div className="flex items-center gap-1.5 shrink-0" role="tablist" aria-label="Jump to reel plate">
              {plates.map((p, idx) => (
                <button
                  key={p.index}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeIdx}
                  onClick={() => jumpToPlate(idx)}
                  className={`h-[26px] px-2 rounded-[2px] font-mono-tech text-[11px] tabular-nums transition-colors cursor-pointer ${
                    idx === activeIdx
                      ? 'bg-[#e8a33d] text-[#0b0b0d] font-semibold'
                      : 'text-[#8f8f9a] hover:text-[#f5f5f7] hover:bg-[#1a1a21]'
                  }`}
                >
                  {p.index}
                </button>
              ))}
            </div>

            <div className="relative flex-1 h-[2px] bg-[#22222a] overflow-hidden">
              <motion.div
                style={{ scaleX: progressScale, transformOrigin: '0% 50%' }}
                className="h-full w-full bg-[#e8a33d]"
              />
            </div>

            <span className="text-[11px] text-[#9a9aa6] whitespace-nowrap shrink-0 hidden lg:inline">
              {activePlate.title}
            </span>
          </div>
        </div>
      </div>

      {/* Mobile responsive snap carousel */}
      <div className="md:hidden px-6 py-16 space-y-6">
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-[#e8a33d]">Production Reel</p>
          <h2 className="text-[26px] font-bold tracking-[-0.03em] leading-[1.15] text-[#f5f5f7]">
            Swipe the room from first draft to final packet.
          </h2>
        </div>

        <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-3 -mx-6 px-6">
          {plates.map((plate) => (
            <button
              key={plate.index}
              type="button"
              onClick={() => onOpenStage(projectId, plate.stage)}
              className="snap-start shrink-0 w-[86vw] text-left rounded-[3px] border border-[#24242b] bg-[#121216] overflow-hidden cursor-pointer"
            >
              <div className="relative aspect-video w-full overflow-hidden">
                <SafeReelImage
                  src={plate.image}
                  alt={plate.alt}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d]/85 via-transparent to-transparent" />
                <span className="absolute bottom-3 left-3 text-[11px] font-mono-tech text-[#e8a33d]">
                  {`${plate.index} · ${plate.lensSpec}`}
                </span>
              </div>
              <div className="p-4 space-y-1">
                <h3 className="text-[17px] font-semibold text-[#f5f5f7]">
                  {plate.title}
                </h3>
                <p className="text-[13px] text-[#a1a1aa] leading-snug">
                  {plate.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
