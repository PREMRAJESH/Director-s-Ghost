import React, { useMemo, useState } from 'react';
import {
  FileText,
  Upload,
  CheckCircle2,
  Edit3,
  Eye,
  Film,
  Plus,
  Trash2,
  ArrowUpRight,
  GitCompare,
  Save,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { useBoardController } from '../state/useBoardController';
import { canEditScript } from '../lib/permissions';
import { parseFountainScript } from '../lib/scriptParser';
import {
  commitScriptReviewToProject,
  createReviewDraft,
  type ScriptReviewDraft,
} from '../lib/scriptParser/applyReview';
import { CustomSelect, CustomTextInput } from '../components/ui/NleControls';
import { ScriptImportModal } from '../components/script/ScriptImportModal';
import type { Script, ScriptElement, Shot } from '../types/studio';

export const ScriptPage: React.FC = () => {
  const { activeProject, currentUser, updateDb, navigate, route } = useStudio();
  const { selectShot, setActiveSceneFilter } = useBoardController();

  const routeFocusShotId = route.name === 'project' ? route.focusShotId : undefined;
  const routeFocusShot = activeProject?.shots.find((s) => s.id === routeFocusShotId);

  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    () => routeFocusShot?.sceneId ?? activeProject?.scenes[0]?.id ?? ''
  );
  const [selectedShotId, setSelectedShotId] = useState<string>(
    () => routeFocusShot?.id ?? activeProject?.shots[0]?.id ?? ''
  );
  const [editMode, setEditMode] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [newCastName, setNewCastName] = useState('');
  const [newPropName, setNewPropName] = useState('');
  const [sourceDraft, setSourceDraft] = useState<string | null>(null);
  const [sourceVersionLabel, setSourceVersionLabel] = useState('');

  const canEdit = canEditScript(currentUser.role);

  const scenes = useMemo(() => activeProject?.scenes ?? [], [activeProject?.scenes]);
  const shots = useMemo(() => activeProject?.shots ?? [], [activeProject?.shots]);
  const script = activeProject?.script;

  const activeSceneId =
    scenes.find((s) => s.id === selectedSceneId)?.id ??
    routeFocusShot?.sceneId ??
    scenes[0]?.id ??
    '';

  const [selectedVersionId, setSelectedVersionId] = useState<string>(
    () => script?.currentVersionId ?? ''
  );

  const displayedVersion =
    script?.versions.find((v) => v.id === selectedVersionId) ??
    script?.versions.find((v) => v.id === script.currentVersionId) ??
    script?.versions[0];

  // Display elements either from current version or live re-parse if inspecting an older immutable version
  const displayedElements = useMemo(() => {
    if (!script) return [];
    if (!displayedVersion || displayedVersion.id === script.currentVersionId) {
      return script.elements;
    }
    const parsedOld = parseFountainScript(displayedVersion.rawText, script.title);
    return parsedOld.elements.map((el) => ({
      id: el.id,
      type: el.type,
      text: el.text,
      sceneId: el.sceneId,
      lineNumber: el.lineNumber,
    }));
  }, [script, displayedVersion]);

  // Resolve scene ownership either by explicit sceneId or by parsed scene line ranges
  const resolvedSceneIdForElement = useMemo(() => {
    const map = new Map<string, string>();
    for (const el of displayedElements) {
      const explicitScene = scenes.find((sc) => sc.id === el.sceneId);
      if (explicitScene) {
        map.set(el.id, explicitScene.id);
        continue;
      }
      const rangeMatch = scenes.find(
        (sc) => el.lineNumber >= sc.scriptStartLine && el.lineNumber <= sc.scriptEndLine
      );
      if (rangeMatch) {
        map.set(el.id, rangeMatch.id);
      }
    }
    return map;
  }, [displayedElements, scenes]);

  const shotMatchesForElement = useMemo(() => {
    const map = new Map<string, Shot[]>();
    if (!script) return map;
    for (const el of displayedElements) {
      const normalized = el.text.toLowerCase().trim();
      if (normalized.length < 4) continue;
      const elSceneId = resolvedSceneIdForElement.get(el.id) ?? el.sceneId;
      const matches = shots.filter((sh) => {
        if (elSceneId && sh.sceneId !== elSceneId) return false;
        const passage = sh.scriptPassage.toLowerCase();
        const dial = sh.dialogue.toLowerCase();
        return (
          passage.includes(normalized.slice(0, Math.min(22, normalized.length))) ||
          normalized.includes(passage.slice(0, Math.min(22, passage.length))) ||
          (dial.length > 4 && dial.includes(normalized))
        );
      });
      if (matches.length > 0) {
        map.set(el.id, matches);
      }
    }
    return map;
  }, [script, displayedElements, shots, resolvedSceneIdForElement]);

  if (!activeProject || !script) return null;

  const activeSceneShots = shots.filter((s) => s.sceneId === activeSceneId);
  const focusedShot = shots.find((s) => s.id === selectedShotId) ?? activeSceneShots[0] ?? null;

  const nextVersionNumber =
    script.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

  const updateScriptField = (updater: (s: Script) => Script) => {
    if (!canEdit) return;
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id ? { ...p, script: updater(p.script) } : p
      ),
    }));
  };

  const toggleConfirmScript = () => {
    updateScriptField((s) => ({ ...s, confirmed: !s.confirmed }));
  };

  const handleConfirmImport = (draft: ScriptReviewDraft) => {
    if (!canEdit) return;
    const now = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? commitScriptReviewToProject(p, draft, currentUser.id, now)
          : p
      ),
    }));
    setSelectedVersionId('');
    setSourceDraft(null);
  };

  const commitSourceEditAsNewVersion = () => {
    if (!canEdit || sourceDraft === null) return;
    const parsed = parseFountainScript(sourceDraft, script.title);
    const label =
      sourceVersionLabel.trim() || `Source Edit v${nextVersionNumber}`;
    const draft = createReviewDraft(parsed, label);
    handleConfirmImport(draft);
    setSourceVersionLabel('');
    setEditMode(false);
  };

  const addDetectedCast = () => {
    const clean = newCastName.trim().toUpperCase();
    if (!clean || !canEdit || script.detectedCast.includes(clean)) return;
    updateScriptField((s) => ({
      ...s,
      detectedCast: [...s.detectedCast, clean],
    }));
    setNewCastName('');
  };

  const removeDetectedCast = (name: string) => {
    updateScriptField((s) => ({
      ...s,
      detectedCast: s.detectedCast.filter((c) => c !== name),
    }));
  };

  const addDetectedProp = () => {
    const clean = newPropName.trim().toUpperCase();
    if (!clean || !canEdit || script.detectedProps.includes(clean)) return;
    updateScriptField((s) => ({
      ...s,
      detectedProps: [...s.detectedProps, clean],
    }));
    setNewPropName('');
  };

  const removeDetectedProp = (name: string) => {
    updateScriptField((s) => ({
      ...s,
      detectedProps: s.detectedProps.filter((p) => p !== name),
    }));
  };

  const openShotOnBoard = (shot: Shot) => {
    setActiveSceneFilter('all');
    selectShot(shot.id, true);
    navigate({ name: 'project', projectId: activeProject.id, stage: 'board' });
  };

  const renderElement = (el: ScriptElement) => {
    const elSceneId = resolvedSceneIdForElement.get(el.id) ?? el.sceneId;
    const linkedShots = shotMatchesForElement.get(el.id) ?? [];
    const hasLinks = linkedShots.length > 0;
    const isSelectedShotLinked =
      focusedShot !== null && linkedShots.some((s) => s.id === focusedShot.id);
    const isInActiveScene = elSceneId === activeSceneId;

    const baseHighlight = isSelectedShotLinked
      ? 'border-l-2 border-[var(--accent-amber)] bg-[var(--accent-amber-dim)] pl-3 -ml-3'
      : hasLinks
        ? 'border-l-2 border-[var(--divider-light)] hover:border-[var(--accent-amber)] hover:bg-[var(--surface-header)]/50 pl-3 -ml-3 cursor-pointer'
        : isInActiveScene
          ? 'border-l border-[var(--divider-dark)] pl-3 -ml-3'
          : '';

    const handleClick = () => {
      if (elSceneId) setSelectedSceneId(elSceneId);
      if (linkedShots[0]) setSelectedShotId(linkedShots[0].id);
    };

    return (
      <div
        key={el.id}
        onClick={handleClick}
        className={`relative py-1 transition-colors rounded-r-[2px] ${baseHighlight}`}
      >
        {el.type === 'scene_heading' && (
          <div className="pt-4 pb-1 flex items-baseline justify-between gap-3 border-b border-[var(--divider-dark)]">
            <span className="font-mono-tech text-[13px] font-bold uppercase tracking-wide text-[var(--accent-amber-strong)]">
              {el.text}
            </span>
            {elSceneId && (
              <span className="font-mono-tech text-[10px] text-[var(--text-muted)] shrink-0">
                {`${shots.filter((s) => s.sceneId === elSceneId).length} SHOTS · LN ${el.lineNumber}`}
              </span>
            )}
          </div>
        )}

        {el.type === 'action' && (
          <p className="font-mono-tech text-[12.5px] leading-relaxed text-[var(--text-primary)] selectable-text">
            {el.text}
          </p>
        )}

        {el.type === 'character' && (
          <div className="pt-2 pl-[36%] font-mono-tech text-[12.5px] font-bold uppercase tracking-wider text-[var(--text-primary)]">
            {el.text}
          </div>
        )}

        {el.type === 'parenthetical' && (
          <div className="pl-[30%] pr-[20%] font-mono-tech text-[12px] italic text-[var(--text-label)]">
            {el.text}
          </div>
        )}

        {el.type === 'dialogue' && (
          <div className="pl-[22%] pr-[18%] font-mono-tech text-[12.5px] leading-relaxed text-[var(--text-primary)] selectable-text">
            {el.text}
          </div>
        )}

        {el.type === 'transition' && (
          <div className="text-right font-mono-tech text-[12px] font-semibold uppercase text-[var(--text-label)]">
            {el.text}
          </div>
        )}

        {el.type === 'note' && (
          <div className="font-mono-tech text-[11px] text-[var(--text-muted)]">{el.text}</div>
        )}

        {hasLinks && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {linkedShots.map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openShotOnBoard(sh);
                }}
                className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[10px] text-[var(--accent-amber)] inline-flex items-center gap-1 cursor-pointer"
                title={`Jump to Shot ${sh.shotCode} on Board`}
              >
                <Film size={10} />
                <span>{sh.shotCode}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Sub-Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <FileText size={14} className="text-[var(--accent-amber)] shrink-0" />
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            {`Script · ${script.title}`}
          </span>
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-label)] uppercase">
            {`${script.format} · ${script.pageCount} PP`}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-[2px] border font-mono-tech text-[10px] ${
              script.confirmed
                ? 'bg-[var(--status-approved-dim)] border-[rgba(89,179,110,0.45)] text-[var(--status-approved)]'
                : 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
            }`}
          >
            {script.confirmed ? 'CONFIRMED' : 'AWAITING CONFIRM'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="w-[180px]">
            <CustomSelect<string>
              ariaLabel="Script Draft Version"
              compact
              value={displayedVersion?.id ?? ''}
              options={script.versions.map((v) => ({
                value: v.id,
                label: `v${v.versionNumber} · ${v.label}`,
              }))}
              onChange={setSelectedVersionId}
            />
          </div>

          <button
            type="button"
            onClick={() =>
              navigate({ name: 'project', projectId: activeProject.id, stage: 'overview' })
            }
            title="Compare draft versions in Project Overview"
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-label)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
          >
            <GitCompare size={12} />
            <span>Diff</span>
          </button>

          <div className="flex items-center bg-[var(--surface-well)] border border-[var(--divider-dark)] rounded-[var(--radius-sm)] p-0.5">
            <button
              type="button"
              onClick={() => setEditMode(false)}
              className={`h-[20px] px-2 rounded-[2px] flex items-center gap-1 text-[11px] cursor-pointer ${
                !editMode
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Eye size={12} />
              <span>Formatted</span>
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                if (sourceDraft === null) {
                  setSourceDraft(script.rawText);
                }
                setEditMode(true);
              }}
              className={`h-[20px] px-2 rounded-[2px] flex items-center gap-1 text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                editMode
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Edit3 size={12} />
              <span>Fountain Source</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!canEdit}
            onClick={toggleConfirmScript}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CheckCircle2 size={13} className={script.confirmed ? 'text-[var(--status-approved)]' : ''} />
            <span>{script.confirmed ? 'Confirmed' : 'Confirm Script'}</span>
          </button>

          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setImportOpen(true)}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] flex items-center gap-1.5 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Upload size={13} />
            <span>Import…</span>
          </button>
        </div>
      </div>

      {/* Three-Pane Screenplay Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left: Scene Breakdown Rail */}
        <aside className="w-[244px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col min-h-0">
          <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              {`Scenes (${scenes.length})`}
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
              {`${shots.length} SHOTS`}
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
            {scenes.map((scene) => {
              const scShots = shots.filter((s) => s.sceneId === scene.id);
              const active = scene.id === activeSceneId;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => {
                    setSelectedSceneId(scene.id);
                    if (scShots[0]) setSelectedShotId(scShots[0].id);
                  }}
                  className={`w-full p-2 rounded-[var(--radius-sm)] border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                      : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px]">
                    <span className="font-semibold text-[var(--accent-amber)]">
                      {`SC ${scene.sceneNumber} · ${scene.interiorExterior}`}
                    </span>
                    <span className="text-[10px] text-[var(--text-label)]">
                      {`${scShots.length} SHOTS`}
                    </span>
                  </div>
                  <div className="text-[12px] font-medium text-[var(--text-primary)] truncate mt-0.5">
                    {scene.locationName}
                  </div>
                  <div className="font-mono-tech text-[10px] text-[var(--text-muted)] mt-0.5 flex items-center justify-between">
                    <span>{scene.timeOfDay}</span>
                    <span>
                      {`LN ${scene.scriptStartLine}–${scene.scriptEndLine}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center: Screenplay Viewer / Editor */}
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-5 flex justify-center">
          <div className="w-full max-w-[740px] h-fit bg-[#19191d] border border-[var(--divider-light)] rounded-[var(--radius-sm)] shadow-xl px-10 py-8 space-y-1">
            {displayedVersion && (
              <div className="pb-3 mb-4 border-b border-[var(--divider-dark)] flex items-center justify-between font-mono-tech text-[10px] text-[var(--text-muted)]">
                <span>
                  {`DRAFT v${displayedVersion.versionNumber}: ${displayedVersion.label.toUpperCase()}`}
                </span>
                <span>{displayedVersion.summary}</span>
              </div>
            )}

            {editMode ? (
              <div className="space-y-3">
                <textarea
                  aria-label="Fountain Script Source Editor"
                  value={sourceDraft ?? script.rawText}
                  onChange={(e) => setSourceDraft(e.target.value)}
                  rows={26}
                  className="w-full p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[12.5px] leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-amber)] selectable-text"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <span>
                    Past drafts remain immutable. Saving creates a new re-parsed ScriptVersion.
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="w-44">
                      <CustomTextInput
                        ariaLabel="New Draft Version Label"
                        value={sourceVersionLabel}
                        placeholder={`Source Edit v${nextVersionNumber}`}
                        onChange={setSourceVersionLabel}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={commitSourceEditAsNewVersion}
                      disabled={!canEdit || (sourceDraft ?? '').trim().length === 0}
                      className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1.5 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-40"
                    >
                      <Save size={12} />
                      <span>{`Re-parse & Save v${nextVersionNumber}`}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                {displayedElements.length > 0 ? (
                  displayedElements.map(renderElement)
                ) : (
                  <pre className="font-mono-tech text-[12.5px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap selectable-text">
                    {displayedVersion?.rawText ?? script.rawText}
                  </pre>
                )}
              </div>
            )}
          </div>
        </main>

        {/* Right: Detected Elements & Passage-to-Shot Inspector */}
        <aside className="w-[310px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0">
          <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Breakdown &amp; Elements
            </span>
            <button
              type="button"
              onClick={() =>
                navigate({
                  name: 'project',
                  projectId: activeProject.id,
                  stage: 'desk',
                })
              }
              className="px-1.5 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[10px] text-[var(--accent-amber-strong)] hover:bg-[var(--accent-amber)] hover:text-[#111113] cursor-pointer"
            >
              Director&apos;s Desk →
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
            {/* Active Passage / Shot Link */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
                  {`Linked Shots (Sc ${scenes.find((s) => s.id === activeSceneId)?.sceneNumber ?? '—'})`}
                </span>
                <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  {activeSceneShots.length}
                </span>
              </div>

              {activeSceneShots.length === 0 ? (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-muted)]">
                  No storyboard shots planned for this scene yet. Open Director&apos;s Desk or Board to block coverage.
                </div>
              ) : (
                <div className="space-y-1">
                  {activeSceneShots.map((sh) => {
                    const active = focusedShot?.id === sh.id;
                    return (
                      <div
                        key={sh.id}
                        onClick={() => setSelectedShotId(sh.id)}
                        className={`p-2 rounded-[var(--radius-sm)] border cursor-pointer ${
                          active
                            ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                            : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px]">
                          <span className="font-semibold text-[var(--accent-amber)]">
                            {`${sh.shotCode} · ${sh.type} · ${sh.lens}`}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openShotOnBoard(sh);
                            }}
                            className="text-[10px] text-[var(--text-label)] hover:text-[var(--text-primary)] inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <span>Board</span>
                            <ArrowUpRight size={11} />
                          </button>
                        </div>
                        <p className="text-[11px] text-[var(--text-primary)] line-clamp-2 mt-0.5">
                          {sh.scriptPassage}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Detected Cast */}
            <div className="pt-3 border-t border-[var(--divider-dark)] space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                {`Detected Cast (${script.detectedCast.length})`}
              </span>
              <div className="space-y-1">
                {script.detectedCast.map((cast) => (
                  <div
                    key={cast}
                    className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] flex items-center justify-between text-[11px] font-mono-tech"
                  >
                    <span className="text-[var(--text-primary)]">{cast}</span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => removeDetectedCast(cast)}
                        aria-label={`Remove cast ${cast}`}
                        className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {canEdit && (
                <div className="flex gap-1.5">
                  <CustomTextInput
                    ariaLabel="Add detected cast name"
                    value={newCastName}
                    placeholder="Add character…"
                    onChange={setNewCastName}
                  />
                  <button
                    type="button"
                    onClick={addDetectedCast}
                    aria-label="Add Cast"
                    className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              )}
            </div>

            {/* Detected Locations */}
            <div className="pt-3 border-t border-[var(--divider-dark)] space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                {`Detected Locations (${script.detectedLocations.length})`}
              </span>
              {script.detectedLocations.map((loc) => (
                <div
                  key={loc}
                  className="px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] font-mono-tech text-[11px] text-[var(--text-primary)]"
                >
                  {loc}
                </div>
              ))}
            </div>

            {/* Detected Props */}
            <div className="pt-3 border-t border-[var(--divider-dark)] space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                {`Detected Props (${script.detectedProps.length})`}
              </span>
              <div className="space-y-1">
                {script.detectedProps.map((prop) => (
                  <div
                    key={prop}
                    className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] flex items-center justify-between text-[11px] font-mono-tech"
                  >
                    <span className="text-[var(--text-primary)]">{prop}</span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => removeDetectedProp(prop)}
                        aria-label={`Remove prop ${prop}`}
                        className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {canEdit && (
                <div className="flex gap-1.5">
                  <CustomTextInput
                    ariaLabel="Add detected prop name"
                    value={newPropName}
                    placeholder="Add prop…"
                    onChange={setNewPropName}
                  />
                  <button
                    type="button"
                    onClick={addDetectedProp}
                    aria-label="Add Prop"
                    className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      <ScriptImportModal
        open={importOpen}
        defaultTitle={script.title}
        nextVersionNumber={nextVersionNumber}
        onClose={() => setImportOpen(false)}
        onConfirm={handleConfirmImport}
      />
    </div>
  );
};
