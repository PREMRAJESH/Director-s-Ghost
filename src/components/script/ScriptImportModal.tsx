import React, { useRef, useState } from 'react';
import {
  Upload,
  X,
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  Scissors,
  Trash2,
  Plus,
  FileText,
  ArrowLeft,
} from 'lucide-react';
import {
  parseScriptFile,
  parseScriptText,
  type ScriptImportFormat,
} from '../../lib/scriptParser';
import {
  createReviewDraft,
  mergeCharactersInDraft,
  mergeSceneWithNext,
  renameCharacterInDraft,
  splitSceneAtLine,
  type ScriptReviewDraft,
} from '../../lib/scriptParser/applyReview';
import { CustomSelect, CustomTextInput } from '../ui/NleControls';
import type { Scene } from '../../types/studio';

interface ScriptImportModalProps {
  open: boolean;
  defaultTitle: string;
  nextVersionNumber: number;
  onClose: () => void;
  onConfirm: (draft: ScriptReviewDraft) => void;
}

const FORMAT_OPTIONS: Array<{ id: ScriptImportFormat; label: string; ext: string }> = [
  { id: 'fountain', label: 'Fountain (.fountain)', ext: '.fountain' },
  { id: 'fdx', label: 'Final Draft (.fdx)', ext: '.fdx' },
  { id: 'txt', label: 'Plain Text (.txt)', ext: '.txt' },
  { id: 'pdf', label: 'PDF Script (.pdf)', ext: '.pdf' },
  { id: 'docx', label: 'Word Document (.docx)', ext: '.docx' },
];

export const ScriptImportModal: React.FC<ScriptImportModalProps> = ({
  open,
  defaultTitle,
  nextVersionNumber,
  onClose,
  onConfirm,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<'source' | 'review'>('source');
  const [importFormat, setImportFormat] = useState<ScriptImportFormat>('fountain');
  const [versionLabel, setVersionLabel] = useState(`Draft v${nextVersionNumber} Import`);
  const [pasteText, setPasteText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState<ScriptReviewDraft | null>(null);
  const [renameInputs, setRenameInputs] = useState<Record<string, string>>({});
  const [mergeTargets, setMergeTargets] = useState<Record<string, string>>({});
  const [splitSelections, setSplitSelections] = useState<Record<string, number>>({});
  const [newPropText, setNewPropText] = useState('');

  if (!open) return null;

  const resetAndClose = () => {
    setStep('source');
    setErrorMsg(null);
    setDraft(null);
    setSelectedFileName(null);
    onClose();
  };

  const handleFileParse = async (file: File) => {
    setErrorMsg(null);
    setIsParsing(true);
    setSelectedFileName(file.name);
    try {
      const parsed = await parseScriptFile(file);
      const rev = createReviewDraft(
        parsed,
        versionLabel.trim() || `v${nextVersionNumber} (${file.name})`
      );
      setDraft(rev);
      setStep('review');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Failed to parse "${file.name}".`
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handlePasteParse = () => {
    setErrorMsg(null);
    if (importFormat === 'pdf' || importFormat === 'docx') {
      setErrorMsg(
        `${importFormat.toUpperCase()} is a binary document format. Drop or select a .${importFormat} file above.`
      );
      return;
    }
    try {
      const parsed = parseScriptText(pasteText, importFormat, defaultTitle);
      const rev = createReviewDraft(
        parsed,
        versionLabel.trim() || `Draft v${nextVersionNumber}`
      );
      setDraft(rev);
      setStep('review');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to parse pasted script.');
    }
  };

  const updateSceneAt = (
    idx: number,
    patch: Partial<ScriptReviewDraft['scenes'][number]>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        scenes: prev.scenes.map((sc, i) => (i === idx ? { ...sc, ...patch } : sc)),
      };
    });
  };

  const addDraftProp = () => {
    const clean = newPropText.trim().toUpperCase();
    if (!clean || !draft) return;
    if (!draft.props.includes(clean)) {
      setDraft({ ...draft, props: [...draft.props, clean] });
    }
    setNewPropText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={resetAndClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import Script"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] bg-[var(--surface-panel)] border border-[var(--border-bold)] rounded-[var(--radius-lg)] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <header className="h-[36px] shrink-0 px-3 panel-header-bar flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText size={14} className="text-[var(--accent-amber)]" />
            <span className="text-[12px] font-semibold text-[var(--text-primary)]">
              {step === 'source'
                ? 'Import Script — Fountain / FDX / TXT / PDF / DOCX'
                : `Review Detected Scenes & Cast (${draft?.parsed.format.toUpperCase()})`}
            </span>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close Import Dialog"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </header>

        {/* STEP 1: Source File or Paste */}
        {step === 'source' && (
          <div className="p-4 space-y-3 overflow-y-auto text-[12px]">
            {errorMsg && (
              <div
                role="alert"
                className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[var(--status-failed)] text-[var(--status-failed)] flex items-start gap-2 text-[11px]"
              >
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="font-mono-tech text-[10px] uppercase text-[var(--text-label)] block">
                  New Immutable Draft Label
                </span>
                <CustomTextInput
                  ariaLabel="Script Draft Label"
                  value={versionLabel}
                  placeholder={`Draft v${nextVersionNumber}`}
                  onChange={setVersionLabel}
                />
              </div>
              <div className="space-y-1">
                <span className="font-mono-tech text-[10px] uppercase text-[var(--text-label)] block">
                  Paste Format
                </span>
                <div className="grid grid-cols-5 gap-1">
                  {FORMAT_OPTIONS.map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => {
                        setImportFormat(fmt.id);
                        setErrorMsg(null);
                      }}
                      className={`h-[26px] px-1.5 rounded-[var(--radius-sm)] border font-mono-tech text-[10px] uppercase cursor-pointer ${
                        importFormat === fmt.id
                          ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber)] text-[var(--accent-amber-strong)] font-semibold'
                          : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {fmt.ext}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* File Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files[0];
                if (dropped) void handleFileParse(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`p-4 rounded-[var(--radius-sm)] border border-dashed text-center space-y-1.5 cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[var(--accent-amber)] bg-[var(--accent-amber-dim)]'
                  : 'border-[var(--divider-light)] bg-[var(--surface-well)] hover:border-[var(--accent-amber)]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".fountain,.spmd,.fdx,.txt,.pdf,.docx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileParse(file);
                  e.target.value = '';
                }}
              />
              <Upload size={18} className="mx-auto text-[var(--accent-amber)]" />
              <div className="text-[12px] font-medium text-[var(--text-primary)]">
                {isParsing
                  ? `Parsing ${selectedFileName ?? 'file'} locally…`
                  : 'Drop a script file here or click to browse'}
              </div>
              <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                Supports .fountain, .fdx, .txt, .pdf (text-layer), .docx · Max 5.0 MB · 100% local deterministic parsing
              </div>
            </div>

            <div className="space-y-1">
              <span className="font-mono-tech text-[10px] uppercase text-[var(--text-label)] block">
                Or Paste Screenplay Text ({importFormat.toUpperCase()})
              </span>
              <textarea
                rows={8}
                aria-label="Paste Screenplay Text"
                placeholder="INT. ABANDONED LIGHTHOUSE - DUSK&#10;&#10;VERA enters..."
                value={pasteText}
                onChange={(e) => {
                  setPasteText(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="w-full p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-amber)] selectable-text"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--divider-dark)]">
              <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                Original source text is preserved byte-for-byte in an immutable ScriptVersion.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isParsing || pasteText.trim().length === 0}
                  onClick={handlePasteParse}
                  className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Parse &amp; Review…
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Review Detected Scenes & Cast */}
        {step === 'review' && draft && (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-[11px]">
              {/* Rule-based Warnings */}
              {draft.parsed.warnings.length > 0 && (
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] space-y-1">
                  <div className="font-mono-tech text-[10px] font-semibold uppercase text-[var(--accent-amber-strong)] flex items-center gap-1.5">
                    <AlertTriangle size={12} />
                    <span>{`Rule-Based Structure Warnings (${draft.parsed.warnings.length})`}</span>
                  </div>
                  <ul className="space-y-0.5 text-[11px] text-[var(--text-primary)]">
                    {draft.parsed.warnings.map((w) => (
                      <li key={w.id}>• {w.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Detected Scenes Editable Table */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
                    {`Detected Scenes (${draft.scenes.length}) · ${draft.parsed.pageCount} Pages`}
                  </span>
                  <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    Edits update scene structure only; original raw text stays untouched.
                  </span>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-[var(--divider-dark)] bg-[var(--surface-well)] overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[var(--surface-header)] border-b border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-label)]">
                        <th className="p-2 w-[64px]">SC #</th>
                        <th className="p-2 w-[90px]">I/E</th>
                        <th className="p-2">LOCATION</th>
                        <th className="p-2 w-[110px]">TIME</th>
                        <th className="p-2 w-[82px]">LINES</th>
                        <th className="p-2 w-[170px] text-right">MERGE / SPLIT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {draft.scenes.map((sc, idx) => {
                        const splitMin = sc.scriptStartLine + 1;
                        const splitMax = sc.scriptEndLine;
                        const canSplit = splitMax >= splitMin;
                        const selectedSplit =
                          splitSelections[sc.tempId] ??
                          Math.floor((sc.scriptStartLine + sc.scriptEndLine) / 2);

                        return (
                          <tr
                            key={sc.tempId}
                            className="border-b border-[var(--divider-dark)] align-middle"
                          >
                            <td className="p-1.5">
                              <input
                                type="text"
                                aria-label={`Scene ${idx + 1} Number`}
                                value={sc.sceneNumber}
                                onChange={(e) =>
                                  updateSceneAt(idx, { sceneNumber: e.target.value })
                                }
                                className="w-full h-[24px] px-1.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-dark)] font-mono-tech text-[11px] text-[var(--accent-amber)]"
                              />
                            </td>
                            <td className="p-1.5">
                              <CustomSelect<Scene['interiorExterior']>
                                ariaLabel={`Scene ${sc.sceneNumber} I/E`}
                                compact
                                value={sc.interiorExterior}
                                options={[
                                  { value: 'INT', label: 'INT' },
                                  { value: 'EXT', label: 'EXT' },
                                  { value: 'INT/EXT', label: 'INT/EXT' },
                                ]}
                                onChange={(val) =>
                                  updateSceneAt(idx, {
                                    interiorExterior: val,
                                    slugline: `${val}. ${sc.locationName.toUpperCase()} — ${sc.timeOfDay}`,
                                  })
                                }
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                aria-label={`Scene ${sc.sceneNumber} Location`}
                                value={sc.locationName}
                                onChange={(e) =>
                                  updateSceneAt(idx, {
                                    locationName: e.target.value,
                                    slugline: `${sc.interiorExterior}. ${e.target.value.toUpperCase()} — ${sc.timeOfDay}`,
                                  })
                                }
                                className="w-full h-[24px] px-2 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-primary)]"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                aria-label={`Scene ${sc.sceneNumber} Time`}
                                value={sc.timeOfDay}
                                onChange={(e) =>
                                  updateSceneAt(idx, {
                                    timeOfDay: e.target.value.toUpperCase(),
                                    slugline: `${sc.interiorExterior}. ${sc.locationName.toUpperCase()} — ${e.target.value.toUpperCase()}`,
                                  })
                                }
                                className="w-full h-[24px] px-2 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-primary)]"
                              />
                            </td>
                            <td className="p-1.5 font-mono-tech text-[10px] text-[var(--text-muted)]">
                              {`${sc.scriptStartLine}–${sc.scriptEndLine}`}
                            </td>
                            <td className="p-1.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                {idx < draft.scenes.length - 1 && (
                                  <button
                                    type="button"
                                    title="Merge with next scene"
                                    onClick={() =>
                                      setDraft({
                                        ...draft,
                                        scenes: mergeSceneWithNext(draft.scenes, idx),
                                      })
                                    }
                                    className="h-[22px] px-1.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[10px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <GitMerge size={10} />
                                    <span>Merge</span>
                                  </button>
                                )}
                                {canSplit && (
                                  <div className="inline-flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={splitMin}
                                      max={splitMax}
                                      aria-label={`Split line for Scene ${sc.sceneNumber}`}
                                      value={selectedSplit}
                                      onChange={(e) =>
                                        setSplitSelections({
                                          ...splitSelections,
                                          [sc.tempId]: Number(e.target.value),
                                        })
                                      }
                                      className="w-11 h-[22px] px-1 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-dark)] font-mono-tech text-[10px]"
                                    />
                                    <button
                                      type="button"
                                      title="Split scene at line number"
                                      onClick={() =>
                                        setDraft({
                                          ...draft,
                                          scenes: splitSceneAtLine(
                                            draft.scenes,
                                            idx,
                                            selectedSplit
                                          ),
                                        })
                                      }
                                      className="h-[22px] px-1.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[10px] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Scissors size={10} />
                                      <span>Split</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Editable Cast + Props */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Cast */}
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                    {`Detected Cast (${draft.cast.length}) — Rename or Merge`}
                  </span>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {draft.cast.map((charName) => {
                      const renameVal = renameInputs[charName] ?? charName;
                      const otherTargets = draft.cast.filter((c) => c !== charName);
                      const mergeTarget = mergeTargets[charName] ?? otherTargets[0] ?? '';

                      return (
                        <div
                          key={charName}
                          className="p-1.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-dark)] flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            aria-label={`Rename character ${charName}`}
                            value={renameVal}
                            onChange={(e) =>
                              setRenameInputs({
                                ...renameInputs,
                                [charName]: e.target.value,
                              })
                            }
                            onBlur={() => {
                              if (renameVal.trim() && renameVal.trim().toUpperCase() !== charName) {
                                setDraft(renameCharacterInDraft(draft, charName, renameVal));
                              }
                            }}
                            className="flex-1 min-w-0 h-[22px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] font-mono-tech text-[11px] text-[var(--text-primary)]"
                          />
                          {otherTargets.length > 0 && (
                            <div className="flex items-center gap-1">
                              <select
                                aria-label={`Merge ${charName} into`}
                                value={mergeTarget}
                                onChange={(e) =>
                                  setMergeTargets({
                                    ...mergeTargets,
                                    [charName]: e.target.value,
                                  })
                                }
                                className="h-[22px] px-1 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-label)]"
                              >
                                {otherTargets.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                title={`Merge ${charName} into ${mergeTarget}`}
                                onClick={() =>
                                  setDraft(
                                    mergeCharactersInDraft(draft, charName, mergeTarget)
                                  )
                                }
                                className="h-[22px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[10px] cursor-pointer"
                              >
                                Merge
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove detected character ${charName}`}
                            onClick={() =>
                              setDraft({
                                ...draft,
                                cast: draft.cast.filter((c) => c !== charName),
                              })
                            }
                            className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer px-1"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Props */}
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                    {`Detected Props (${draft.props.length})`}
                  </span>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {draft.props.map((pr) => (
                      <span
                        key={pr}
                        className="px-2 py-0.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-primary)] inline-flex items-center gap-1.5"
                      >
                        <span>{pr}</span>
                        <button
                          type="button"
                          aria-label={`Remove prop ${pr}`}
                          onClick={() =>
                            setDraft({
                              ...draft,
                              props: draft.props.filter((p) => p !== pr),
                            })
                          }
                          className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <CustomTextInput
                      ariaLabel="Add Prop Tag"
                      value={newPropText}
                      placeholder="Add prop callout…"
                      onChange={setNewPropText}
                    />
                    <button
                      type="button"
                      onClick={addDraftProp}
                      aria-label="Add Prop Tag Button"
                      className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-primary)] cursor-pointer"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <footer className="h-[44px] shrink-0 px-4 bg-[var(--surface-well)] border-t border-[var(--divider-dark)] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('source')}
                className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft size={12} />
                <span>Back to Source</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onConfirm(draft);
                    resetAndClose();
                  }}
                  className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1.5 hover:bg-[var(--accent-amber-strong)] cursor-pointer"
                >
                  <CheckCircle2 size={13} />
                  <span>{`Confirm & Save Draft v${nextVersionNumber}`}</span>
                </button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
};
