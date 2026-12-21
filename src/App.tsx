import React from 'react';
import { StudioProvider } from './state/StudioContext';
import { useStudio } from './state/useStudio';
import { BoardControllerProvider } from './state/BoardControllerContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoadingSkeleton, ErrorState } from './components/ui/StateViews';
import { AppShell } from './components/shell/AppShell';
import { ProjectManagerDialog } from './components/shell/ProjectManagerDialog';
import { DemoAuthDialog } from './components/shell/DemoAuthDialog';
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

export const StageContent: React.FC = () => {
  const { route } = useStudio();

  if (route.name === 'landing') {
    return <LandingPage />;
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
      return <AnimaticPage />;
    case 'handoff':
      return <HandoffPage />;
    case 'review':
      return <ReviewPage />;
    case 'settings':
      return <SettingsPage />;
  }
};

const StudioRoot: React.FC = () => {
  const { loading, loadError, resetDemoData, route } = useStudio();

  if (loading) {
    return (
      <div className="w-screen h-screen bg-[var(--bg-app)] p-8 flex flex-col justify-center">
        <div className="w-full max-w-md mx-auto">
          <LoadingSkeleton rows={4} />
        </div>
      </div>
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
          <LandingPage />
          <ProjectManagerDialog />
          <DemoAuthDialog />
        </div>
      </BoardControllerProvider>
    );
  }

  return (
    <BoardControllerProvider>
      <AppShell>
        <StageContent />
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
