import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clapperboard,
  Film,
  FolderKanban,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { canEditScript, canEditShots } from '../../lib/permissions';
import { computeProjectMetrics, formatRuntimeMMSS } from '../../lib/projectMetrics';
import { getProjectStill } from '../../lib/demoStills';
import { BrandMark } from '../ui/BrandLogo';
import { NewProjectDialog } from './NewProjectDialog';

export const ProjectManagerDialog: React.FC = () => {
  const {
    db,
    activeProject,
    currentUser,
    projectManagerOpen,
    setProjectManagerOpen,
    navigate,
    loadSampleScene,
    openWalkthrough,
  } = useStudio();

  const [query, setQuery] = useState('');
  const [newProjectOpen, setNewProjectOpen] = useState(false);

  useEffect(() => {
    if (!projectManagerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !newProjectOpen) {
        setProjectManagerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [projectManagerOpen, newProjectOpen, setProjectManagerOpen]);

  if (!projectManagerOpen || !db) return null;

  const canCreate = canEditScript(currentUser.role) || canEditShots(currentUser.role);

  const filtered = db.projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.genre.toLowerCase().includes(q) ||
      p.logline.toLowerCase().includes(q)
    );
  });

  const openProject = (
    projectId: string,
    stage: 'overview' | 'board' | 'script' = 'overview',
  ) => {
    setProjectManagerOpen(false);
    navigate({ name: 'project', projectId, stage });
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 md:p-6"
        onClick={() => setProjectManagerOpen(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Project Manager"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[1040px] rounded-[4px] border border-[#2c2c36] bg-[#111115] text-[#f2f2f4] shadow-2xl flex flex-col max-h-[86vh] overflow-hidden"
        >
          {/* Executive Header */}
          <header className="px-6 py-4 bg-[#15151a] border-b border-[#24242d] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <BrandMark size={24} className="shrink-0" />
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#f5f5f7] truncate">
                  {`Open Project — ${db.workspace.name}`}
                </h2>
                <p className="text-[12px] text-[#8f8f9a]">
                  Select a production to launch directly into its Board, Script Room, or Overview.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#80808c] pointer-events-none"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search productions…"
                  className="h-[34px] w-48 sm:w-56 pl-9 pr-3 rounded-[3px] bg-[#0b0b0e] border border-[#2a2a33] text-[12px] text-[#f2f2f4] placeholder:text-[#6c6c78] focus:outline-none focus:border-[#e8a33d]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setProjectManagerOpen(false);
                  navigate({ name: 'workspace' });
                }}
                className="h-[34px] px-3.5 rounded-[3px] border border-[#2e2e38] bg-[#1a1a21] hover:border-[#e8a33d] text-[12px] font-medium text-[#ececf0] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <FolderKanban size={13} />
                <span>Dashboard</span>
              </button>

              <button
                type="button"
                disabled={!canCreate}
                onClick={() => setNewProjectOpen(true)}
                className="h-[34px] px-3.5 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] font-semibold text-[12px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                <Plus size={14} />
                <span>New Project</span>
              </button>

              <button
                type="button"
                onClick={() => setProjectManagerOpen(false)}
                aria-label="Close Project Manager"
                className="h-[34px] w-[34px] flex items-center justify-center rounded-[3px] text-[#9a9aa6] hover:bg-[#1f1f26] hover:text-[#f5f5f7] cursor-pointer transition-colors"
              >
                <X size={16} />
              </button>
            </div>
          </header>

          {/* Project Cards Grid */}
          <div className="flex-1 overflow-y-auto p-6 bg-[#0d0d11]">
            {filtered.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-3 border border-dashed border-[#2c2c38] rounded-[4px] bg-[#111116]">
                <div className="flex justify-center">
                  <BrandMark size={38} />
                </div>
                <div className="text-[15px] font-semibold text-[#f5f5f7]">
                  {db.projects.length === 0
                    ? 'Your production slate is clear'
                    : 'No matching productions'}
                </div>
                <p className="text-[12px] text-[#9a9aa6] max-w-md mx-auto leading-relaxed">
                  {db.projects.length === 0
                    ? 'Create your first production or import a Fountain, FDX, TXT, PDF, or DOCX screenplay to start building shots.'
                    : 'Try another search term or create a new project.'}
                </p>
                {db.projects.length === 0 && (
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                    {canCreate && (
                      <button
                        type="button"
                        onClick={() => setNewProjectOpen(true)}
                        className="h-[36px] px-5 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Plus size={14} />
                        <span>Create First Production</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const pid = loadSampleScene();
                        setProjectManagerOpen(false);
                        navigate({ name: 'project', projectId: pid, stage: 'board' });
                        openWalkthrough(5);
                      }}
                      className="h-[36px] px-5 rounded-[3px] border border-[#3a3a46] bg-[#16161d] hover:border-[#e8a33d] text-[#f2f2f4] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Clapperboard size={14} className="text-[#e8a33d]" />
                      <span>Load Sample Scene</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                {filtered.map((project) => {
                  const isCurrent = activeProject?.id === project.id;
                  const still = getProjectStill(project.id, project.title);
                  const metrics = computeProjectMetrics(project);
                  const primaryStage: 'board' | 'script' =
                    project.shots.length > 0 ? 'board' : 'script';

                  return (
                    <article
                      key={project.id}
                      onClick={() => openProject(project.id, primaryStage)}
                      className={`group rounded-[3px] border bg-[#141419] overflow-hidden flex flex-col cursor-pointer transition-all hover:-translate-y-0.5 ${
                        isCurrent
                          ? 'border-[#e8a33d]'
                          : 'border-[#262630] hover:border-[#e8a33d]/75'
                      }`}
                    >
                      {/* Rich Cinema Preview Still */}
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0a0a0d]">
                        <img
                          src={still.src}
                          alt={still.alt}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.05]"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                        <div className="hidden absolute inset-0 items-center justify-center bg-[#141419] text-[#666672]">
                          <Film size={22} />
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-t from-[#141419] via-[#141419]/15 to-transparent" />
                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[10px] font-mono-tech tabular-nums text-[#ececf0]">
                          <span>{`${project.aspectRatio} · ${project.scenes.length} SC · ${project.shots.length} SHOTS`}</span>
                          {isCurrent && (
                            <span className="text-[#e8a33d] font-semibold">ACTIVE</span>
                          )}
                        </div>
                      </div>

                      {/* Metadata & Actions */}
                      <div className="p-4 flex-1 flex flex-col gap-3">
                        <div className="space-y-1">
                          <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#f5f5f7] group-hover:text-[#f2b454] transition-colors truncate">
                            {project.title}
                          </h3>
                          <p className="text-[12px] text-[#9a9aa6] leading-relaxed line-clamp-2">
                            {project.logline}
                          </p>
                        </div>

                        {/* Progress bar */}
                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-[11px] font-mono-tech tabular-nums">
                            <span className="text-[#8f8f9a]">
                              {`${metrics.completionPercent}% complete`}
                            </span>
                            <span className="text-[#8f8f9a]">
                              {formatRuntimeMMSS(metrics.estRuntimeSec)}
                            </span>
                          </div>
                          <div className="h-[3px] w-full bg-[#22222a] rounded-[1px] overflow-hidden">
                            <div
                              className="h-full bg-[#e8a33d]"
                              style={{ width: `${Math.max(4, metrics.completionPercent)}%` }}
                            />
                          </div>
                        </div>

                        {/* Quick-launch actions */}
                        <div className="mt-auto pt-3 border-t border-[#202028] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 text-[12px]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openProject(project.id, 'overview');
                              }}
                              className="text-[#a1a1aa] hover:text-[#f5f5f7] transition-colors cursor-pointer"
                            >
                              Overview
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openProject(project.id, 'script');
                              }}
                              className="text-[#a1a1aa] hover:text-[#f5f5f7] transition-colors cursor-pointer"
                            >
                              Script
                            </button>
                          </div>

                          <span className="text-[12px] font-semibold text-[#e8a33d] inline-flex items-center gap-1">
                            <span>{primaryStage === 'board' ? 'Open Board' : 'Open Script'}</span>
                            <ArrowRight size={13} />
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quiet Footer */}
          <footer className="px-6 py-3 bg-[#131318] border-t border-[#22222a] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#8f8f9a]">
            <span>{`Local IndexedDB workspace · ${db.projects.length} productions · Zero cloud sync`}</span>
            <span className="font-mono-tech text-[10px]">
              ESC to close · Click any card to launch
            </span>
          </footer>
        </div>
      </div>

      <NewProjectDialog open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
    </>
  );
};
