import React, { useState } from 'react';
import { X, Plus, FileText, AlertTriangle } from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { canEditScript, canEditShots } from '../../lib/permissions';
import { CustomSelect, CustomTextArea, CustomTextInput } from '../ui/NleControls';
import { parseScriptText } from '../../lib/scriptParser';
import type { Project, Scene, ScriptElement } from '../../types/studio';

interface NewProjectDialogProps {
  open: boolean;
  onClose: () => void;
}

export const NewProjectDialog: React.FC<NewProjectDialogProps> = ({ open, onClose }) => {
  const { db, currentUser, updateDb, navigate, setProjectManagerOpen } = useStudio();

  const [title, setTitle] = useState('');
  const [logline, setLogline] = useState('');
  const [genre, setGenre] = useState('Drama / Thriller');
  const [aspectRatio, setAspectRatio] = useState<Project['aspectRatio']>('2.39:1');
  const [initialScript, setInitialScript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open || !db) return null;

  const canCreate = canEditScript(currentUser.role) || canEditShots(currentUser.role);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Production title is required.');
      return;
    }

    const now = new Date().toISOString();
    const slug = cleanTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28) || 'production';
    const projectId = `proj-${slug}-${Date.now().toString(36)}`;
    const scriptId = `script-${projectId}`;
    const versionId = `sv-${projectId}-1`;

    let parsedElements: ScriptElement[] = [];
    let parsedScenes: Scene[] = [];
    let detectedCast: string[] = [];
    let detectedLocations: string[] = [];
    let detectedProps: string[] = [];
    let pageCount = 1;
    let rawText = initialScript;
    let confirmed = false;

    if (initialScript.trim().length > 0) {
      try {
        const parsed = parseScriptText(initialScript, 'fountain', cleanTitle);
        rawText = parsed.rawText;
        detectedCast = parsed.detectedCast;
        detectedLocations = parsed.detectedLocations;
        detectedProps = parsed.detectedProps;
        pageCount = parsed.pageCount;

        parsedScenes = parsed.detectedScenes.map((sc, idx) => ({
          id: `scene-${projectId}-${idx + 1}`,
          projectId,
          sceneNumber: sc.sceneNumber,
          slugline: sc.slugline,
          interiorExterior: sc.interiorExterior,
          locationName: sc.locationName,
          timeOfDay: sc.timeOfDay,
          summary: `${sc.interiorExterior}. ${sc.locationName} — ${sc.timeOfDay}`,
          aiTags: [sc.timeOfDay.toLowerCase()],
          mood: sc.timeOfDay,
          confirmedCastIds: [],
          propIds: [],
          scriptStartLine: sc.scriptStartLine,
          scriptEndLine: sc.scriptEndLine,
          beats: [],
          continuityWarnings: [],
          status: 'draft',
        }));

        parsedElements = parsed.elements.map((el) => {
          const matchedScene = parsedScenes.find(
            (sc) =>
              el.lineNumber >= sc.scriptStartLine &&
              el.lineNumber <= sc.scriptEndLine
          );
          return {
            id: el.id,
            type: el.type,
            text: el.text,
            sceneId: matchedScene?.id,
            lineNumber: el.lineNumber,
          };
        });
        confirmed = parsedScenes.length > 0;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to parse initial script text.');
        return;
      }
    }

    const newProject: Project = {
      id: projectId,
      workspaceId: db.workspace.id,
      title: cleanTitle,
      logline: logline.trim() || 'Pre-production slate.',
      genre: genre.trim() || 'Drama',
      aspectRatio,
      lifecycleState: 'script_imported',
      boardRevision: 1,
      createdAt: now,
      updatedAt: now,
      script: {
        id: scriptId,
        projectId,
        title: cleanTitle,
        format: 'fountain',
        currentVersionId: versionId,
        rawText,
        confirmed,
        elements: parsedElements,
        versions: [
          {
            id: versionId,
            scriptId,
            versionNumber: 1,
            label: rawText.trim().length > 0 ? 'Initial Fountain Draft' : 'Empty Slate',
            authorId: currentUser.id,
            createdAt: now,
            rawText,
            summary:
              rawText.trim().length > 0
                ? `Created with ${parsedScenes.length} parsed scenes.`
                : 'Initialized empty project slate.',
            diffHighlights:
              rawText.trim().length > 0
                ? [`${parsedScenes.length} scenes parsed`, `${detectedCast.length} cast detected`]
                : ['Empty script slate'],
          },
        ],
        detectedCast,
        detectedLocations,
        detectedProps,
        pageCount,
      },
      scenes: parsedScenes,
      shots: [],
      characters: [],
      locations: [],
      props: [],
      styleGuide: {
        id: `sg-${projectId}`,
        projectId,
        visualTone: 'Pending visual tone definition.',
        lightingLanguage: 'Pending lighting bible.',
        lensLanguage: `${aspectRatio} spherical / anamorphic mix`,
        colorGradeNotes: 'Pending show LUT.',
        palette: [
          { hex: '#1B1B1D', label: 'Shadow Slate' },
          { hex: '#E8A33D', label: 'Amber Key' },
        ],
        referenceAssetIds: [],
        approvalStatus: 'draft',
      },
      sceneStates: [],
      animaticCuts: [],
      comments: [],
      approvals: [],
      jobs: [],
      assets: [],
      activities: [
        {
          id: `act-${projectId}-1`,
          projectId,
          actorId: currentUser.id,
          action: 'created production',
          targetLabel: cleanTitle,
          createdAt: now,
        },
      ],
      shareLinks: [],
      exports: [],
      versionHistory: [
        {
          id: `snap-${projectId}-1`,
          projectId,
          versionNumber: 1,
          label: 'Production Initialized',
          authorId: currentUser.id,
          createdAt: now,
          summary: 'Created project slate and initial script workspace.',
          diffItems: [`Aspect ratio ${aspectRatio}`],
          approvedOnly: false,
        },
      ],
    };

    updateDb((prev) => ({
      ...prev,
      projects: [newProject, ...prev.projects],
    }));

    setTitle('');
    setLogline('');
    setInitialScript('');
    setErrorMsg(null);
    setProjectManagerOpen(false);
    onClose();
    navigate({
      name: 'project',
      projectId,
      stage: parsedScenes.length > 0 ? 'overview' : 'script',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label="New Project"
        onSubmit={handleCreate}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[var(--surface-panel)] border border-[var(--border-bold)] rounded-[var(--radius-lg)] shadow-2xl overflow-hidden flex flex-col"
      >
        <header className="h-[36px] px-3 panel-header-bar flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Plus size={14} className="text-[var(--accent-amber)]" />
            <span className="text-[12px] font-semibold text-[var(--text-primary)]">
              New Production Slate
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close New Project Dialog"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </header>

        <div className="p-4 space-y-3 text-[12px]">
          {errorMsg && (
            <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[var(--status-failed)] text-[var(--status-failed)] flex items-center gap-2 text-[11px]">
              <AlertTriangle size={13} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-1">
            <span className="text-[10px] font-mono-tech uppercase text-[var(--text-label)] block">
              Production Title *
            </span>
            <CustomTextInput
              ariaLabel="Production Title"
              value={title}
              placeholder="e.g. Saltwater Meridian"
              onChange={(v) => {
                setTitle(v);
                if (errorMsg) setErrorMsg(null);
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-[10px] font-mono-tech uppercase text-[var(--text-label)] block">
                Genre
              </span>
              <CustomTextInput
                ariaLabel="Genre"
                value={genre}
                placeholder="Noir / Sci-Fi / Drama"
                onChange={setGenre}
              />
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-mono-tech uppercase text-[var(--text-label)] block">
                Master Aspect Ratio
              </span>
              <CustomSelect<Project['aspectRatio']>
                ariaLabel="Master Aspect Ratio"
                value={aspectRatio}
                options={[
                  { value: '2.39:1', label: '2.39:1 Scope' },
                  { value: '16:9', label: '16:9 Widescreen' },
                  { value: '1.85:1', label: '1.85:1 Flat' },
                ]}
                onChange={setAspectRatio}
              />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-mono-tech uppercase text-[var(--text-label)] block">
              Logline
            </span>
            <CustomTextArea
              ariaLabel="Project Logline"
              value={logline}
              rows={2}
              placeholder="One-sentence dramatic premise…"
              onChange={setLogline}
            />
          </div>

          <div className="space-y-1 pt-1 border-t border-[var(--divider-dark)]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono-tech uppercase text-[var(--text-label)] flex items-center gap-1.5">
                <FileText size={11} className="text-[var(--accent-amber)]" />
                <span>Optional Initial Fountain Text (or import FDX/PDF/DOCX on Script page)</span>
              </span>
            </div>
            <CustomTextArea
              ariaLabel="Initial Fountain Script"
              value={initialScript}
              rows={4}
              placeholder="INT. HARBOR DISPATCH - NIGHT&#10;&#10;Rain batters the glass..."
              onChange={setInitialScript}
            />
          </div>
        </div>

        <footer className="h-[42px] px-4 bg-[var(--surface-well)] border-t border-[var(--divider-dark)] flex items-center justify-between">
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
            {canCreate
              ? `Author: ${currentUser.name} (${currentUser.role})`
              : `Role ${currentUser.role} cannot create productions`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canCreate}
              className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Create Production
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
};
