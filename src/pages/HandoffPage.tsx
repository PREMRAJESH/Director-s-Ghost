import React, { useMemo, useRef, useState } from 'react';
import {
  PackageCheck,
  FileText,
  Table2,
  ClipboardList,
  Lock,
  Download,
  Upload,
  Printer,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  GitCompare,
  X,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { canExport } from '../lib/permissions';
import { CinemaFrame } from '../components/ui/CinemaFrame';
import { CustomSelect, CustomToggle } from '../components/ui/NleControls';
import {
  buildApprovedSnapshotBundle,
  buildCrewOneSheetModels,
  buildShotExportRows,
  buildShotSignaturesMap,
  computeContentHash,
  computeExportStaleness,
  parseImportedSnapshotJson,
  selectShotsForExport,
} from '../lib/handoff/exportModel';
import {
  generateShotListCsv,
  generateWorkbookXlsx,
} from '../lib/handoff/csvXlsxExport';
import {
  detectUnsupportedPdfScripts,
  generateCrewOneSheetPdf,
  generateShotListPdf,
  generateStoryboardPdf,
  type PdfOrientation,
  type PdfPaperFormat,
  type ShotListGrouping,
  type StoryboardPreset,
} from '../lib/handoff/pdfExport';
import {
  appendAuditEntries,
  buildAuditEntry,
} from '../lib/collaboration/auditAndMembers';
import type {
  ExportRecord,
  ExportScope,
  ImportedSnapshot,
  Project,
} from '../types/studio';

type HandoffFormat =
  | 'storyboard_pdf'
  | 'shotlist_pdf'
  | 'shotlist_csv'
  | 'shotlist_xlsx'
  | 'crew_onesheet'
  | 'approved_snapshot';

const EXPORT_FORMATS: Array<{
  kind: HandoffFormat;
  label: string;
  ext: string;
  detail: string;
}> = [
  {
    kind: 'storyboard_pdf',
    label: 'Storyboard Contact Sheet (PDF)',
    ext: '.pdf',
    detail: '2 / 4 / 6 frames per page, cover sheet, captions & optional DEMO watermark.',
  },
  {
    kind: 'shotlist_pdf',
    label: 'Shot List Package (PDF)',
    ext: '.pdf',
    detail: 'Production table with repeating headers grouped by Scene or Location.',
  },
  {
    kind: 'shotlist_csv',
    label: 'Shot List Spreadsheet (CSV)',
    ext: '.csv',
    detail: 'UTF-8 BOM RFC-4180 CSV with full cast, props, location & timing.',
  },
  {
    kind: 'shotlist_xlsx',
    label: 'Shot List Workbook (XLSX)',
    ext: '.xlsx',
    detail: '5-sheet Excel workbook (Shot List, Scene Summary, Cast, Props, Locations) with frozen headers & status color fills.',
  },
  {
    kind: 'crew_onesheet',
    label: 'Crew Production One-Sheet',
    ext: '.pdf',
    detail: 'Single-page per scene crew brief with key shots, continuity & flags (PDF + Print).',
  },
  {
    kind: 'approved_snapshot',
    label: 'Approved-Only Frozen Snapshot',
    ext: '.json',
    detail: 'Canonical JSON bundle with content hash; import back for read-only compare.',
  },
];

function triggerBinaryDownload(
  filename: string,
  data: Uint8Array | string,
  mime: string
): void {
  try {
    const part: BlobPart =
      typeof data === 'string'
        ? data
        : (data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
    const blob = new Blob([part], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // Safe fallback in headless test environments
  }
}

export const HandoffPage: React.FC = () => {
  const { db, activeProject, currentUser, updateDb } = useStudio();
  const [selectedKind, setSelectedKind] = useState<HandoffFormat>('storyboard_pdf');

  // Scope controls
  const [scope, setScope] = useState<ExportScope>('whole_project');
  const [scopeSceneId, setScopeSceneId] = useState<string>('');
  const [selectedShotIds, setSelectedShotIds] = useState<string[]>([]);
  const [approvedOnly, setApprovedOnly] = useState(false);

  // Format options
  const [framesPerPage, setFramesPerPage] = useState<StoryboardPreset>(4);
  const [paper, setPaper] = useState<PdfPaperFormat>('letter');
  const [orientation, setOrientation] = useState<PdfOrientation>('landscape');
  const [includeCover, setIncludeCover] = useState(true);
  const [watermarkDemo, setWatermarkDemo] = useState(true);
  const [shotListGrouping, setShotListGrouping] = useState<ShotListGrouping>('by_scene');

  // Execution state
  const [busy, setBusy] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const cancelRef = useRef(false);

  // Snapshot compare state
  const snapshotInputRef = useRef<HTMLInputElement | null>(null);
  const [activeCompareSnapshotId, setActiveCompareSnapshotId] = useState<string | null>(null);

  const effectiveSceneId = useMemo(() => {
    if (!activeProject) return '';
    if (scopeSceneId && activeProject.scenes.some((s) => s.id === scopeSceneId)) {
      return scopeSceneId;
    }
    return activeProject.scenes[0]?.id ?? '';
  }, [activeProject, scopeSceneId]);

  if (!activeProject || !db) return null;

  const isRoleFullExport = canExport(currentUser.role);
  const currentMeta = EXPORT_FORMATS.find((f) => f.kind === selectedKind) ?? EXPORT_FORMATS[0]!;
  const effectiveApprovedToggle =
    !isRoleFullExport || approvedOnly || selectedKind === 'approved_snapshot' || scope === 'approved_only';

  const selection = selectShotsForExport(activeProject, {
    scope: selectedKind === 'approved_snapshot' ? 'approved_only' : scope,
    sceneId: effectiveSceneId,
    selectedShotIds,
    approvedOnly: effectiveApprovedToggle,
    role: currentUser.role,
  });

  const includedShots = selection.shots;
  const exportRows = buildShotExportRows(activeProject, includedShots);
  const crewSheets = buildCrewOneSheetModels(activeProject, includedShots);
  const isPdfSelected =
    selectedKind === 'storyboard_pdf' ||
    selectedKind === 'shotlist_pdf' ||
    selectedKind === 'crew_onesheet';
  const pdfScriptDiagnostic = detectUnsupportedPdfScripts(activeProject, includedShots);
  const importedSnapshots = activeProject.importedSnapshots ?? [];
  const activeCompareSnapshot =
    importedSnapshots.find((s) => s.id === activeCompareSnapshotId) ?? null;

  const getMemberName = (memberId: string) =>
    db.workspace.members.find((m) => m.id === memberId)?.name ?? memberId;

  const toggleSelectionShot = (shotId: string) => {
    setSelectedShotIds((prev) =>
      prev.includes(shotId) ? prev.filter((id) => id !== shotId) : [...prev, shotId]
    );
  };

  const generatePayloadForFormat = async (
    proj: Project,
    shotsToExport: typeof includedShots,
    kind: HandoffFormat
  ): Promise<{ bytes: Uint8Array | string; mime: string; contentHash: string }> => {
    if (kind === 'shotlist_csv') {
      const csv = generateShotListCsv(proj, shotsToExport, true);
      return {
        bytes: csv,
        mime: 'text/csv;charset=utf-8',
        contentHash: computeContentHash(csv),
      };
    }

    if (kind === 'shotlist_xlsx') {
      const xlsx = await generateWorkbookXlsx(proj, shotsToExport, {
        onProgress: setProgressPct,
        isCancelled: () => cancelRef.current,
      });
      return {
        bytes: xlsx,
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        contentHash: computeContentHash(
          JSON.stringify(buildShotExportRows(proj, shotsToExport))
        ),
      };
    }

    if (kind === 'approved_snapshot') {
      const { jsonText, bundle } = buildApprovedSnapshotBundle(proj, shotsToExport);
      return {
        bytes: jsonText,
        mime: 'application/json;charset=utf-8',
        contentHash: bundle.contentHash,
      };
    }

    if (kind === 'storyboard_pdf') {
      const pdfBytes = await generateStoryboardPdf(proj, shotsToExport, {
        framesPerPage,
        paper,
        orientation,
        includeCoverPage: includeCover,
        watermarkDemo,
        onProgress: setProgressPct,
        isCancelled: () => cancelRef.current,
      });
      return {
        bytes: pdfBytes,
        mime: 'application/pdf',
        contentHash: computeContentHash(
          `${framesPerPage}|${paper}|${orientation}|${JSON.stringify(
            buildShotExportRows(proj, shotsToExport)
          )}`
        ),
      };
    }

    if (kind === 'shotlist_pdf') {
      const pdfBytes = await generateShotListPdf(proj, shotsToExport, {
        paper,
        orientation,
        grouping: shotListGrouping,
        watermarkDemo,
        onProgress: setProgressPct,
        isCancelled: () => cancelRef.current,
      });
      return {
        bytes: pdfBytes,
        mime: 'application/pdf',
        contentHash: computeContentHash(
          `${shotListGrouping}|${paper}|${orientation}|${JSON.stringify(
            buildShotExportRows(proj, shotsToExport)
          )}`
        ),
      };
    }

    const oneSheetBytes = await generateCrewOneSheetPdf(proj, shotsToExport, {
      paper,
      watermarkDemo,
      onProgress: setProgressPct,
      isCancelled: () => cancelRef.current,
    });
    return {
      bytes: oneSheetBytes,
      mime: 'application/pdf',
      contentHash: computeContentHash(
        `onesheet|${paper}|${JSON.stringify(buildCrewOneSheetModels(proj, shotsToExport))}`
      ),
    };
  };

  const handleRunExport = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    if (selection.rbacError) {
      setErrorMsg(selection.rbacError);
      return;
    }
    if (includedShots.length === 0) {
      setErrorMsg('No shots match the active scope/approval filter.');
      return;
    }

    setBusy(true);
    setProgressPct(4);
    cancelRef.current = false;

    try {
      const slug = activeProject.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const fileName = `${slug}-rev${activeProject.boardRevision}-${selectedKind}${currentMeta.ext}`;

      const result = await generatePayloadForFormat(activeProject, includedShots, selectedKind);
      triggerBinaryDownload(fileName, result.bytes, result.mime);

      // Persist minimal canonical snapshot so Re-download works faithfully even after Board changes
      const storedSnapshotJson = JSON.stringify({
        projectSnapshot: {
          ...activeProject,
          shots: includedShots,
          exports: [],
          importedSnapshots: [],
        },
        kind: selectedKind,
      });

      const record: ExportRecord = {
        id: `exp-${Date.now().toString(36)}`,
        projectId: activeProject.id,
        kind: selectedKind,
        fileName,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
        shotCount: includedShots.length,
        boardRevision: activeProject.boardRevision,
        scope: selectedKind === 'approved_snapshot' ? 'approved_only' : scope,
        scopeLabel: selection.scopeLabel,
        approvedOnly: selection.effectiveApprovedOnly,
        contentHash: result.contentHash,
        exportedShotIds: includedShots.map((s) => s.id),
        exportedShotSignatures: buildShotSignaturesMap(includedShots),
        snapshotPayload: storedSnapshotJson,
        optionsSummary:
          selectedKind === 'storyboard_pdf'
            ? `${framesPerPage}/pg · ${paper.toUpperCase()} ${orientation}`
            : selectedKind === 'shotlist_pdf'
              ? `${shotListGrouping === 'by_scene' ? 'By Scene' : 'By Location'} · ${paper.toUpperCase()}`
              : selection.scopeLabel,
      };

      updateDb((prev) => {
        let nextDb = {
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === activeProject.id
              ? {
                  ...p,
                  exports: [record, ...p.exports],
                  activities: [
                    {
                      id: `act-${Date.now().toString(36)}`,
                      projectId: activeProject.id,
                      actorId: currentUser.id,
                      action: `exported ${currentMeta.label}`,
                      targetLabel: `${fileName} (${includedShots.length} shots · #${result.contentHash.slice(0, 8)})`,
                      createdAt: new Date().toISOString(),
                    },
                    ...p.activities,
                  ],
                }
              : p
          ),
        };
        const audit = buildAuditEntry({
          db: nextDb,
          projectId: activeProject.id,
          actor: currentUser,
          category: 'export',
          action: `exported ${currentMeta.label}`,
          entityType: 'export',
          entityId: record.id,
          entityLabel: fileName,
          beforeSummary: `Board Rev ${activeProject.boardRevision}`,
          afterSummary: `${includedShots.length} shots · #${result.contentHash.slice(0, 8)}`,
        });
        nextDb = appendAuditEntries(nextDb, [audit]);
        return nextDb;
      });

      setStatusMsg(
        `Exported ${fileName} (${includedShots.length} shots, hash #${result.contentHash.slice(0, 8)}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRedownloadHistory = async (exp: ExportRecord) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (
      exp.kind === 'animatic_edl' ||
      exp.kind === 'animatic_webm'
    ) {
      setStatusMsg('Animatic EDL/WebM files are regenerated from the Animatic Studio page.');
      return;
    }

    setBusy(true);
    setProgressPct(10);
    cancelRef.current = false;

    try {
      let snapshotProject: Project = activeProject;
      let snapshotShots = activeProject.shots;
      if (exp.snapshotPayload) {
        const parsed = JSON.parse(exp.snapshotPayload) as {
          projectSnapshot: Project;
        };
        if (parsed?.projectSnapshot) {
          snapshotProject = parsed.projectSnapshot;
          snapshotShots = parsed.projectSnapshot.shots;
        }
      } else if (exp.exportedShotIds?.length) {
        const idSet = new Set(exp.exportedShotIds);
        snapshotShots = activeProject.shots.filter((s) => idSet.has(s.id));
      }

      const res = await generatePayloadForFormat(
        snapshotProject,
        snapshotShots,
        exp.kind as HandoffFormat
      );
      triggerBinaryDownload(exp.fileName, res.bytes, res.mime);
      setStatusMsg(`Re-downloaded ${exp.fileName} from stored snapshot.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Re-download failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportSnapshotFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const text = await file.text();
      const imported: ImportedSnapshot = parseImportedSnapshotJson(text);
      updateDb((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                importedSnapshots: [imported, ...(p.importedSnapshots ?? [])],
                activities: [
                  {
                    id: `act-${Date.now().toString(36)}`,
                    projectId: activeProject.id,
                    actorId: currentUser.id,
                    action: 'imported read-only snapshot',
                    targetLabel: imported.label,
                    createdAt: new Date().toISOString(),
                  },
                  ...p.activities,
                ],
              }
            : p
        ),
      }));
      setActiveCompareSnapshotId(imported.id);
      setStatusMsg(`Imported read-only snapshot "${imported.label}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not import snapshot JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Sub-Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3 print-hide">
        <div className="flex items-center gap-2.5 min-w-0">
          <PackageCheck size={14} className="text-[var(--accent-amber)] shrink-0" />
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            Handoff &amp; Production Packages — {activeProject.title}
          </span>
          <span className="font-mono-tech text-[10px] text-[var(--text-label)] shrink-0">
            REV {activeProject.boardRevision} · {includedShots.length} SHOTS IN SCOPE
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isRoleFullExport && (
            <span className="px-2 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[9px] text-[var(--accent-amber-strong)]">
              {currentUser.role.toUpperCase()}: APPROVED ONLY
            </span>
          )}

          <button
            type="button"
            onClick={() => snapshotInputRef.current?.click()}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] font-mono-tech text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
          >
            <Upload size={11} />
            <span>Import Snapshot</span>
          </button>
          <input
            ref={snapshotInputRef}
            type="file"
            accept="application/json,.json"
            aria-label="Import Approved Snapshot JSON"
            onChange={(e) => void handleImportSnapshotFile(e)}
            className="hidden"
          />

          {selectedKind === 'crew_onesheet' && (
            <button
              type="button"
              onClick={() => window.print()}
              className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] font-mono-tech text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
            >
              <Printer size={11} />
              <span>Print Sheet</span>
            </button>
          )}

          {busy ? (
            <button
              type="button"
              onClick={() => {
                cancelRef.current = true;
              }}
              className="h-[24px] px-3 rounded-[var(--radius-sm)] bg-[var(--status-failed)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <X size={12} />
              <span>Cancel ({progressPct}%)</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={includedShots.length === 0 || Boolean(selection.rbacError)}
              onClick={() => void handleRunExport()}
              className="h-[24px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1.5 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download size={13} />
              <span>Export {currentMeta.ext.toUpperCase()}</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Status / Progress / Errors / Non-Latin PDF Warning Strip */}
      {(busy || errorMsg || statusMsg || (isPdfSelected && pdfScriptDiagnostic.hasUnsupported)) && (
        <div className="shrink-0 px-3 py-1.5 bg-[var(--bg-raised)] border-b border-[var(--divider-dark)] flex flex-col gap-1 text-[11px] print-hide">
          {busy ? (
            <div className="flex items-center gap-3">
              <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                GENERATING {currentMeta.ext.toUpperCase()}… {progressPct}%
              </span>
              <div className="flex-1 max-w-[260px] h-[5px] rounded-full bg-[var(--surface-well)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent-amber)] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          ) : errorMsg ? (
            <div className="flex items-center gap-1.5 text-[var(--status-failed)]">
              <AlertTriangle size={12} />
              <span>{errorMsg}</span>
            </div>
          ) : statusMsg ? (
            <div className="flex items-center gap-1.5 text-[var(--status-approved)]">
              <CheckCircle2 size={12} />
              <span>{statusMsg}</span>
            </div>
          ) : null}

          {isPdfSelected && pdfScriptDiagnostic.hasUnsupported && pdfScriptDiagnostic.warningMessage && (
            <div className="flex items-center gap-1.5 text-[var(--accent-amber-strong)]">
              <AlertTriangle size={12} className="shrink-0" />
              <span>{pdfScriptDiagnostic.warningMessage}</span>
            </div>
          )}
        </div>
      )}

      {/* Main 3-Part Export Dialog Layout */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left: Format List + Scope & Options */}
        <aside className="w-[292px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] p-2.5 space-y-3 overflow-y-auto print-hide">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] px-1 block">
              Deliverable Format
            </span>
            {EXPORT_FORMATS.map((fmt) => {
              const active = fmt.kind === selectedKind && !activeCompareSnapshot;
              return (
                <button
                  key={fmt.kind}
                  type="button"
                  onClick={() => {
                    setSelectedKind(fmt.kind);
                    setActiveCompareSnapshotId(null);
                  }}
                  className={`w-full p-2 rounded-[var(--radius-sm)] border text-left space-y-0.5 cursor-pointer ${
                    active
                      ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                      : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                      {fmt.label}
                    </span>
                    <span className="font-mono-tech text-[9px] text-[var(--accent-amber)] uppercase">
                      {fmt.ext}
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--text-label)] leading-snug">
                    {fmt.detail}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Scope & Filtering */}
          <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-2 text-[11px]">
            <span className="font-mono-tech text-[10px] text-[var(--accent-amber)] uppercase block">
              Scope &amp; Filter
            </span>

            <CustomSelect<ExportScope>
              ariaLabel="Export Scope"
              compact
              disabled={selectedKind === 'approved_snapshot'}
              value={selectedKind === 'approved_snapshot' ? 'approved_only' : scope}
              options={[
                { value: 'whole_project', label: 'Whole Project' },
                { value: 'scene', label: 'Single Scene' },
                { value: 'selection', label: 'Shot Selection' },
                { value: 'approved_only', label: 'Approved / Locked Only' },
              ]}
              onChange={setScope}
            />

            {scope === 'scene' && activeProject.scenes.length > 0 && (
              <CustomSelect<string>
                ariaLabel="Scope Scene"
                compact
                value={effectiveSceneId}
                options={activeProject.scenes.map((sc) => ({
                  value: sc.id,
                  label: `Sc ${sc.sceneNumber} · ${sc.locationName}`,
                }))}
                onChange={setScopeSceneId}
              />
            )}

            {scope === 'selection' && (
              <div className="max-h-[120px] overflow-y-auto space-y-1 border border-[var(--divider-dark)] rounded-[2px] p-1.5 bg-[var(--surface-chrome)]">
                {activeProject.shots.map((sh) => (
                  <label
                    key={sh.id}
                    className="flex items-center gap-1.5 text-[10px] font-mono-tech text-[var(--text-label)] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedShotIds.includes(sh.id)}
                      onChange={() => toggleSelectionShot(sh.id)}
                      className="accent-[#e8a33d]"
                    />
                    <span className="truncate">
                      {sh.shotCode} {sh.type} ({sh.status})
                    </span>
                  </label>
                ))}
              </div>
            )}

            <CustomToggle
              ariaLabel="Approved & Locked Only"
              checked={effectiveApprovedToggle}
              disabled={!isRoleFullExport || selectedKind === 'approved_snapshot' || scope === 'approved_only'}
              label="Approved / Locked Only"
              onChange={setApprovedOnly}
            />
          </div>

          {/* Format Options */}
          {(selectedKind === 'storyboard_pdf' ||
            selectedKind === 'shotlist_pdf' ||
            selectedKind === 'crew_onesheet') && (
            <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-2 text-[11px]">
              <span className="font-mono-tech text-[10px] text-[var(--accent-amber)] uppercase block">
                PDF Layout Options
              </span>

              {selectedKind === 'storyboard_pdf' && (
                <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                  <span className="text-[10px] text-[var(--text-label)]">Frames / Page</span>
                  <CustomSelect<string>
                    ariaLabel="Frames Per Page"
                    compact
                    value={String(framesPerPage)}
                    options={[
                      { value: '2', label: '2 Frames' },
                      { value: '4', label: '4 Frames' },
                      { value: '6', label: '6 Frames' },
                    ]}
                    onChange={(v) => setFramesPerPage(Number(v) as StoryboardPreset)}
                  />
                </div>
              )}

              {selectedKind === 'shotlist_pdf' && (
                <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                  <span className="text-[10px] text-[var(--text-label)]">Group By</span>
                  <CustomSelect<ShotListGrouping>
                    ariaLabel="Shot List Grouping"
                    compact
                    value={shotListGrouping}
                    options={[
                      { value: 'by_scene', label: 'Scene' },
                      { value: 'by_location', label: 'Location' },
                    ]}
                    onChange={setShotListGrouping}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <CustomSelect<PdfPaperFormat>
                  ariaLabel="Paper Size"
                  compact
                  value={paper}
                  options={[
                    { value: 'letter', label: 'Letter' },
                    { value: 'a4', label: 'A4' },
                  ]}
                  onChange={setPaper}
                />
                {selectedKind !== 'crew_onesheet' && (
                  <CustomSelect<PdfOrientation>
                    ariaLabel="Page Orientation"
                    compact
                    value={orientation}
                    options={[
                      { value: 'landscape', label: 'Landscape' },
                      { value: 'portrait', label: 'Portrait' },
                    ]}
                    onChange={setOrientation}
                  />
                )}
              </div>

              {selectedKind === 'storyboard_pdf' && (
                <CustomToggle
                  ariaLabel="Include Cover Page"
                  checked={includeCover}
                  label="Cover Page"
                  onChange={setIncludeCover}
                />
              )}

              <CustomToggle
                ariaLabel="Watermark DEMO"
                checked={watermarkDemo}
                label='Watermark "DEMO"'
                onChange={setWatermarkDemo}
              />
            </div>
          )}
        </aside>

        {/* Center: Live Print / Deliverable Preview Pane */}
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-5 flex justify-center">
          <div className="w-full max-w-[840px] h-fit bg-[#19191d] border border-[var(--divider-light)] rounded-[var(--radius-sm)] p-6 space-y-4 relative print-sheet">
            {watermarkDemo &&
              !activeCompareSnapshot &&
              (selectedKind === 'storyboard_pdf' ||
                selectedKind === 'shotlist_pdf' ||
                selectedKind === 'crew_onesheet') && (
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-[2px] border border-[var(--accent-amber-border)] font-mono-tech text-[10px] text-[var(--accent-amber)] opacity-75">
                  WATERMARK: DEMO
                </span>
              )}

            {activeCompareSnapshot ? (
              /* Read-Only Imported Snapshot Compare Mode */
              <div className="space-y-3">
                <div className="pb-3 border-b border-[var(--divider-dark)] flex items-center justify-between">
                  <div>
                    <div className="font-mono-tech text-[10px] text-[var(--accent-amber)] uppercase flex items-center gap-1.5">
                      <GitCompare size={12} />
                      <span>Read-Only Snapshot Compare</span>
                    </div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      {activeCompareSnapshot.label} vs Current Board (Rev {activeProject.boardRevision})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveCompareSnapshotId(null)}
                    className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] text-[var(--text-label)] cursor-pointer"
                  >
                    Exit Compare
                  </button>
                </div>

                <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                  SNAPSHOT HASH: #{activeCompareSnapshot.contentHash} · SCRIPT:{' '}
                  {activeCompareSnapshot.scriptVersionLabel}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1.5">
                    <div className="font-mono-tech text-[10px] text-[var(--status-locked)]">
                      IMPORTED SNAPSHOT ({activeCompareSnapshot.shots.length} SHOTS)
                    </div>
                    {activeCompareSnapshot.shots.map((sh) => (
                      <div key={sh.id} className="font-mono-tech text-[10px] text-[var(--text-label)]">
                        {sh.shotCode} · {sh.type} · {sh.lens} · {sh.duration}s ({sh.status})
                      </div>
                    ))}
                  </div>
                  <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1.5">
                    <div className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                      CURRENT BOARD ({activeProject.shots.length} SHOTS)
                    </div>
                    {activeProject.shots.map((sh) => {
                      const inSnap = activeCompareSnapshot.shots.find((x) => x.id === sh.id);
                      const statusTag = !inSnap
                        ? 'NEW'
                        : inSnap.duration !== sh.duration ||
                            inSnap.shotCode !== sh.shotCode ||
                            inSnap.status !== sh.status
                          ? 'MODIFIED'
                          : 'SAME';
                      return (
                        <div
                          key={sh.id}
                          className={`font-mono-tech text-[10px] flex items-center justify-between ${
                            statusTag === 'SAME'
                              ? 'text-[var(--text-muted)]'
                              : 'text-[var(--accent-amber-strong)]'
                          }`}
                        >
                          <span>
                            {sh.shotCode} · {sh.type} · {sh.lens} · {sh.duration}s
                          </span>
                          <span>{statusTag}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="pb-3 border-b border-[var(--divider-dark)] flex items-center justify-between">
                  <div>
                    <div className="font-mono-tech text-[10px] text-[var(--accent-amber)] uppercase">
                      {currentMeta.label} · {selection.scopeLabel}
                    </div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      {activeProject.title} — Board Rev {activeProject.boardRevision}
                    </h2>
                  </div>
                  <div className="text-right font-mono-tech text-[10px] text-[var(--text-muted)]">
                    <div>{activeProject.aspectRatio} · 24 FPS</div>
                    <div>{includedShots.length} SHOTS</div>
                  </div>
                </div>

                {includedShots.length === 0 && (
                  <div className="p-6 text-center text-[12px] text-[var(--text-muted)] bg-[var(--surface-well)] rounded-[var(--radius-sm)] border border-[var(--divider-dark)]">
                    No shots match the selected scope or approval filter.
                  </div>
                )}

                {selectedKind === 'storyboard_pdf' && includedShots.length > 0 && (
                  <div className="space-y-3">
                    {includeCover && (
                      <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] space-y-1">
                        <div className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                          PAGE 1: COVER SHEET
                        </div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          {activeProject.title} — {activeProject.scenes.length} Scenes
                        </div>
                        <p className="text-[var(--text-label)]">{activeProject.logline}</p>
                      </div>
                    )}
                    <div
                      className={`grid gap-3 ${
                        framesPerPage === 2
                          ? 'grid-cols-2'
                          : framesPerPage === 4
                            ? 'grid-cols-2'
                            : 'grid-cols-3'
                      }`}
                    >
                      {exportRows.slice(0, framesPerPage * 2).map((row) => {
                        const asset = activeProject.assets.find((a) => a.id === row.activeAssetId);
                        return (
                          <div
                            key={row.shotId}
                            className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1.5"
                          >
                            <CinemaFrame
                              asset={asset}
                              assetId={row.activeAssetId}
                              shotCode={row.shotCode}
                              shotType={row.type}
                              failed={row.frameFailed}
                              compact
                            />
                            <div className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                              {row.shotCode} · {row.type} · {row.lens} · {row.movement} ·{' '}
                              {row.durationSec}s
                            </div>
                            <p className="text-[10px] text-[var(--text-label)] line-clamp-2">
                              {row.dialogue ? `"${row.dialogue}" — ${row.cameraNote}` : row.cameraNote}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(selectedKind === 'shotlist_pdf' ||
                  selectedKind === 'shotlist_csv' ||
                  selectedKind === 'shotlist_xlsx') &&
                  includedShots.length > 0 && (
                    <div className="space-y-2">
                      {selectedKind === 'shotlist_xlsx' && (
                        <div className="font-mono-tech text-[10px] text-[var(--text-label)] flex flex-wrap gap-2">
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--accent-amber-border)] text-[var(--accent-amber)]">
                            Sheet 1: Shot List (Frozen Row 1)
                          </span>
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                            Sheet 2: Scene Summary
                          </span>
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                            Sheet 3: Cast
                          </span>
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                            Sheet 4: Props
                          </span>
                          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)]">
                            Sheet 5: Locations
                          </span>
                        </div>
                      )}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="border-b border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-muted)]">
                              <th className="py-1.5 pr-2">SHOT</th>
                              <th className="py-1.5 pr-2">SC</th>
                              <th className="py-1.5 pr-2">TYPE</th>
                              <th className="py-1.5 pr-2">LENS</th>
                              <th className="py-1.5 pr-2">LOCATION</th>
                              <th className="py-1.5 pr-2">CAST</th>
                              <th className="py-1.5 pr-2">EST</th>
                              <th className="py-1.5 pr-2">STATUS</th>
                              <th className="py-1.5">NOTES</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(shotListGrouping === 'by_location' && selectedKind === 'shotlist_pdf'
                              ? [...exportRows].sort((a, b) =>
                                  a.locationName.localeCompare(b.locationName)
                                )
                              : exportRows
                            ).map((r) => (
                              <tr
                                key={r.shotId}
                                className="border-b border-[var(--divider-dark)] text-[var(--text-primary)]"
                              >
                                <td className="py-1.5 pr-2 font-mono-tech text-[var(--accent-amber)]">
                                  {r.shotCode}
                                </td>
                                <td className="py-1.5 pr-2 font-mono-tech">{r.sceneNumber}</td>
                                <td className="py-1.5 pr-2 font-mono-tech">{r.type}</td>
                                <td className="py-1.5 pr-2 font-mono-tech">{r.lens}</td>
                                <td className="py-1.5 pr-2">{r.locationName}</td>
                                <td className="py-1.5 pr-2 text-[var(--text-label)]">
                                  {r.characters.join(', ') || '—'}
                                </td>
                                <td className="py-1.5 pr-2 font-mono-tech">{r.durationSec}s</td>
                                <td className="py-1.5 pr-2 font-mono-tech uppercase">{r.status}</td>
                                <td className="py-1.5 text-[var(--text-label)]">{r.cameraNote}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                {selectedKind === 'crew_onesheet' && (
                  <div className="space-y-4">
                    {crewSheets.map((sc) => (
                      <div
                        key={sc.sceneId}
                        className="p-3.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-2.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--divider-dark)]">
                          <div>
                            <div className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                              CREW ONE-SHEET · SCENE {sc.sceneNumber}
                            </div>
                            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                              {sc.slugline}
                            </div>
                          </div>
                          <div className="font-mono-tech text-[10px] text-[var(--text-label)] text-right">
                            <div>{sc.shotCount} SHOTS</div>
                            <div>
                              {sc.estRuntimeSec}s ({sc.estRuntimeTc})
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <div>
                            <span className="font-mono-tech text-[9px] text-[var(--text-muted)] block">
                              CAST
                            </span>
                            <span className="text-[var(--text-primary)]">
                              {sc.castNames.join(', ') || 'None'}
                            </span>
                          </div>
                          <div>
                            <span className="font-mono-tech text-[9px] text-[var(--text-muted)] block">
                              LOCATIONS
                            </span>
                            <span className="text-[var(--text-primary)]">
                              {sc.locationNames.join(', ') || 'Unassigned'}
                            </span>
                          </div>
                          <div>
                            <span className="font-mono-tech text-[9px] text-[var(--text-muted)] block">
                              PROPS
                            </span>
                            <span className="text-[var(--text-primary)]">
                              {sc.propNames.join(', ') || 'None'}
                            </span>
                          </div>
                        </div>

                        {sc.keyShots.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {sc.keyShots.slice(0, 4).map((ks) => (
                              <div key={ks.shotId} className="space-y-1">
                                <CinemaFrame
                                  asset={activeProject.assets.find((a) => a.id === ks.activeAssetId)}
                                  assetId={ks.activeAssetId}
                                  shotCode={ks.shotCode}
                                  shotType={ks.type}
                                  failed={ks.frameFailed}
                                  compact
                                />
                                <div className="font-mono-tech text-[9px] text-[var(--text-label)]">
                                  {ks.shotCode} · {ks.lens}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                          <div>
                            <span className="font-mono-tech text-[9px] text-[var(--text-muted)] flex items-center gap-1">
                              <ClipboardList size={10} />
                              CONTINUITY NOTES
                            </span>
                            {sc.continuityNotes.length === 0 ? (
                              <span className="text-[10px] text-[var(--text-muted)]">None</span>
                            ) : (
                              sc.continuityNotes.slice(0, 4).map((n, idx) => (
                                <div key={idx} className="text-[10px] text-[var(--text-label)]">
                                  • {n}
                                </div>
                              ))
                            )}
                          </div>
                          <div>
                            <span className="font-mono-tech text-[9px] text-[var(--text-muted)] flex items-center gap-1">
                              <Table2 size={10} />
                              OPEN REVIEW FLAGS ({sc.openReviewFlags.length})
                            </span>
                            {sc.openReviewFlags.length === 0 ? (
                              <span className="text-[10px] text-[var(--text-muted)]">
                                All clear
                              </span>
                            ) : (
                              sc.openReviewFlags.slice(0, 4).map((fl, idx) => (
                                <div
                                  key={idx}
                                  className="text-[10px] text-[var(--accent-amber-strong)]"
                                >
                                  • {fl.shotCode}: {fl.reason}
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {selectedKind === 'approved_snapshot' && (
                  <div className="space-y-2 text-[11px]">
                    <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--status-locked-dim)] border border-[rgba(123,163,204,0.4)] text-[var(--status-locked)] flex items-center gap-2">
                      <Lock size={13} />
                      <span>
                        Snapshot bundle includes {includedShots.length} approved/locked shots, script
                        version, Bibles, approvals, and deterministic content hash.
                      </span>
                    </div>
                    <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] font-mono-tech text-[10px] text-[var(--text-label)] overflow-x-auto max-h-[340px]">
                      {buildApprovedSnapshotBundle(activeProject, includedShots).jsonText.slice(
                        0,
                        1800
                      )}
                    </pre>
                  </div>
                )}
              </>
            )}
          </div>
        </main>

        {/* Right: Export History + Imported Snapshots */}
        <aside className="w-[330px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0 print-hide">
          <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Export History ({activeProject.exports.length})
            </span>
            <FileText size={12} className="text-[var(--text-muted)]" />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
            {importedSnapshots.length > 0 && (
              <div className="space-y-1.5 pb-2 border-b border-[var(--divider-dark)]">
                <span className="font-mono-tech text-[10px] text-[var(--accent-amber)] uppercase block">
                  Imported Snapshots ({importedSnapshots.length})
                </span>
                {importedSnapshots.map((snap) => (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() =>
                      setActiveCompareSnapshotId((curr) => (curr === snap.id ? null : snap.id))
                    }
                    className={`w-full p-2 rounded-[var(--radius-sm)] border text-left space-y-0.5 text-[10px] cursor-pointer ${
                      activeCompareSnapshotId === snap.id
                        ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber)]'
                        : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                    }`}
                  >
                    <div className="font-semibold text-[var(--text-primary)] truncate">
                      {snap.label}
                    </div>
                    <div className="font-mono-tech text-[var(--text-muted)]">
                      HASH #{snap.contentHash.slice(0, 8)} · CLICK TO COMPARE
                    </div>
                  </button>
                ))}
              </div>
            )}

            {activeProject.exports.length === 0 ? (
              <div className="p-3 text-[11px] text-[var(--text-muted)]">
                No exports logged for this project yet.
              </div>
            ) : (
              activeProject.exports.map((exp) => {
                const staleness = computeExportStaleness(exp, activeProject);
                return (
                  <div
                    key={exp.id}
                    className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1.5 text-[11px]"
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="font-mono-tech text-[10px] font-semibold text-[var(--text-primary)] break-all">
                        {exp.fileName}
                      </div>
                      {staleness.isStale && (
                        <span
                          title={staleness.summary}
                          className="px-1.5 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[9px] text-[var(--accent-amber-strong)] shrink-0"
                        >
                          STALE
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between font-mono-tech text-[9px] text-[var(--text-label)]">
                      <span>
                        REV {exp.boardRevision} · {exp.shotCount} SHOTS
                      </span>
                      <span className="text-[var(--accent-amber)] uppercase">
                        {exp.kind.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="font-mono-tech text-[9px] text-[var(--text-muted)] flex items-center justify-between gap-1">
                      <span>
                        {getMemberName(exp.createdBy)} ·{' '}
                        {exp.createdAt.slice(0, 16).replace('T', ' ')}
                      </span>
                      {exp.contentHash && <span>#{exp.contentHash.slice(0, 8)}</span>}
                    </div>

                    {staleness.isStale && (
                      <div className="text-[10px] text-[var(--accent-amber)]">
                        Diff vs current Board: {staleness.summary}
                      </div>
                    )}

                    <div className="pt-0.5 flex justify-end">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRedownloadHistory(exp)}
                        className="h-[20px] px-2 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[9px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <RotateCcw size={9} />
                        <span>Re-download</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
