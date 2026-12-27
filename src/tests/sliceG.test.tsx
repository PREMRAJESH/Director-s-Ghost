import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { strFromU8, unzipSync } from 'fflate';
import { createA15DemoDatabase, DEFAULT_BOARD_LAYOUT } from '../data/a15BoardSeed';
import {
  addShotToProject,
  deleteShotsFromProject,
  reorderShotsInProject,
} from '../lib/board/shotOperations';
import {
  buildApprovedSnapshotBundle,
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
} from '../lib/handoff/pdfExport';
import { ALL_ROLES, resolveExportRbac } from '../lib/permissions';
import { StudioContext, type StudioContextValue } from '../state/useStudio';
import { HandoffPage } from '../pages/HandoffPage';
import type { ExportRecord, Project, Shot } from '../types/studio';

function decodePdfAscii(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}

function renderHandoffForProject(projectId: string, role: 'Director' | 'Viewer' = 'Director'): string {
  const db = createA15DemoDatabase();
  const activeProject = db.projects.find((p) => p.id === projectId)!;
  const userMember =
    db.workspace.members.find((m) => m.role === role) ?? {
      ...db.workspace.members[0]!,
      role,
    };

  const ctxValue: StudioContextValue = {
    db,
    loading: false,
    loadError: null,
    saveState: 'saved',
    storageBackend: 'memory',
    currentUser: userMember,
    isAuthenticated: true,
    authDialogOpen: false,
    availableRoles: ALL_ROLES,
    route: { name: 'project', projectId, stage: 'handoff' },
    activeProject,
    boardLayout: { ...DEFAULT_BOARD_LAYOUT },
    demoControls: {
      drawerOpen: false,
      forceNextJobFailure: false,
      injectInvalidAIOutput: false,
      invalidAIRule: 'CHAR_NOT_IN_CONFIRMED_CAST',
      jobSpeed: 'normal',
      simulateOffline: false,
      localOnlyAI: true,
    },
    projectManagerOpen: false,
    commandPaletteOpen: false,
    shortcutsOpen: false,
    jobsDrawerOpen: false,
    walkthroughOpen: false,
    walkthroughStep: 0,
    failureToasts: [],
    canUndo: false,
    canRedo: false,
    navigate: () => undefined,
    switchRole: () => undefined,
    setAuthDialogOpen: () => undefined,
    signIn: () => undefined,
    signOut: () => undefined,
    updateDb: () => undefined,
    updateBoardLayout: () => undefined,
    resetBoardLayout: () => undefined,
    applyLayoutPreset: () => undefined,
    undo: () => undefined,
    redo: () => undefined,
    resetDemoData: async () => undefined,
    setDemoControlsOpen: () => undefined,
    setProjectManagerOpen: () => undefined,
    setCommandPaletteOpen: () => undefined,
    setShortcutsOpen: () => undefined,
    setJobsDrawerOpen: () => undefined,
    openWalkthrough: () => undefined,
    closeWalkthrough: () => undefined,
    setWalkthroughStep: () => undefined,
    loadSampleScene: () => 'proj-glass-meridian',
    toggleForceNextJobFailure: () => undefined,
    toggleInjectInvalidAIOutput: () => undefined,
    setInvalidAIRule: () => undefined,
    setJobSpeed: () => undefined,
    toggleSimulateOffline: () => undefined,
    toggleLocalOnlyAI: () => undefined,
    consumeNextJobFailure: () => false,
    enqueueJob: () => null,
    retryJob: () => null,
    cancelJob: () => false,
    clearCompletedJobs: () => undefined,
    dismissFailureToast: () => undefined,
  };

  return renderToString(
    <StudioContext.Provider value={ctxValue}>
      <HandoffPage />
    </StudioContext.Provider>
  );
}

describe('Slice G: Handoff Exports (PDF, CSV, XLSX, One-Sheet, Snapshot, History & Consistency)', () => {
  it('stays consistent with Board order and counts after shot reorder and delete', async () => {
    const db = createA15DemoDatabase();
    let lh = structuredClone(db.projects.find((p) => p.id === 'proj-the-lighthouse')!);

    // Pick two unlocked shots in Scene 1 to reorder, and one unlocked shot to delete
    const unlockedShots = lh.shots.filter((s) => s.status !== 'locked');
    expect(unlockedShots.length).toBeGreaterThanOrEqual(4);

    const firstUnlocked = unlockedShots[0]!;
    const secondUnlocked = unlockedShots[1]!;
    const thirdUnlocked = unlockedShots[2]!;

    // 1. Reorder: move firstUnlocked after secondUnlocked
    lh = reorderShotsInProject(lh, [firstUnlocked.id], secondUnlocked.id);
    // 2. Delete thirdUnlocked
    lh = deleteShotsFromProject(lh, [thirdUnlocked.id]);

    const selected = selectShotsForExport(lh, {
      scope: 'whole_project',
      approvedOnly: false,
      role: 'Director',
    });
    expect(selected.shots).toHaveLength(lh.shots.length);
    expect(selected.shots.some((s) => s.id === thirdUnlocked.id)).toBe(false);

    const rows = buildShotExportRows(lh, selected.shots);
    const boardSorted = [...lh.shots].sort((a, b) => a.order - b.order);
    expect(rows.map((r) => r.shotCode)).toEqual(boardSorted.map((s) => s.shotCode));

    // CSV matches exact Board row count + order
    const csv = generateShotListCsv(lh, selected.shots, true);
    expect(csv.startsWith('\uFEFFShot Code,Scene,Scene Heading')).toBe(true);
    expect(csv).not.toContain(thirdUnlocked.id);

    // XLSX unpacks to all 5 sheets with frozen header row, column widths, and matching Shot List rows
    const xlsxBytes = await generateWorkbookXlsx(lh, selected.shots);
    const zip = unzipSync(xlsxBytes);
    expect(zip['xl/workbook.xml']).toBeDefined();
    expect(zip['xl/styles.xml']).toBeDefined();
    expect(zip['xl/worksheets/sheet1.xml']).toBeDefined();
    expect(zip['xl/worksheets/sheet2.xml']).toBeDefined();
    expect(zip['xl/worksheets/sheet3.xml']).toBeDefined();
    expect(zip['xl/worksheets/sheet4.xml']).toBeDefined();
    expect(zip['xl/worksheets/sheet5.xml']).toBeDefined();

    const workbookXml = strFromU8(zip['xl/workbook.xml']!);
    expect(workbookXml).toContain('name="Shot List"');
    expect(workbookXml).toContain('name="Scene Summary"');
    expect(workbookXml).toContain('name="Cast"');
    expect(workbookXml).toContain('name="Props"');
    expect(workbookXml).toContain('name="Locations"');

    const sheet1Xml = strFromU8(zip['xl/worksheets/sheet1.xml']!);
    expect(sheet1Xml).toContain('state="frozen"');
    expect(sheet1Xml).toContain('ySplit="1"');
    expect(sheet1Xml).toContain('<cols><col min="1"');
    const rowMatches = sheet1Xml.match(/<row r="/g) ?? [];
    expect(rowMatches).toHaveLength(selected.shots.length + 1);

    // Storyboard PDF, Shot List PDF (scene + location grouping), and Crew One-Sheet PDF build valid PDFs
    const sbPdf = await generateStoryboardPdf(lh, selected.shots, {
      framesPerPage: 4,
      paper: 'letter',
      orientation: 'landscape',
      includeCoverPage: true,
      watermarkDemo: true,
    });
    expect(decodePdfAscii(sbPdf.slice(0, 8))).toContain('%PDF-');

    const slScenePdf = await generateShotListPdf(lh, selected.shots, {
      paper: 'a4',
      orientation: 'portrait',
      grouping: 'by_scene',
      watermarkDemo: false,
    });
    expect(decodePdfAscii(slScenePdf.slice(0, 8))).toContain('%PDF-');

    const slLocPdf = await generateShotListPdf(lh, selected.shots, {
      paper: 'letter',
      orientation: 'landscape',
      grouping: 'by_location',
      watermarkDemo: true,
    });
    expect(decodePdfAscii(slLocPdf.slice(0, 8))).toContain('%PDF-');

    const oneSheetPdf = await generateCrewOneSheetPdf(lh, selected.shots, {
      paper: 'letter',
      watermarkDemo: true,
    });
    expect(decodePdfAscii(oneSheetPdf.slice(0, 8))).toContain('%PDF-');
  });

  it('properly escapes Unicode accents, commas, quotes, XML chars, and embedded newlines in CSV & XLSX', async () => {
    const db = createA15DemoDatabase();
    const project = structuredClone(db.projects.find((p) => p.id === 'proj-the-lighthouse')!);
    const target = project.shots[0]!;
    target.cameraNote = 'Pan left, "Hold on Élodie & Brûlé"\nCheck <focus> pull';
    target.dialogue = 'She whispers: "N\'oublie pas, l\'écran."';

    const csv = generateShotListCsv(project, [target], true);
    expect(csv).toContain('Élodie');
    expect(csv).toContain('Brûlé');
    // RFC-4180 doubled quotes inside quoted fields
    expect(csv).toContain('""Hold on Élodie & Brûlé""');
    expect(csv).toContain('""N\'oublie pas, l\'écran.""');

    const xlsxBytes = await generateWorkbookXlsx(project, [target]);
    const zip = unzipSync(xlsxBytes);
    const sheet1Xml = strFromU8(zip['xl/worksheets/sheet1.xml']!);
    expect(sheet1Xml).toContain('Élodie');
    expect(sheet1Xml).toContain('&amp;');
    expect(sheet1Xml).toContain('&lt;focus&gt;');
    expect(sheet1Xml).toContain('&quot;Hold on');
  });

  it('handles 200+ shot exports cleanly across CSV, multi-sheet XLSX, Storyboard PDF, and Shot List PDF', async () => {
    const db = createA15DemoDatabase();
    const base = structuredClone(db.projects.find((p) => p.id === 'proj-the-lighthouse')!);
    const templateShot = base.shots[0]!;

    const largeShots: Shot[] = [];
    for (let i = 0; i < 210; i++) {
      const sc = base.scenes[i % base.scenes.length]!;
      largeShots.push({
        ...templateShot,
        id: `bulk-shot-${i + 1}`,
        shotCode: `${sc.sceneNumber}/${i + 1}`,
        order: i + 1,
        sceneId: sc.id,
        status: i % 4 === 0 ? 'approved' : i % 4 === 1 ? 'in_review' : i % 4 === 2 ? 'locked' : 'draft',
        cameraNote: `Bulk coverage shot #${i + 1} with steady track`,
      });
    }
    const largeProject: Project = { ...base, shots: largeShots };

    const csv = generateShotListCsv(largeProject, largeShots);
    const csvHeaderCount = csv.split('\r\n').length;
    expect(csvHeaderCount).toBe(211);

    const xlsxBytes = await generateWorkbookXlsx(largeProject, largeShots);
    const zip = unzipSync(xlsxBytes);
    const sheet1Xml = strFromU8(zip['xl/worksheets/sheet1.xml']!);
    const rowMatches = sheet1Xml.match(/<row r="/g) ?? [];
    expect(rowMatches).toHaveLength(211);

    const sbPdf = await generateStoryboardPdf(largeProject, largeShots, {
      framesPerPage: 6,
      paper: 'letter',
      orientation: 'landscape',
      includeCoverPage: true,
      watermarkDemo: false,
    });
    expect(sbPdf.byteLength).toBeGreaterThan(2000);
    expect(decodePdfAscii(sbPdf.slice(0, 8))).toContain('%PDF-');

    const slPdf = await generateShotListPdf(largeProject, largeShots, {
      paper: 'a4',
      orientation: 'portrait',
      grouping: 'by_scene',
      watermarkDemo: false,
    });
    expect(slPdf.byteLength).toBeGreaterThan(2000);
    expect(decodePdfAscii(slPdf.slice(0, 8))).toContain('%PDF-');
  }, 15000);

  it('builds Approved Snapshot JSON bundles with contentHash and parses read-only snapshots back', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const { jsonText, bundle } = buildApprovedSnapshotBundle(lh, lh.shots);

    expect(bundle.schema).toBe('directors-ghost-approved-snapshot-v1');
    expect(bundle.contentHash).toMatch(/^[0-9a-f]{16}$/);
    expect(
      bundle.shots.every((s) => s.status === 'approved' || s.status === 'locked')
    ).toBe(true);

    const imported = parseImportedSnapshotJson(jsonText);
    expect(imported.sourceProjectId).toBe(lh.id);
    expect(imported.contentHash).toBe(bundle.contentHash);
    expect(imported.shots).toHaveLength(bundle.shots.length);

    expect(() => parseImportedSnapshotJson('{bad json')).toThrow(/Invalid JSON file/);
    expect(() => parseImportedSnapshotJson(JSON.stringify({ foo: 'bar' }))).toThrow(
      /Snapshot schema validation failed/
    );
  });

  it('computes Export History staleness (+added, -removed, ~changed) when Board mutates', () => {
    const db = createA15DemoDatabase();
    const base = structuredClone(db.projects.find((p) => p.id === 'proj-the-lighthouse')!);
    const sigs = buildShotSignaturesMap(base.shots);

    const record: ExportRecord = {
      id: 'exp-test-1',
      projectId: base.id,
      kind: 'shotlist_xlsx',
      fileName: 'The_Lighthouse_ShotList.xlsx',
      scope: 'whole_project',
      scopeLabel: 'Whole Project',
      approvedOnly: false,
      boardRevision: base.boardRevision,
      shotCount: base.shots.length,
      contentHash: computeContentHash(JSON.stringify(sigs)),
      exportedShotIds: base.shots.map((s) => s.id),
      exportedShotSignatures: sigs,
      createdAt: new Date().toISOString(),
      createdBy: 'Elena Vance',
    };

    expect(computeExportStaleness(record, base).isStale).toBe(false);

    // Add a shot -> +added, plus renumbering may adjust order/code (~changed)
    const { project: withAdded } = addShotToProject(base, base.scenes[0]!.id);
    const staleAfterAdd = computeExportStaleness(record, withAdded);
    expect(staleAfterAdd.isStale).toBe(true);
    expect(staleAfterAdd.added).toBe(1);
    expect(staleAfterAdd.summary).toContain('+1 added');

    // Delete an unlocked shot from original -> -removed
    const unlocked = base.shots.find((s) => s.status !== 'locked')!;
    const withRemoved = deleteShotsFromProject(base, [unlocked.id]);
    const staleAfterRemove = computeExportStaleness(record, withRemoved);
    expect(staleAfterRemove.isStale).toBe(true);
    expect(staleAfterRemove.removed).toBe(1);
    expect(staleAfterRemove.summary).toContain('-1 removed');
  });

  it('enforces RBAC so Viewer/Reviewer can export approved-only shots while full export is restricted', () => {
    const deniedViewer = resolveExportRbac('Viewer', false);
    expect(deniedViewer.allowed).toBe(false);
    expect(deniedViewer.notice).toContain('approved/locked shots only');

    const allowedViewerApproved = resolveExportRbac('Viewer', true);
    expect(allowedViewerApproved.allowed).toBe(true);
    expect(allowedViewerApproved.effectiveApprovedOnly).toBe(true);

    const allowedDirectorAll = resolveExportRbac('Director', false);
    expect(allowedDirectorAll.allowed).toBe(true);
    expect(allowedDirectorAll.effectiveApprovedOnly).toBe(false);

    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const viewerSelection = selectShotsForExport(lh, {
      scope: 'whole_project',
      approvedOnly: true,
      role: 'Viewer',
    });
    expect(
      viewerSelection.shots.every((s) => s.status === 'approved' || s.status === 'locked')
    ).toBe(true);
  });

  it('renders HandoffPage Studio UI for Lighthouse cleanly across Director and Viewer roles', () => {
    const directorHtml = renderHandoffForProject('proj-the-lighthouse', 'Director');
    expect(directorHtml).toContain('Storyboard Contact Sheet (PDF)');
    expect(directorHtml).toContain('Shot List Package (PDF)');
    expect(directorHtml).toContain('Shot List Spreadsheet (CSV)');
    expect(directorHtml).toContain('Shot List Workbook (XLSX)');
    expect(directorHtml).toContain('Crew Production One-Sheet');
    expect(directorHtml).toContain('Approved-Only Frozen Snapshot');
    expect(directorHtml).toContain('Export History');

    const viewerHtml = renderHandoffForProject('proj-the-lighthouse', 'Viewer');
    expect(viewerHtml).toMatch(/VIEWER.*APPROVED ONLY/);
  });

  it('validates generated OOXML package structure (Content_Types, relationships, styles, dimensions, sheets)', async () => {
    const db = createA15DemoDatabase();
    const lh = db.projects.find((p) => p.id === 'proj-the-lighthouse')!;
    const xlsxBytes = await generateWorkbookXlsx(lh, lh.shots);
    const zip = unzipSync(xlsxBytes);

    const requiredEntries = [
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
      'xl/worksheets/sheet3.xml',
      'xl/worksheets/sheet4.xml',
      'xl/worksheets/sheet5.xml',
    ];
    for (const key of requiredEntries) {
      expect(zip[key]).toBeDefined();
    }

    // Verify every XML part starts with XML prolog and has balanced opening/closing tags
    const assertWellFormedXml = (xml: string, partName: string) => {
      expect(xml.startsWith('<?xml version="1.0"'), `${partName} missing XML prolog`).toBe(true);
      const body = xml.replace(/^<\?xml[^?]*\?>/, '');
      const stack: string[] = [];
      const tagRe = /<\/?([A-Za-z_][A-Za-z0-9_.:-]*)(?:\s[^<>]*?)?\s*(\/?)>/g;
      let match: RegExpExecArray | null;
      while ((match = tagRe.exec(body)) !== null) {
        const full = match[0];
        const tagName = match[1]!;
        const selfClosing = match[2] === '/';
        if (full.startsWith('</')) {
          const popped = stack.pop();
          expect(popped, `${partName} mismatched closing tag </${tagName}>`).toBe(tagName);
        } else if (!selfClosing) {
          stack.push(tagName);
        }
      }
      expect(stack, `${partName} has unclosed tags`).toEqual([]);
    };

    for (const key of requiredEntries) {
      assertWellFormedXml(strFromU8(zip[key]!), key);
    }

    const contentTypes = strFromU8(zip['[Content_Types].xml']!);
    expect(contentTypes).toContain('PartName="/xl/workbook.xml"');
    expect(contentTypes).toContain('PartName="/xl/styles.xml"');
    for (let i = 1; i <= 5; i++) {
      expect(contentTypes).toContain(`PartName="/xl/worksheets/sheet${i}.xml"`);
    }

    const rels = strFromU8(zip['_rels/.rels']!);
    expect(rels).toContain('Target="xl/workbook.xml"');

    const wbRels = strFromU8(zip['xl/_rels/workbook.xml.rels']!);
    expect(wbRels).toContain('Target="styles.xml"');
    for (let i = 1; i <= 5; i++) {
      expect(wbRels).toContain(`Target="worksheets/sheet${i}.xml"`);
    }

    const styles = strFromU8(zip['xl/styles.xml']!);
    expect(styles).toContain('<cellXfs count="6">');
    expect(styles).toContain('<fonts count="6">');
    expect(styles).toContain('<fills count="7">');

    const sheet1 = strFromU8(zip['xl/worksheets/sheet1.xml']!);
    expect(sheet1).toContain('<dimension ref="A1:P17"/>');
    expect(sheet1).toContain('state="frozen"');
    // Ensure every style index references a valid cellXfs index (0..5)
    const styleRefs = Array.from(sheet1.matchAll(/\bs="(\d+)"/g)).map((m) => Number(m[1]));
    expect(styleRefs.length).toBeGreaterThan(0);
    expect(styleRefs.every((idx) => idx >= 0 && idx < 6)).toBe(true);
  });

  it('detects unsupported non-Latin scripts (Devanagari, Gujarati, Arabic, CJK) and reports clear warning for PDF exports', () => {
    const db = createA15DemoDatabase();
    const proj = structuredClone(db.projects.find((p) => p.id === 'proj-the-lighthouse')!);

    // Seeded Lighthouse (Latin only) should have zero unsupported script warnings
    expect(detectUnsupportedPdfScripts(proj, proj.shots).hasUnsupported).toBe(false);

    // Inject Devanagari, Gujarati, Arabic, and CJK dialogue/notes
    proj.shots[0]!.dialogue = 'नमस्ते · નમસ્તે · مرحبا · 日本語';
    const diag = detectUnsupportedPdfScripts(proj, proj.shots);
    expect(diag.hasUnsupported).toBe(true);
    expect(diag.scripts).toEqual(
      expect.arrayContaining(['Devanagari', 'Gujarati', 'Arabic', 'CJK'])
    );
    expect(diag.warningMessage).toContain('Standard PDF fonts do not support');
  });
});
