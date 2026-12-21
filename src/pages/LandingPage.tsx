import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ArrowRight, ArrowUpRight, Film, FolderOpen } from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { computeProjectMetrics } from '../lib/projectMetrics';
import type { StudioStage } from '../types/studio';
import type { AppRoute } from '../router/hashRouter';
import { AnimaticGraphic } from '../components/landing/AnimaticGraphic';
import {
  HorizontalFilmReel,
  type ReelPlate,
} from '../components/landing/HorizontalFilmReel';
import { ParallaxQuoteBand } from '../components/landing/ParallaxQuoteBand';
import {
  ApertureMarkSvg,
  ApertureReticleSvg,
  CameraFrustumSvg,
  PipelineFlowSvg,
} from '../components/landing/CinemaSvgs';

import heroLighthouseImg from '../assets/images/hero_lighthouse_dusk_1797858881936.jpg';
import stageInteriorImg from '../assets/images/stage_lighthouse_interior_1797858883722.jpg';
import stageStudioDeskImg from '../assets/images/stage_studio_desk_1797858884501.jpg';
import prodHarborFogImg from '../assets/images/prod_harbor_fog_1797858883682.jpg';
import prodNightDispatchImg from '../assets/images/prod_night_dispatch_1797858884967.jpg';

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

// Pure inline SVG noise data URI for subtle 35mm film grain (zero network calls)
const FILM_GRAIN_BG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")";

interface WorkflowStage {
  num: string;
  stage: StudioStage;
  title: string;
  summary: string;
  detail: string;
  image: string;
  imageAlt: string;
  caption: string;
}

const REEL_PLATES: ReelPlate[] = [
  {
    index: '01',
    stage: 'script',
    title: 'Script Room & Deterministic Parsing',
    sceneMeta: 'INT. PRE-PRODUCTION DESK · Fountain, FDX, TXT, PDF, DOCX',
    lensSpec: '35mm Anamorphic',
    timecode: '00:00:01:00',
    description: 'Import scripts offline and map scene headings, dialogue, and cast straight into tracked breakdowns.',
    image: stageStudioDeskImg,
    alt: 'Director pre-production desk with printed screenplay pages, cinema lens, and brass lamp',
  },
  {
    index: '02',
    stage: 'desk',
    title: "Director's Desk & Continuity Brain",
    sceneMeta: 'INT. ABANDONED LIGHTHOUSE · Beats, Objectives, Coverage Plans',
    lensSpec: '50mm Prime',
    timecode: '00:00:24:08',
    description: 'Separate locked script facts from coverage proposals and flag wardrobe, prop, and location drift.',
    image: stageInteriorImg,
    alt: 'Abandoned stone lighthouse interior doorway backlit by warm amber dusk light',
  },
  {
    index: '03',
    stage: 'develop',
    title: 'Visual Bibles & IndexedDB Reference Blobs',
    sceneMeta: 'EXT. HARBOR APRON · Characters, Locations, Props, LUT Palettes',
    lensSpec: '40mm Master',
    timecode: '00:00:52:16',
    description: 'Store turnaround sheets locally with approved-reference protection and client-side color extraction.',
    image: prodHarborFogImg,
    alt: 'Foggy northern industrial harbor at dawn with sodium amber dock lamps and moored trawler',
  },
  {
    index: '04',
    stage: 'board',
    title: 'Multi-View Storyboard & 3D Pre-Viz Stage',
    sceneMeta: 'EXT. BASALT CLIFFSIDE · Grid, Viewer, Compare, Three.js Camera',
    lensSpec: '28mm Wide',
    timecode: '00:01:18:04',
    description: 'Drag shots across scenes, compare frame versions A/B, lock approvals, and block cameras in 3D.',
    image: heroLighthouseImg,
    alt: 'Weathered coastal stone lighthouse on a dark basalt cliffside under amber dusk clouds',
  },
  {
    index: '05',
    stage: 'handoff',
    title: 'Animatic Cuts, Review & Production Packets',
    sceneMeta: 'EXT. NIGHT DISPATCH · PDF, XLSX, CSV, One-Sheet, Audit Log',
    lensSpec: '65mm Tele',
    timecode: '00:01:48:12',
    description: 'Time alternate cuts with Web Audio stems, collect pinned annotations, and export print-ready packets.',
    image: prodNightDispatchImg,
    alt: 'Rain-slicked urban street corner at night reflecting a glowing amber dispatch office window',
  },
];

const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    num: '01',
    stage: 'script',
    title: 'Script Room & Parsing',
    summary: 'Import Fountain, FDX, TXT, PDF, or DOCX files offline with deterministic element detection.',
    detail: 'Scene headings, dialogue, parentheticals, and cast links map straight to shot breakdowns.',
    image: stageStudioDeskImg,
    imageAlt: 'Director pre-production desk with printed screenplay pages, cinema lens, and brass lamp',
    caption: 'Fountain · FDX · TXT · PDF · DOCX',
  },
  {
    num: '02',
    stage: 'desk',
    title: "Director's Desk Analysis",
    summary: 'Separate script facts from generated coverage proposals before committing to frames.',
    detail: 'Inspect dramatic beats, scene objectives, lens progression, and continuity flags in one pane.',
    image: stageInteriorImg,
    imageAlt: 'Abandoned stone lighthouse interior doorway backlit by warm amber dusk light',
    caption: 'Beats · Objectives · Coverage plans',
  },
  {
    num: '03',
    stage: 'develop',
    title: 'Continuity & Visual Bibles',
    summary: 'Lock character turnarounds, locations, props, and color palettes across every scene.',
    detail: 'Upload local references into IndexedDB blobs with approved-reference protection and color extraction.',
    image: prodHarborFogImg,
    imageAlt: 'Foggy northern industrial harbor at dawn with sodium amber dock lamps and moored trawler',
    caption: 'Characters · Locations · Props · LUTs',
  },
  {
    num: '04',
    stage: 'board',
    title: 'Storyboard & 3D Pre-Viz',
    summary: 'Direct shot lists in Grid, Large Viewer, Compare Versions, or the Three.js Pre-Viz camera stage.',
    detail: 'Drag to reorder shots, run bulk updates, and scrub a proportional timeline with live pacing curves.',
    image: heroLighthouseImg,
    imageAlt: 'Weathered coastal stone lighthouse on a dark basalt cliffside under amber dusk clouds',
    caption: 'Grid · Viewer · Compare · 3D Pre-Viz',
  },
  {
    num: '05',
    stage: 'handoff',
    title: 'Animatic, Review & Handoff',
    summary: 'Cut timed animatics, collect annotated notes, enforce RBAC approvals, and export print packets.',
    detail: 'Generate Storyboard PDFs, Shot List PDFs, UTF-8 CSV, multi-sheet XLSX, and Crew One-Sheets locally.',
    image: prodNightDispatchImg,
    imageAlt: 'Rain-slicked urban street corner at night reflecting a glowing amber dispatch office window',
    caption: 'PDF · CSV · XLSX · One-Sheet · Audit',
  },
];

const PROJECT_STILLS: Record<string, { src: string; alt: string }> = {
  'proj-the-lighthouse': {
    src: heroLighthouseImg,
    alt: 'The Lighthouse — weathered stone lighthouse overlooking crashing Atlantic surf at dusk',
  },
  'proj-harbor-fog': {
    src: prodHarborFogImg,
    alt: 'Harbor Fog — northern steel trawler and pier shrouded in pre-dawn coastal mist',
  },
  'proj-night-dispatch': {
    src: prodNightDispatchImg,
    alt: 'Night Dispatch — wet city street and parked sedan outside an amber-lit dispatch window',
  },
};

const RBAC_PREVIEW = [
  { role: 'Owner', script: 'Full', board: 'Lock', approve: 'Yes', audit: 'Export' },
  { role: 'Director', script: 'Full', board: 'Lock', approve: 'Yes', audit: 'Export' },
  { role: 'Cinematographer', script: 'Read', board: 'Edit', approve: 'No', audit: 'Read' },
  { role: 'Producer', script: 'Full', board: 'Lock', approve: 'Yes', audit: 'Export' },
  { role: 'Reviewer', script: 'Read', board: 'Read', approve: 'Yes', audit: 'Read' },
  { role: 'Viewer', script: 'Read', board: 'Read', approve: 'No', audit: 'Read' },
];

const EXPORT_FORMATS = [
  {
    format: 'Storyboard PDF',
    details: '2, 4, or 6 frames per page · A4 / Letter · cover page · optional watermark',
    scope: 'Client-side jsPDF',
  },
  {
    format: 'Shot List PDF',
    details: 'Tabular production breakdown with lenses, movements, durations, and statuses',
    scope: 'Client-side jsPDF',
  },
  {
    format: 'Shot List Workbook (XLSX)',
    details: 'Multi-sheet OOXML package with frozen headers, column widths, and typed styles',
    scope: 'Writer-only fflate',
  },
  {
    format: 'Shot List CSV & Crew One-Sheet',
    details: 'UTF-8 BOM spreadsheets plus print-formatted call and continuity summary sheets',
    scope: 'Zero external calls',
  },
];

const SafeCinemaImage: React.FC<{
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
        <Film size={20} className="text-[#e8a33d]/80" />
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

export const LandingPage: React.FC = () => {
  const {
    db,
    currentUser,
    isAuthenticated,
    setAuthDialogOpen,
    signIn,
    signOut,
    setProjectManagerOpen,
    navigate,
  } = useStudio();
  const projects = db?.projects ?? [];

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const bentoRef = useRef<HTMLElement | null>(null);
  const workflowStepRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);

  // Global reading progress rail in header
  const { scrollYProgress } = useScroll({ container: scrollRef });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 210,
    damping: 32,
    restDelta: 0.001,
  });

  // Hero multi-plane parallax & subtle anamorphic veil
  const { scrollYProgress: heroScroll } = useScroll({
    container: scrollRef,
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroImageY = useTransform(heroScroll, [0, 1], ['0%', '22%']);
  const heroImageScale = useTransform(heroScroll, [0, 1], [1.03, 1.14]);
  const heroCopyY = useTransform(heroScroll, [0, 1], ['0%', '16%']);
  const heroCopyOpacity = useTransform(heroScroll, [0, 0.85], [1, 0.2]);
  const heroTopLetterboxY = useTransform(heroScroll, [0, 0.6], ['0%', '-100%']);
  const heroBottomLetterboxY = useTransform(heroScroll, [0, 0.6], ['0%', '100%']);

  // Differential vertical parallax inside the asymmetric Bento Architecture grid
  const { scrollYProgress: bentoScroll } = useScroll({
    container: scrollRef,
    target: bentoRef,
    offset: ['start end', 'end start'],
  });
  const bentoWideY = useTransform(bentoScroll, [0, 1], [24, -20]);
  const bentoNarrowY = useTransform(bentoScroll, [0, 1], [-12, 22]);

  // Auto-sync active workflow chapter as the user scrolls through the pipeline
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idxAttr = entry.target.getAttribute('data-stage-index');
            const parsed = idxAttr ? Number.parseInt(idxAttr, 10) : NaN;
            if (!Number.isNaN(parsed)) {
              setActiveWorkflowIdx(parsed);
            }
          }
        }
      },
      {
        root,
        rootMargin: '-34% 0px -46% 0px',
        threshold: 0.1,
      },
    );

    for (const el of workflowStepRefs.current) {
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, []);

  const activeStage = WORKFLOW_STAGES[activeWorkflowIdx] ?? WORKFLOW_STAGES[0]!;
  const flagshipProjectId = projects[0]?.id ?? 'proj-the-lighthouse';

  const scrollToSection = (id: string) => {
    const container = scrollRef.current;
    const target = container?.querySelector(`#${id}`);
    if (container && target instanceof HTMLElement) {
      container.scrollTo({
        top: Math.max(0, target.offsetTop - 64),
        behavior: 'smooth',
      });
    }
  };

  const enterStudio = (nextRoute: AppRoute) => {
    if (!isAuthenticated) {
      signIn({ role: currentUser.role }, nextRoute);
      return;
    }
    navigate(nextRoute);
  };

  const openStage = (projectId: string, stage: StudioStage) => {
    enterStudio({
      name: 'project',
      projectId,
      stage,
    });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={scrollRef}
        className="w-full h-screen overflow-y-auto overflow-x-clip bg-[#0b0b0d] text-[#f2f2f4] scroll-smooth selection:bg-[#e8a33d]/25 selection:text-[#f2b454]"
      >
        {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
        <header className="sticky top-0 z-40 w-full bg-[#0b0b0d]/85 backdrop-blur-md border-b border-[#1f1f25]">
          <div className="max-w-[1280px] mx-auto h-[64px] px-6 md:px-10 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
              className="text-[16px] font-semibold tracking-[-0.02em] text-[#f2f2f4] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Director&apos;s Ghost
            </button>

            <nav aria-label="Landing Navigation" className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#a1a1aa]">
              <button
                type="button"
                onClick={() => scrollToSection('showcase')}
                className="hover:text-[#f2f2f4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Showcase
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('workflow')}
                className="hover:text-[#f2f2f4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Workflow
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('capabilities')}
                className="hover:text-[#f2f2f4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Architecture
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('productions')}
                className="hover:text-[#f2f2f4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Productions
              </button>
            </nav>

            <button
              type="button"
              onClick={() => (isAuthenticated ? navigate({ name: 'workspace' }) : setAuthDialogOpen(true))}
              className="h-[36px] px-4 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Enter Studio' : 'Sign In'}
            </button>
          </div>

          {/* Scroll-linked amber progress hairline */}
          <motion.div
            aria-hidden="true"
            style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
            className="h-[2px] w-full bg-[#e8a33d]"
          />
        </header>

        {/* Hero Section: Multi-plane Anamorphic Parallax */}
        <section
          ref={heroRef}
          className="relative w-full min-h-[calc(100vh-64px)] max-h-[960px] flex flex-col justify-end overflow-hidden border-b border-[#1c1c22]"
        >
          <motion.div
            aria-hidden="true"
            style={{ y: heroImageY, scale: heroImageScale }}
            className="absolute inset-0 will-change-transform"
          >
            <SafeCinemaImage
              src={heroLighthouseImg}
              alt="Weathered stone lighthouse perched on a dark basalt cliffside under amber dusk storm clouds"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d] via-[#0b0b0d]/50 to-[#0b0b0d]/35" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0b0b0d]/85 via-[#0b0b0d]/30 to-transparent" />
            {/* Subtle inline 35mm grain overlay */}
            <div
              style={{ backgroundImage: FILM_GRAIN_BG }}
              className="absolute inset-0 opacity-[0.06] mix-blend-overlay pointer-events-none"
            />
          </motion.div>

          {/* Subtle scroll-receding cinema letterbox edges */}
          <motion.div
            aria-hidden="true"
            style={{ y: heroTopLetterboxY }}
            className="hidden md:block absolute top-0 inset-x-0 h-[28px] bg-[#0b0b0d]/70 border-b border-[#22222a]/50 pointer-events-none z-10 will-change-transform"
          />
          <motion.div
            aria-hidden="true"
            style={{ y: heroBottomLetterboxY }}
            className="hidden md:block absolute bottom-[84px] inset-x-0 h-px bg-[#f5f5f7]/10 pointer-events-none z-10 will-change-transform"
          />

          <motion.div
            style={{ y: heroCopyY, opacity: heroCopyOpacity }}
            className="relative z-10 max-w-[1280px] w-full mx-auto px-6 md:px-10 pt-24 pb-12 md:pb-16 flex flex-col lg:flex-row lg:items-end justify-between gap-10 will-change-transform"
          >
            <div className="max-w-[760px] space-y-6">
              <p className="text-[13px] text-[#d4d4dc] tracking-[0.015em]">
                Local-first film pre-production workspace · Offline IndexedDB storage · Zero external keys
              </p>

              <h1
                style={{ textWrap: 'balance' }}
                className="text-[clamp(2.5rem,5.4vw,4.5rem)] font-bold leading-[1.04] tracking-[-0.038em] text-[#f5f5f7]"
              >
                Every shot planned before the camera rolls.
              </h1>

              <p className="text-[16px] md:text-[18px] leading-[1.6] text-[#c4c4ce] max-w-[580px]">
                Move from screenplay import to visual bibles, storyboard boards, timed animatics, annotated approvals, and production packets in a single desktop-grade studio.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      signIn({ role: currentUser.role });
                    }
                    setProjectManagerOpen(true);
                  }}
                  className="h-[46px] px-6 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[14px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FolderOpen size={16} />
                  <span>Open Project Manager</span>
                </button>

                <button
                  type="button"
                  onClick={() => enterStudio({ name: 'workspace' })}
                  className="h-[46px] px-5 rounded-[3px] border border-[#3a3a44] bg-[#121216]/75 hover:border-[#e8a33d] text-[#f2f2f4] text-[14px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Workspace Dashboard</span>
                  <ArrowRight size={15} />
                </button>
              </div>

              <div className="text-[12px] text-[#a1a1aa] flex flex-wrap items-center gap-2">
                {isAuthenticated ? (
                  <>
                    <span>
                      Signed in as {currentUser.name} ({currentUser.role})
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={signOut}
                      className="text-[#e8a33d] hover:text-[#f2b454] underline underline-offset-4 cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <>
                    <span>Demo mode active — no real account required</span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setAuthDialogOpen(true)}
                      className="text-[#e8a33d] hover:text-[#f2b454] underline underline-offset-4 cursor-pointer"
                    >
                      Pick demo account
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Quiet scroll indicator on desktop */}
            <button
              type="button"
              onClick={() => scrollToSection('showcase')}
              className="hidden lg:flex flex-col items-end gap-3 text-[12px] font-mono-tech text-[#a1a1aa] hover:text-[#f5f5f7] transition-colors shrink-0 cursor-pointer"
            >
              <span>Scroll to explore</span>
              <span className="relative block w-px h-14 bg-[#2d2d36] overflow-hidden">
                <motion.span
                  aria-hidden="true"
                  className="block w-full h-1/2 bg-[#e8a33d]"
                  initial={{ y: '-100%' }}
                  animate={{ y: '200%' }}
                  transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
                />
              </span>
            </button>
          </motion.div>

          {/* Full-width Studio Spec Strip */}
          <div className="relative z-10 w-full bg-[#0b0b0d]/92 border-t border-[#1f1f26]">
            <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-5 grid grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { value: '5 Formats', label: 'Fountain, FDX, TXT, PDF, and DOCX parsers' },
                { value: '9 Studio Stages', label: 'Script through Review, Handoff, and Settings' },
                { value: '4 Export Engines', label: 'Storyboard PDF, Shot List PDF, XLSX, CSV' },
                { value: '6 RBAC Roles', label: 'Append-only audit log and approval guards' },
              ].map((item) => (
                <div key={item.value} className="space-y-1">
                  <div className="text-[18px] font-semibold tracking-[-0.02em] text-[#f2f2f4] tabular-nums">
                    {item.value}
                  </div>
                  <div className="text-[12px] text-[#9a9aa6] leading-snug">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Animated Vector Dataflow Strip */}
        <section
          aria-label="Pre-Production Signal Flow"
          className="w-full bg-[#0a0a0d] border-b border-[#1c1c22]"
        >
          <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-[12px] font-medium text-[#c4c4ce]">
                <ApertureMarkSvg size={16} />
                <span>End-to-end synchronized dataflow across every studio tab</span>
              </div>
              <span className="text-[11px] font-mono-tech text-[#8f8f9a]">
                IndexedDB local state · Zod schema validation
              </span>
            </div>
            <PipelineFlowSvg />
          </div>
        </section>

        {/* Section 2: Signature Sticky Horizontal Scroll-Scrubbed Film Reel */}
        <HorizontalFilmReel
          scrollContainerRef={scrollRef}
          plates={REEL_PLATES}
          projectId={flagshipProjectId}
          onOpenStage={openStage}
        />

        {/* Section 3: Scroll-Synced 5-Stage Pipeline */}
        <section
          id="workflow"
          className="max-w-[1280px] mx-auto px-6 md:px-10 py-24 md:py-32 border-b border-[#1c1c22]"
        >
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
            className="max-w-[680px] space-y-3 mb-14"
          >
            <p className="text-[13px] font-medium text-[#e8a33d]">Pre-Production Pipeline</p>
            <h2
              style={{ textWrap: 'balance' }}
              className="text-[clamp(1.75rem,3.2vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.03em] text-[#f2f2f4]"
            >
              One connected workspace from raw draft to locked shoot packet.
            </h2>
            <p className="text-[15px] text-[#a1a1aa] leading-[1.6]">
              Scroll through each chapter or select a stage to preview its desk and jump straight into The Lighthouse.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Editorial numbered stage list — auto-activates on scroll */}
            <div className="lg:col-span-5 divide-y divide-[#1f1f26] border-y border-[#1f1f26]">
              {WORKFLOW_STAGES.map((item, idx) => {
                const isActive = idx === activeWorkflowIdx;
                return (
                  <div
                    key={item.num}
                    ref={(el) => {
                      workflowStepRefs.current[idx] = el;
                    }}
                    data-stage-index={idx}
                    onMouseEnter={() => setActiveWorkflowIdx(idx)}
                    onClick={() => setActiveWorkflowIdx(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveWorkflowIdx(idx);
                      }
                    }}
                    className={`py-8 md:py-10 px-4 -mx-4 rounded-[3px] transition-colors cursor-pointer ${
                      isActive ? 'bg-[#141418]' : 'hover:bg-[#101014]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-4">
                      <h3
                        className={`text-[18px] font-semibold tracking-[-0.015em] transition-colors ${
                          isActive ? 'text-[#f5f5f7]' : 'text-[#9e9eaa]'
                        }`}
                      >
                        {`${item.num}. ${item.title}`}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openStage(flagshipProjectId, item.stage);
                        }}
                        className="text-[12px] font-medium text-[#e8a33d] hover:text-[#f2b454] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Open</span>
                        <ArrowUpRight size={13} />
                      </button>
                    </div>
                    <p className={`text-[14px] leading-[1.6] mt-2.5 transition-colors ${isActive ? 'text-[#c4c4ce]' : 'text-[#8f8f9a]'}`}>
                      {item.summary}
                    </p>
                    <p className="text-[12px] text-[#7c7c88] mt-2">
                      {item.caption}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Sticky Cinema Frame Showcase with optical cross-fade */}
            <div className="lg:col-span-7 lg:sticky lg:top-[104px] space-y-4">
              <div className="relative aspect-video w-full rounded-[3px] overflow-hidden border border-[#26262e] bg-[#121216]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStage.stage}
                    initial={{ opacity: 0.15, scale: 1.045 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0.15, scale: 0.985 }}
                    transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
                    className="w-full h-full will-change-transform"
                  >
                    <SafeCinemaImage
                      src={activeStage.image}
                      alt={activeStage.imageAlt}
                      className="w-full h-full object-cover"
                    />
                  </motion.div>
                </AnimatePresence>
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d]/92 via-[#0b0b0d]/15 to-transparent pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 p-6 flex flex-wrap items-end justify-between gap-4">
                  <div className="max-w-[500px] space-y-1">
                    <div className="text-[12px] text-[#e8a33d] font-medium">
                      {`${activeStage.num}. ${activeStage.title}`}
                    </div>
                    <p className="text-[14px] text-[#e8e8ee] leading-snug">
                      {activeStage.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openStage(flagshipProjectId, activeStage.stage)}
                    className="h-[34px] px-4 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Open Stage</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              {/* Chapter progress rail */}
              <div className="flex items-center gap-4 text-[12px] text-[#8f8f9a]">
                <span className="shrink-0">Sample: The Lighthouse (2.39:1 Scope · 24 fps)</span>
                <div className="flex-1 grid grid-cols-5 gap-1.5" aria-hidden="true">
                  {WORKFLOW_STAGES.map((s, i) => (
                    <span
                      key={s.num}
                      className={`h-[2px] transition-colors duration-300 ${
                        i <= activeWorkflowIdx ? 'bg-[#e8a33d]' : 'bg-[#25252e]'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono-tech tabular-nums shrink-0">
                  Stage {activeWorkflowIdx + 1} / {WORKFLOW_STAGES.length}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Asymmetric Enterprise Bento Grid with differential scroll parallax */}
        <section
          id="capabilities"
          ref={bentoRef}
          className="max-w-[1280px] mx-auto px-6 md:px-10 py-24 md:py-32"
        >
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
            className="max-w-[680px] space-y-3 mb-14"
          >
            <p className="text-[13px] font-medium text-[#e8a33d]">Platform Architecture</p>
            <h2
              style={{ textWrap: 'balance' }}
              className="text-[clamp(1.75rem,3.2vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.03em] text-[#f2f2f4]"
            >
              Built like production post software, ready in the browser.
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Wide Marquee 1: Storyboard + Pre-Viz */}
            <motion.div style={{ y: bentoWideY }} className="lg:col-span-2 will-change-transform">
              <motion.article
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                className="h-full rounded-[3px] border border-[#24242b] bg-[#121216] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/8.5] w-full overflow-hidden">
                  <SafeCinemaImage
                    src={stageInteriorImg}
                    alt="Lighthouse interior doorway framing study for storyboard lighting continuity"
                    className="w-full h-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#121216] via-transparent to-transparent" />
                </div>
                <div className="p-6 md:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-6 mt-auto">
                  <div className="space-y-2 max-w-[490px]">
                    <div className="text-[12px] text-[#9a9aa6]">
                      Board · Compare · Pre-Viz 3D
                    </div>
                    <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#f2f2f4]">
                      Multi-view Storyboard Canvas &amp; Three.js Camera Stage
                    </h3>
                    <p className="text-[14px] text-[#a1a1aa] leading-[1.6]">
                      Review every sequence across Grid, Large Viewer, Version Compare, and an interactive 3D Pre-Viz room. Drag shots between scenes, edit camera metadata inline, and inspect automated continuity warnings.
                    </p>
                  </div>
                  <div className="shrink-0 rounded-[3px] border border-[#24242d] bg-[#0c0c10] p-2.5 hidden sm:block">
                    <CameraFrustumSvg className="w-[176px] h-[78px]" />
                  </div>
                </div>
              </motion.article>
            </motion.div>

            {/* Narrow 1: Deterministic Screenplay Sample */}
            <motion.div style={{ y: bentoNarrowY }} className="will-change-transform">
              <motion.article
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, delay: 0.06, ease: EASE_OUT_EXPO }}
                className="h-full rounded-[3px] border border-[#24242b] bg-[#121216] p-6 md:p-7 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="text-[12px] text-[#9a9aa6]">
                    Script Room · Offline Parser
                  </div>
                  <div className="rounded-[3px] bg-[#0b0b0e] border border-[#22222a] p-4 font-mono-tech text-[11px] leading-[1.65] text-[#c4c4ce] space-y-2.5">
                    <div className="text-[#e8a33d] font-semibold">INT. ABANDONED LIGHTHOUSE - DUSK</div>
                    <div>VERA (40s) stands in the doorway, backlit by dying amber light.</div>
                    <div className="pl-6">
                      <div className="text-[#f2f2f4]">VERA</div>
                      <div className="text-[#9a9aa6]">(quiet)</div>
                      <div>How?</div>
                    </div>
                    <div className="pl-6">
                      <div className="text-[#f2f2f4]">MARCUS</div>
                      <div>You got my message.</div>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#f2f2f4]">
                    Deterministic Script Parsing
                  </h3>
                  <p className="text-[14px] text-[#a1a1aa] leading-[1.55]">
                    Fountain, FDX, TXT, PDF, and DOCX files parse locally with passage-to-shot links and Zod validation.
                  </p>
                </div>
              </motion.article>
            </motion.div>

            {/* Narrow 2: Immutable RBAC & Audit */}
            <motion.div style={{ y: bentoNarrowY }} className="will-change-transform">
              <motion.article
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                className="h-full rounded-[3px] border border-[#24242b] bg-[#121216] p-6 md:p-7 flex flex-col justify-between gap-6"
              >
                <div className="space-y-3">
                  <div className="text-[12px] text-[#9a9aa6]">
                    Governance · Audit Log
                  </div>
                  <table className="w-full text-left text-[11px] font-mono-tech tabular-nums border-collapse">
                    <thead>
                      <tr className="border-b border-[#26262e] text-[#8f8f9a]">
                        <th className="py-1.5 font-medium">Role</th>
                        <th className="py-1.5 font-medium">Script</th>
                        <th className="py-1.5 font-medium">Board</th>
                        <th className="py-1.5 font-medium">Approve</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1d1d24] text-[#d4d4dc]">
                      {RBAC_PREVIEW.map((row) => (
                        <tr key={row.role}>
                          <td className="py-1.5 text-[#f2f2f4]">{row.role}</td>
                          <td className="py-1.5">{row.script}</td>
                          <td className="py-1.5">{row.board}</td>
                          <td className={`py-1.5 ${row.approve === 'Yes' ? 'text-[#59b36e]' : 'text-[#7b7b86]'}`}>
                            {row.approve}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-2">
                  <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#f2f2f4]">
                    Approval Guards &amp; Audit Trail
                  </h3>
                  <p className="text-[14px] text-[#a1a1aa] leading-[1.55]">
                    Approved shots auto-invalidate when key specs change, and every workspace event appends to an immutable log exportable to CSV.
                  </p>
                </div>
              </motion.article>
            </motion.div>

            {/* Wide Marquee 2: Animatic & Pacing Graphic */}
            <motion.div style={{ y: bentoWideY }} className="lg:col-span-2 will-change-transform">
              <motion.article
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, delay: 0.06, ease: EASE_OUT_EXPO }}
                className="h-full rounded-[3px] border border-[#24242b] bg-[#121216] p-6 md:p-7 flex flex-col justify-between gap-6"
              >
                <AnimaticGraphic />
                <div className="space-y-2">
                  <div className="text-[12px] text-[#9a9aa6]">
                    Animatic · 24 fps · Web Audio
                  </div>
                  <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#f2f2f4]">
                    Multi-Cut Timeline with Pacing Curve &amp; Mixer
                  </h3>
                  <p className="text-[14px] text-[#a1a1aa] leading-[1.6] max-w-[600px]">
                    Assemble alternate cuts across V1 picture and A1–A4 dialogue, score, and atmosphere tracks. Scrub with frame-accurate timecode, drop review markers, and preview pacing intensity before stepping onto stage.
                  </p>
                </div>
              </motion.article>
            </motion.div>
          </div>
        </section>

        {/* Section 5: Scroll-linked Aperture Manifesto Interlude */}
        <ParallaxQuoteBand
          scrollContainerRef={scrollRef}
          image={prodHarborFogImg}
          alt="Foggy northern harbor pier lit by amber dock lights at dawn"
        />

        {/* Section 6: Live Sample Productions */}
        <section
          id="productions"
          className="max-w-[1280px] mx-auto px-6 md:px-10 py-24 md:py-32 border-b border-[#1c1c22]"
        >
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
            className="flex flex-wrap items-end justify-between gap-6 mb-12"
          >
            <div className="max-w-[620px] space-y-3">
              <p className="text-[13px] font-medium text-[#e8a33d]">Pre-Loaded Sample Productions</p>
              <h2
                style={{ textWrap: 'balance' }}
                className="text-[clamp(1.75rem,3.2vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.03em] text-[#f2f2f4]"
              >
                Open a live production immediately.
              </h2>
              <p className="text-[15px] text-[#a1a1aa] leading-[1.6]">
                Three complete demo workspaces are seeded locally in IndexedDB—from a flagship multi-scene thriller to a fresh script import ready for breakdown.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProjectManagerOpen(true)}
              className="h-[38px] px-4 rounded-[3px] border border-[#34343e] hover:border-[#e8a33d] text-[13px] font-medium text-[#f2f2f4] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen size={14} />
              <span>Browse All Projects</span>
            </button>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {projects.map((p, idx) => {
              const metrics = computeProjectMetrics(p);
              const still = PROJECT_STILLS[p.id] ?? {
                src: stageStudioDeskImg,
                alt: `${p.title} pre-production preview`,
              };
              const targetStage: StudioStage = p.shots.length > 0 ? 'board' : 'script';
              return (
                <motion.button
                  key={p.id}
                  type="button"
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.55, delay: idx * 0.08, ease: EASE_OUT_EXPO }}
                  whileHover={{ y: -4 }}
                  onClick={() => openStage(p.id, targetStage)}
                  className="group text-left rounded-[3px] border border-[#24242b] hover:border-[#e8a33d] bg-[#121216] overflow-hidden flex flex-col transition-colors cursor-pointer will-change-transform"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-[#0b0b0d]">
                    <SafeCinemaImage
                      src={still.src}
                      alt={still.alt}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#121216] via-transparent to-transparent" />
                  </div>

                  <div className="p-5 flex-1 flex flex-col gap-3">
                    <div className="text-[12px] text-[#9a9aa6] font-mono-tech tabular-nums">
                      {`${p.aspectRatio} · ${p.scenes.length} SC · ${p.shots.length} SHOTS`}
                    </div>
                    <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-[#f2f2f4] group-hover:text-[#f2b454] transition-colors">
                      {p.title}
                    </h3>
                    <p className="text-[13px] text-[#a1a1aa] leading-[1.55] line-clamp-2">
                      {p.logline}
                    </p>
                    <div className="mt-auto pt-3 border-t border-[#1f1f26] flex items-center justify-between text-[12px]">
                      <span className="text-[#8f8f9a] font-mono-tech tabular-nums">
                        {`${metrics.completionPercent}% complete`}
                      </span>
                      <span className="text-[#e8a33d] font-medium inline-flex items-center gap-1">
                        <span>{p.shots.length > 0 ? 'Open Board' : 'Open Script'}</span>
                        <ArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Section 7: Exports & Local-First Spec + Final CTA */}
        <section
          id="exports"
          className="max-w-[1280px] mx-auto px-6 md:px-10 py-24 md:py-32"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
              className="lg:col-span-5 space-y-4"
            >
              <p className="text-[13px] font-medium text-[#e8a33d]">Handoff &amp; Data Sovereignty</p>
              <h2
                style={{ textWrap: 'balance' }}
                className="text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.14] tracking-[-0.03em] text-[#f2f2f4]"
              >
                Export production packets directly from the browser.
              </h2>
              <p className="text-[15px] text-[#a1a1aa] leading-[1.6]">
                Every PDF, spreadsheet, and JSON workspace backup generates client-side with zero external API calls, cloud uploads, or third-party trackers. Share review links run locally with SHA-256 hashed passcodes.
              </p>
            </motion.div>

            <div className="lg:col-span-7 divide-y divide-[#1f1f26] border-y border-[#1f1f26]">
              {EXPORT_FORMATS.map((row, idx) => (
                <motion.div
                  key={row.format}
                  initial={{ opacity: 0, x: 14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.5, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                  className="py-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
                >
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-semibold text-[#f2f2f4]">
                      {row.format}
                    </h3>
                    <p className="text-[13px] text-[#a1a1aa]">
                      {row.details}
                    </p>
                  </div>
                  <span className="text-[12px] font-mono-tech text-[#8f8f9a] whitespace-nowrap shrink-0">
                    {row.scope}
                  </span>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Final Decision Block */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.99 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
            className="mt-24 rounded-[3px] border border-[#26262e] bg-[#121216] p-8 md:p-14 flex flex-col md:flex-row items-start md:items-center justify-between gap-8"
          >
            <div className="max-w-[560px] space-y-2.5">
              <h2
                style={{ textWrap: 'balance' }}
                className="text-[clamp(1.65rem,2.6vw,2.25rem)] font-bold tracking-[-0.03em] text-[#f2f2f4]"
              >
                Step into the studio workspace.
              </h2>
              <p className="text-[15px] text-[#a1a1aa] leading-[1.6]">
                Inspect The Lighthouse storyboard, upload a script into a new project, or test role-based approvals locally with zero setup.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) {
                    signIn({ role: currentUser.role });
                  }
                  setProjectManagerOpen(true);
                }}
                className="h-[44px] px-6 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[14px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderOpen size={16} />
                <span>Open Project Manager</span>
              </button>
              <button
                type="button"
                onClick={() => enterStudio({ name: 'workspace' })}
                className="h-[44px] px-5 rounded-[3px] border border-[#363640] hover:border-[#e8a33d] text-[#f2f2f4] text-[14px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Workspace Dashboard
              </button>
            </div>
          </motion.div>
        </section>

        {/* Enterprise Multi-Column Footer */}
        <footer className="relative border-t border-[#1e1e26] bg-[#08080a] overflow-hidden">
          <div className="max-w-[1280px] mx-auto px-6 md:px-10 pt-16 pb-12">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
              {/* Brand Anchor Column */}
              <div className="lg:col-span-4 space-y-5 pr-4">
                <div className="flex items-center gap-2.5">
                  <ApertureMarkSvg size={22} />
                  <span className="text-[17px] font-semibold tracking-[-0.02em] text-[#f5f5f7]">
                    Director&apos;s Ghost
                  </span>
                </div>
                <p className="text-[13px] leading-[1.65] text-[#9a9aa6] max-w-[320px]">
                  Desktop-grade film pre-production software running locally in your browser. Plan scripts, bibles, storyboards, timed animatics, and crew packets with zero cloud lock-in.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => (isAuthenticated ? navigate({ name: 'workspace' }) : setAuthDialogOpen(true))}
                    className="h-[36px] px-4 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {isAuthenticated ? 'Open Studio' : 'Sign In (Demo)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) signIn({ role: currentUser.role });
                      setProjectManagerOpen(true);
                    }}
                    className="h-[36px] px-4 rounded-[3px] border border-[#2f2f39] hover:border-[#e8a33d] text-[#ececf0] text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Open Project
                  </button>
                </div>
              </div>

              {/* Column 1: Studio Stages */}
              <div className="lg:col-span-2 space-y-3.5">
                <h3 className="text-[12px] font-semibold tracking-[0.02em] text-[#f2f2f4]">
                  Studio Stages
                </h3>
                <ul className="space-y-2 text-[13px] text-[#9a9aa6]">
                  {(
                    [
                      ['overview', 'Overview'],
                      ['script', 'Script Room'],
                      ['desk', "Director's Desk"],
                      ['develop', 'Develop Bibles'],
                      ['board', 'Board & 3D Pre-Viz'],
                      ['animatic', 'Animatic Studio'],
                      ['handoff', 'Handoff Exports'],
                      ['review', 'Review & Approvals'],
                      ['settings', 'Settings & Audit'],
                    ] as const
                  ).map(([stage, label]) => (
                    <li key={stage}>
                      <button
                        type="button"
                        onClick={() => openStage(flagshipProjectId, stage)}
                        className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                      >
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 2: Sample Productions */}
              <div className="lg:col-span-2 space-y-3.5">
                <h3 className="text-[12px] font-semibold tracking-[0.02em] text-[#f2f2f4]">
                  Productions
                </h3>
                <ul className="space-y-2 text-[13px] text-[#9a9aa6]">
                  {projects.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => openStage(p.id, p.shots.length > 0 ? 'board' : 'script')}
                        className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                      >
                        {p.title}
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      onClick={() => enterStudio({ name: 'demo-assets' })}
                      className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                    >
                      Demo Asset Registry
                    </button>
                  </li>
                </ul>
              </div>

              {/* Column 3: Export Engines */}
              <div className="lg:col-span-2 space-y-3.5">
                <h3 className="text-[12px] font-semibold tracking-[0.02em] text-[#f2f2f4]">
                  Export Engines
                </h3>
                <ul className="space-y-2 text-[13px] text-[#9a9aa6]">
                  {[
                    'Storyboard PDF',
                    'Shot List PDF',
                    'XLSX Workbook',
                    'UTF-8 CSV Sheet',
                    'Crew One-Sheet',
                    'JSON Snapshot',
                  ].map((item) => (
                    <li key={item}>
                      <button
                        type="button"
                        onClick={() => openStage(flagshipProjectId, 'handoff')}
                        className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                      >
                        {item}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 4: Workspace */}
              <div className="lg:col-span-2 space-y-3.5">
                <h3 className="text-[12px] font-semibold tracking-[0.02em] text-[#f2f2f4]">
                  Workspace
                </h3>
                <ul className="space-y-2 text-[13px] text-[#9a9aa6]">
                  <li>
                    <button
                      type="button"
                      onClick={() => enterStudio({ name: 'workspace' })}
                      className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                    >
                      Workspace Dashboard
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setAuthDialogOpen(true)}
                      className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                    >
                      Demo Accounts
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('showcase')}
                      className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                    >
                      Production Reel
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('capabilities')}
                      className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                    >
                      Architecture
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                      className="hover:text-[#f5f5f7] transition-colors cursor-pointer text-left"
                    >
                      Back to Top
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            {/* Bottom Legal / Technical Baseline */}
            <div className="mt-14 pt-6 border-t border-[#1b1b22] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12px] text-[#7e7e8a]">
              <div>
                © 2026 Director&apos;s Ghost · Local-first film pre-production studio
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[11px]">
                <span>IndexedDB Persistence</span>
                <span aria-hidden="true">·</span>
                <span>Zero Cloud Uploads</span>
                <span aria-hidden="true">·</span>
                <span>Zero External APIs</span>
              </div>
            </div>
          </div>

          {/* Subtle right-corner geometric lens decoration */}
          <ApertureReticleSvg
            size={280}
            className="hidden xl:block pointer-events-none absolute -bottom-24 -right-24 text-[#f2f2f4] opacity-[0.07]"
          />
        </footer>
      </div>
    </MotionConfig>
  );
};
