import React from 'react';
import {
  LayoutDashboard,
  FileText,
  Compass,
  Users,
  Film,
  Clapperboard,
  PackageCheck,
  MessageSquare,
  Settings,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import type { StudioStage } from '../../types/studio';

interface PageTabItem {
  stage: StudioStage;
  label: string;
  icon: React.FC<{ size?: number }>;
}

const PRIMARY_PAGES: PageTabItem[] = [
  { stage: 'overview', label: 'Overview', icon: LayoutDashboard },
  { stage: 'script', label: 'Script', icon: FileText },
  { stage: 'desk', label: "Director's Desk", icon: Compass },
  { stage: 'develop', label: 'Develop', icon: Users },
  { stage: 'board', label: 'Board', icon: Film },
  { stage: 'animatic', label: 'Animatic', icon: Clapperboard },
  { stage: 'handoff', label: 'Handoff', icon: PackageCheck },
  { stage: 'review', label: 'Review', icon: MessageSquare },
];

export const BottomPageBar: React.FC = () => {
  const { route, activeProject, navigate } = useStudio();
  const projectId = activeProject?.id ?? null;

  const activeStage: StudioStage =
    route.name === 'project' ? route.stage : 'board';

  const handleNavigateStage = (stage: StudioStage) => {
    if (!projectId) {
      navigate({ name: 'workspace' });
      return;
    }
    navigate({
      name: 'project',
      projectId,
      stage,
      developSection: stage === 'develop' ? 'characters' : undefined,
    });
  };

  return (
    <nav
      aria-label="Studio Pages"
      className="h-[42px] shrink-0 bg-[var(--surface-chrome)] border-t border-[var(--divider-dark)] px-3 flex items-center justify-between"
    >
      <div className="w-[36px] shrink-0" aria-hidden="true" />

      <div className="flex items-center h-full gap-1 overflow-x-auto">
        {PRIMARY_PAGES.map(({ stage, label, icon: Icon }) => {
          const active = route.name === 'project' && activeStage === stage;
          return (
            <button
              key={stage}
              type="button"
              disabled={!projectId}
              onClick={() => handleNavigateStage(stage)}
              className={`h-full px-3 flex items-center gap-1.5 text-[12px] font-medium border-t-2 transition-all whitespace-nowrap active:bg-[var(--bg-active)] ${
                !projectId
                  ? 'border-transparent text-[#5e5e68] cursor-not-allowed'
                  : active
                    ? 'border-[var(--accent-amber)] text-[#f5f5f7] bg-[#1e1e23] font-semibold cursor-pointer'
                    : 'border-transparent text-[#9a9aa6] hover:text-[#ececf0] hover:bg-[#1c1c21]/70 cursor-pointer'
              }`}
            >
              <span className={active ? 'text-[var(--accent-amber)]' : 'opacity-80'}>
                <Icon size={15} />
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        title="Project Settings"
        aria-label="Settings"
        disabled={!projectId}
        onClick={() => handleNavigateStage('settings')}
        className={`h-[30px] w-[34px] flex items-center justify-center rounded-[var(--radius-sm)] border-t-2 transition-colors active:bg-[var(--bg-active)] ${
          !projectId
            ? 'border-transparent text-[#5e5e68] cursor-not-allowed'
            : activeStage === 'settings'
              ? 'border-[var(--accent-amber)] text-[var(--accent-amber)] bg-[var(--surface-panel)] cursor-pointer'
              : 'border-transparent text-[var(--text-label)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
        }`}
      >
        <Settings size={18} />
      </button>
    </nav>
  );
};
