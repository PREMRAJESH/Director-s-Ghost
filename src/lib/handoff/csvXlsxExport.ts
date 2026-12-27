import { strToU8, zipSync } from 'fflate';
import type { Project, Shot } from '../../types/studio';
import { buildShotExportRows } from './exportModel';

export const SHOT_LIST_COLUMNS = [
  'Shot Code',
  'Scene',
  'Scene Heading',
  'Type',
  'Lens',
  'Aperture',
  'Movement',
  'Duration (s)',
  'Est. Runtime',
  'Status',
  'Location',
  'Characters',
  'Props',
  'Camera Note',
  'Dialogue',
  'Notes',
] as const;

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection by prefixing risky string cells
 * beginning with =, +, -, @, tab, or carriage return with a single quote.
 * Numeric JS values are passed through untouched by callers when numeric.
 */
export function neutralizeSpreadsheetFormula(value: string): string {
  if (!value) return value;
  if (FORMULA_TRIGGER_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  const neutralized = neutralizeSpreadsheetFormula(String(value));
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function generateShotListCsv(
  project: Project,
  shots: Shot[],
  includeBom = true
): string {
  const rows = buildShotExportRows(project, shots);
  const lines: string[] = [SHOT_LIST_COLUMNS.map(escapeCsvCell).join(',')];

  for (const r of rows) {
    lines.push(
      [
        r.shotCode,
        r.sceneNumber,
        r.sceneHeading,
        r.type,
        r.lens,
        r.aperture,
        r.movement,
        r.durationSec.toFixed(1),
        r.estRuntimeTc,
        r.status,
        r.locationName,
        r.characters.join('; '),
        r.props.join('; '),
        r.cameraNote,
        r.dialogue,
        r.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const body = lines.join('\r\n');
  return includeBom ? `\uFEFF${body}` : body;
}

function escapeXml(value: string): string {
  // Strip invalid XML 1.0 control characters while preserving tab (9), LF (10), CR (13)
  let cleaned = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (
      code === 9 ||
      code === 10 ||
      code === 13 ||
      code >= 32
    ) {
      cleaned += value[i];
    }
  }
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnIndexToLetters(colIdxZeroBased: number): string {
  let n = colIdxZeroBased + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

interface XlsxCell {
  value: string | number;
  styleIndex?: number;
}

interface XlsxSheetSpec {
  name: string;
  colWidths: number[];
  headers: string[];
  rows: XlsxCell[][];
}

function getStatusStyleIndex(status: Shot['status']): number {
  switch (status) {
    case 'draft':
      return 2;
    case 'in_review':
      return 3;
    case 'approved':
      return 4;
    case 'locked':
      return 5;
  }
}

function buildWorksheetXml(sheet: XlsxSheetSpec): string {
  const colsXml = sheet.colWidths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
    )
    .join('');

  const headerCells = sheet.headers
    .map((h, colIdx) => {
      const ref = `${columnIndexToLetters(colIdx)}1`;
      const safeHeader = neutralizeSpreadsheetFormula(String(h));
      return `<c r="${ref}" t="inlineStr" s="1"><is><t xml:space="preserve">${escapeXml(safeHeader)}</t></is></c>`;
    })
    .join('');

  const rowXmlList: string[] = [`<row r="1" ht="22" customHeight="1">${headerCells}</row>`];

  sheet.rows.forEach((cells, rIdx) => {
    const excelRow = rIdx + 2;
    const cellXml = cells
      .map((cell, cIdx) => {
        const ref = `${columnIndexToLetters(cIdx)}${excelRow}`;
        const styleAttr = cell.styleIndex ? ` s="${cell.styleIndex}"` : ' s="0"';
        if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
          return `<c r="${ref}" t="n"${styleAttr}><v>${cell.value}</v></c>`;
        }
        const safeText = neutralizeSpreadsheetFormula(String(cell.value));
        return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(safeText)}</t></is></c>`;
      })
      .join('');
    rowXmlList.push(`<row r="${excelRow}">${cellXml}</row>`);
  });

  const maxColLetter = columnIndexToLetters(Math.max(0, sheet.headers.length - 1));
  const maxRow = sheet.rows.length + 1;

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<dimension ref="A1:${maxColLetter}${maxRow}"/>`,
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
    '<sheetFormatPr defaultRowHeight="18"/>',
    `<cols>${colsXml}</cols>`,
    `<sheetData>${rowXmlList.join('')}</sheetData>`,
    '</worksheet>',
  ].join('');
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="6">
    <font><sz val="10"/><color rgb="FF18181A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFF2B454"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF374151"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF166534"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E40AF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="7">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1C1C22"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD1D5DB"/></left>
      <right style="thin"><color rgb="FFD1D5DB"/></right>
      <top style="thin"><color rgb="FFD1D5DB"/></top>
      <bottom style="thin"><color rgb="FFD1D5DB"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

export async function generateWorkbookXlsx(
  project: Project,
  shots: Shot[],
  opts?: {
    onProgress?: (pct: number) => void;
    isCancelled?: () => boolean;
  }
): Promise<Uint8Array> {
  opts?.onProgress?.(10);
  if (opts?.isCancelled?.()) throw new Error('XLSX export cancelled.');

  const rows = buildShotExportRows(project, shots);

  // Sheet 1: Shot List
  const shotSheet: XlsxSheetSpec = {
    name: 'Shot List',
    colWidths: [11, 8, 28, 11, 9, 9, 12, 12, 14, 13, 22, 24, 22, 34, 32, 38],
    headers: [...SHOT_LIST_COLUMNS],
    rows: rows.map((r) => [
      { value: r.shotCode },
      { value: r.sceneNumber },
      { value: r.sceneHeading },
      { value: r.type },
      { value: r.lens },
      { value: r.aperture },
      { value: r.movement },
      { value: r.durationSec },
      { value: r.estRuntimeTc },
      { value: r.status.toUpperCase(), styleIndex: getStatusStyleIndex(r.status) },
      { value: r.locationName },
      { value: r.characters.join('; ') },
      { value: r.props.join('; ') },
      { value: r.cameraNote },
      { value: r.dialogue },
      { value: r.notes },
    ]),
  };

  opts?.onProgress?.(35);
  if (opts?.isCancelled?.()) throw new Error('XLSX export cancelled.');

  // Sheet 2: Scene Summary
  const sceneSheet: XlsxSheetSpec = {
    name: 'Scene Summary',
    colWidths: [10, 32, 10, 12, 12, 14, 14, 42],
    headers: [
      'Scene',
      'Slugline',
      'INT/EXT',
      'Time',
      'Shots',
      'Runtime (s)',
      'Status',
      'Summary',
    ],
    rows: project.scenes.map((sc) => {
      const scShots = rows.filter((r) => r.sceneId === sc.id);
      const runtime = Number(scShots.reduce((sum, r) => sum + r.durationSec, 0).toFixed(1));
      return [
        { value: sc.sceneNumber },
        { value: sc.slugline },
        { value: sc.interiorExterior },
        { value: sc.timeOfDay },
        { value: scShots.length },
        { value: runtime },
        { value: sc.status.toUpperCase(), styleIndex: getStatusStyleIndex(sc.status) },
        { value: sc.summary },
      ];
    }),
  };

  // Sheet 3: Cast
  const castSheet: XlsxSheetSpec = {
    name: 'Cast',
    colWidths: [20, 22, 14, 38, 34, 14],
    headers: ['Character', 'Role', 'Height', 'Identity Summary', 'Wardrobe Items', 'Status'],
    rows: project.characters.map((ch) => [
      { value: ch.name },
      { value: ch.roleInStory },
      { value: ch.heightScale },
      { value: ch.identitySummary },
      { value: ch.wardrobeBreakdown.map((w) => w.item).join('; ') },
      {
        value: ch.approvalStatus.toUpperCase(),
        styleIndex: getStatusStyleIndex(ch.approvalStatus),
      },
    ]),
  };

  // Sheet 4: Props
  const propsSheet: XlsxSheetSpec = {
    name: 'Props',
    colWidths: [22, 36, 32, 34, 14],
    headers: ['Prop', 'Description', 'Materials', 'Continuity Notes', 'Status'],
    rows: project.props.map((pr) => [
      { value: pr.name },
      { value: pr.description },
      { value: pr.materialNotes },
      { value: pr.continuityNotes.join('; ') },
      {
        value: pr.approvalStatus.toUpperCase(),
        styleIndex: getStatusStyleIndex(pr.approvalStatus),
      },
    ]),
  };

  // Sheet 5: Locations
  const locationsSheet: XlsxSheetSpec = {
    name: 'Locations',
    colWidths: [24, 34, 32, 32, 14],
    headers: ['Location', 'Description', 'Architecture', 'Lighting Motifs', 'Status'],
    rows: project.locations.map((loc) => [
      { value: loc.name },
      { value: loc.description },
      { value: loc.architectureNotes },
      { value: loc.lightingMotifs },
      {
        value: loc.approvalStatus.toUpperCase(),
        styleIndex: getStatusStyleIndex(loc.approvalStatus),
      },
    ]),
  };

  const sheets = [shotSheet, sceneSheet, castSheet, propsSheet, locationsSheet];

  opts?.onProgress?.(65);
  if (opts?.isCancelled?.()) throw new Error('XLSX export cancelled.');

  const files: Record<string, Uint8Array> = {};

  const contentTypeOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  files['[Content_Types].xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypeOverrides}
</Types>`
  );

  files['_rels/.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  const sheetDefs = sheets
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  files['xl/workbook.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="14000"/></bookViews>
  <sheets>${sheetDefs}</sheets>
</workbook>`
  );

  const sheetRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  files['xl/_rels/workbook.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheetRels}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  files['xl/styles.xml'] = strToU8(buildStylesXml());

  sheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(buildWorksheetXml(sheet));
  });

  opts?.onProgress?.(90);
  const zipped = zipSync(files, { level: 6 });
  opts?.onProgress?.(100);
  return zipped;
}
