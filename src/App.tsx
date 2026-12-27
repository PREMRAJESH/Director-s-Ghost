import React, { useCallback, useEffect, useState } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import { StudioProvider } from './state/StudioContext';
import { useStudio } from './state/useStudio';
import { BoardControllerProvider } from './state/BoardControllerContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ErrorState } from './components/ui/StateViews';
import { ClapperboardLoaderScreen } from './components/ui/ClapperboardLoader';
import { BrandMark } from './components/ui/BrandLogo';
import { AppShell } from './components/shell/AppShell';
import { ProjectManagerDialog } from './components/shell/ProjectManagerDialog';
import { DemoAuthDialog } from './components/shell/DemoAuthDialog';
import { NewProjectDialog } from './components/shell/NewProjectDialog';
import { BoardPage } from './pages/BoardPage';
import { DemoAssetsPage } from './pages/DemoAssetsPage';
import { LandingPage } from './pages/LandingPage';
import { WorkspaceDashboardPage } from './pages/WorkspaceDashboardPage';
import { OverviewPage } from './pages/OverviewPage';
import { ScriptPage } from './pages/ScriptPage';
import { DirectorsDeskPage } from './pages/DirectorsDeskPage';
import { DevelopPage } from './pages/DevelopPage';
import { AnimaticPage } from './pages/AnimaticPage';
import { HandoffPage } from './pages/HandoffPage';
import { ReviewPage } from './pages/ReviewPage';
import { ReviewLinkPreviewPage } from './pages/ReviewLinkPreviewPage';
import { SettingsPage } from './pages/SettingsPage';

interface StageContentProps {
  onReplayClap?: () => void;
}

const MissingProjectView: React.FC = () => {
  const { navigate } = useStudio();
  const [newOpen, setNewOpen] = useState(false);

  return (
    <div className="flex-1 min-h-0 bg-[var(--surface-well)] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-[4px] border border-[#2a2a35] bg-[#121217] p-8 text-center space-y-4">
        <div className="flex justify-center">
          <BrandMark size={40} />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#f5f5f7]">
            No production open
          </h2>
          <p className="text-[13px] text-[#9a9aa6] leading-relaxed">
            The requested production does not exist in this local workspace yet. Create a new project or return to your dashboard.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="h-[36px] px-4 rounded-[3px] bg-[var(--accent-amber)] hover:bg-[var(--accent-amber-strong)] text-[#0b0b0d] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus size={14} />
            <span>Create New Project</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ name: 'workspace' })}
            className="h-[36px] px-4 rounded-[3px] border border-[#2e2e39] bg-[#191920] hover:border-[#e8a33d] text-[#ececf0] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <FolderKanban size={14} />
            <span>Back to Dashboard</span>
          </button>
        </div>
      </div>
      <NewProjectDialog open={newOpen} onClose={() => setNewOpen(false)} />
    </div>
  );
};

export const StageContent: React.FC<StageContentProps> = ({ onReplayClap }) => {
  const { route, activeProject } = useStudio();

  if (route.name === 'landing') {
    return <LandingPage onReplayClap={onReplayClap} />;
  }

  if (route.name === 'workspace') {
    return <WorkspaceDashboardPage />;
  }

  if (route.name === 'demo-assets') {
    return <DemoAssetsPage />;
  }

  if (route.name === 'review-link') {
    return <ReviewLinkPreviewPage token={route.token} />;
  }

  if (!activeProject) {
    return <MissingProjectView />;
  }

  switch (route.stage) {
    case 'overview':
      return <OverviewPage />;
    case 'script':
      return <ScriptPage />;
    case 'desk':
      return <DirectorsDeskPage />;
    case 'develop':
      return <DevelopPage />;
    case 'board':
      return <BoardPage />;
    case 'animatic':
      return (
        <ErrorBoundary label="Animatic Player">
          <AnimaticPage />
        </ErrorBoundary>
      );
    case 'handoff':
      return (
        <ErrorBoundary label="Handoff Export">
          <HandoffPage />
        </ErrorBoundary>
      );
    case 'review':
      return <ReviewPage />;
    case 'settings':
      return <SettingsPage />;
  }
};

const StudioRoot: React.FC = () => {
  const { loading, loadError, resetDemoData, route } = useStudio();
  const [introDone, setIntroDone] = useState(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });
  const [clapRun, setClapRun] = useState(0);

  useEffect(() => {
    if (introDone) return;
    const timer = window.setTimeout(() => {
      setIntroDone(true);
    }, 1050);
    return () => window.clearTimeout(timer);
  }, [introDone, clapRun]);

  const handleReplayClap = useCallback(() => {
    setIntroDone(false);
    setClapRun((prev) => prev + 1);
  }, []);

  if (loading || !introDone) {
    return (
      <ClapperboardLoaderScreen
        key={clapRun}
        label="Director's Ghost"
        sublabel="Preparing local pre-production studio"
      />
    );
  }

  if (loadError) {
    return (
      <div className="w-screen h-screen bg-[var(--bg-app)] p-8 flex flex-col justify-center">
        <div className="w-full max-w-md mx-auto">
          <ErrorState
            title="Failed to initialize studio repository"
            message={loadError}
            onRetry={() => void resetDemoData()}
          />
        </div>
      </div>
    );
  }

  if (route.name === 'landing') {
    return (
      <BoardControllerProvider>
        <div className="w-screen h-screen overflow-hidden bg-[#0b0b0d]">
          <LandingPage onReplayClap={handleReplayClap} />
          <ProjectManagerDialog />
          <DemoAuthDialog />
        </div>
      </BoardControllerProvider>
    );
  }

  return (
    <BoardControllerProvider>
      <AppShell>
        <StageContent onReplayClap={handleReplayClap} />
      </AppShell>
    </BoardControllerProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StudioProvider>
        <StudioRoot />
      </StudioProvider>
    </ErrorBoundary>
  );
}
