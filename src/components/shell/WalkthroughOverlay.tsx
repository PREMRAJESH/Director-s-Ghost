import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Play,
  X,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { BrandMark } from '../ui/BrandLogo';
import { WALKTHROUGH_STEPS } from '../../data/walkthroughSteps';

export const WalkthroughOverlay: React.FC = () => {
  const {
    activeProject,
    db,
    walkthroughOpen,
    walkthroughStep,
    setWalkthroughStep,
    closeWalkthrough,
    loadSampleScene,
    navigate,
    updateBoardLayout,
  } = useStudio();

  const totalSteps = WALKTHROUGH_STEPS.length;
  const clampedStep = Math.min(Math.max(0, walkthroughStep), totalSteps - 1);
  const current = WALKTHROUGH_STEPS[clampedStep]!;
  const isFirst = clampedStep === 0;
  const isLast = clampedStep === totalSteps - 1;

  const goToStep = (nextIdx: number) => {
    const safeIdx = Math.min(Math.max(0, nextIdx), totalSteps - 1);
    const step = WALKTHROUGH_STEPS[safeIdx]!;
    setWalkthroughStep(safeIdx);

    if (step.routeKind === 'workspace') {
      navigate({ name: 'workspace' });
      return;
    }

    let targetProjectId = activeProject?.id ?? db?.projects[0]?.id ?? null;
    if (!targetProjectId) {
      targetProjectId = loadSampleScene();
    }
    navigate({
      name: 'project',
      projectId: targetProjectId,
      stage: step.stage ?? 'board',
      developSection: step.stage === 'develop' ? 'characters' : undefined,
    });
    if (step.boardMode) {
      updateBoardLayout({ centerMode: step.boardMode });
    }
  };

  useEffect(() => {
    if (!walkthroughOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeWalkthrough();
      } else if (e.key === 'ArrowRight' && clampedStep < totalSteps - 1) {
        goToStep(clampedStep + 1);
      } else if (e.key === 'ArrowLeft' && clampedStep > 0) {
        goToStep(clampedStep - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!walkthroughOpen) return null;

  const handleActionClick = () => {
    if (current.id === 'workspace') {
      const pid = loadSampleScene();
      navigate({ name: 'project', projectId: pid, stage: 'board' });
      setWalkthroughStep(5);
      return;
    }
    if (current.id === 'board-viewer') {
      let targetProjectId = activeProject?.id ?? db?.projects[0]?.id ?? null;
      if (!targetProjectId) targetProjectId = loadSampleScene();
      navigate({ name: 'project', projectId: targetProjectId, stage: 'board' });
      updateBoardLayout({ centerMode: 'compare' });
      return;
    }
    if (current.id === 'board-grid') {
      let targetProjectId = activeProject?.id ?? db?.projects[0]?.id ?? null;
      if (!targetProjectId) targetProjectId = loadSampleScene();
      navigate({ name: 'project', projectId: targetProjectId, stage: 'board' });
      updateBoardLayout({ centerMode: 'previz' });
    }
  };

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="First-Time Walkthrough"
      className="fixed bottom-[76px] right-4 sm:right-6 z-50 w-[min(calc(100vw-2rem),410px)] rounded-[4px] border border-[#343440] bg-[#121217]/96 backdrop-blur-md text-[#f2f2f4] shadow-2xl overflow-hidden"
    >
      {/* Top Hairline Progress */}
      <div className="h-[2px] w-full bg-[#22222a]" aria-hidden="true">
        <div
          className="h-full bg-[#e8a33d] transition-all duration-200"
          style={{ width: `${((clampedStep + 1) / totalSteps) * 100}%` }}
        />
      </div>

      {/* Header */}
      <div className="px-4 py-3 border-b border-[#22222c] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <BrandMark size={18} className="shrink-0" />
          <div className="min-w-0 flex items-center gap-2 text-[11px] font-mono-tech">
            <span className="text-[#e8a33d] font-semibold tabular-nums">
              {`${String(clampedStep + 1).padStart(2, '0')} / ${String(totalSteps).padStart(2, '0')}`}
            </span>
            <span aria-hidden="true" className="text-[#4c4c58]">
              ·
            </span>
            <span className="text-[#a1a1aa] truncate">{current.stageLabel}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={closeWalkthrough}
          aria-label="Close Walkthrough"
          className="h-[26px] w-[26px] flex items-center justify-center rounded-[3px] text-[#8f8f9a] hover:text-[#f5f5f7] hover:bg-[#1e1e26] transition-colors cursor-pointer shrink-0"
        >
          <X size={14} />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        <div className="space-y-1.5">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#f5f5f7]">
            {current.title}
          </h2>
          <p className="text-[13px] text-[#b4b4be] leading-relaxed">
            {current.description}
          </p>
        </div>

        <div className="px-3 py-2 rounded-[3px] bg-[#0d0d11] border border-[#23232c] flex items-start gap-2 text-[12px] text-[#9a9aa6] leading-snug">
          <Compass size={13} className="text-[#e8a33d] shrink-0 mt-0.5" />
          <span>{current.tryHint}</span>
        </div>

        {current.actionLabel && (
          <button
            type="button"
            onClick={handleActionClick}
            className="w-full h-[32px] px-3 rounded-[3px] border border-[#e8a33d]/55 bg-[#e8a33d]/10 hover:bg-[#e8a33d]/20 text-[#f5c06b] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Play size={12} />
            <span>{current.actionLabel}</span>
          </button>
        )}
      </div>

      {/* Step dots & Prev/Next */}
      <div className="px-4 py-3 bg-[#0e0e13] border-t border-[#22222c] flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={isFirst}
          onClick={() => goToStep(clampedStep - 1)}
          className="h-[32px] px-3 rounded-[3px] border border-[#2d2d37] bg-[#16161d] hover:border-[#4b4b59] text-[12px] text-[#ececf0] inline-flex items-center gap-1.5 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ArrowLeft size={13} />
          <span>Back</span>
        </button>

        <div className="hidden sm:flex items-center gap-1" aria-label="Jump to step">
          {WALKTHROUGH_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              title={`${idx + 1}. ${s.stageLabel}`}
              aria-label={`Step ${idx + 1}: ${s.stageLabel}`}
              onClick={() => goToStep(idx)}
              className={`h-[6px] rounded-full transition-all cursor-pointer ${
                idx === clampedStep
                  ? 'w-4 bg-[#e8a33d]'
                  : idx < clampedStep
                    ? 'w-1.5 bg-[#e8a33d]/55'
                    : 'w-1.5 bg-[#2e2e39] hover:bg-[#4e4e5e]'
              }`}
            />
          ))}
        </div>

        {isLast ? (
          <button
            type="button"
            onClick={closeWalkthrough}
            className="h-[32px] px-4 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <CheckCircle2 size={13} />
            <span>Finish Tour</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => goToStep(clampedStep + 1)}
            className="h-[32px] px-4 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <span>Next</span>
            <ArrowRight size={13} />
          </button>
        )}
      </div>
    </aside>
  );
};
