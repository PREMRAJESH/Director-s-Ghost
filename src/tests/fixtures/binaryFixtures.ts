import { jsPDF } from 'jspdf';

export function buildTextLayerPdfBytes(): ArrayBuffer {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  doc.setFont('courier', 'normal');
  doc.setFontSize(12);

  let y = 72;
  const lineStep = 16;

  const lines: Array<{ x: number; text: string; blankAfter?: boolean }> = [
    { x: 72, text: 'INT. HARBOR OFFICE - NIGHT', blankAfter: true },
    { x: 72, text: 'Rain hits the salt-frosted window. VERA opens a brass ledger.', blankAfter: true },
    { x: 250, text: 'VERA' },
    { x: 185, text: '(quiet)' },
    { x: 144, text: 'Someone was here ten minutes ago.', blankAfter: true },
    { x: 250, text: 'MARCUS (O.S.)' },
    { x: 144, text: 'Check the dock manifest.', blankAfter: true },
    { x: 72, text: 'EXT. PIER SEVEN - LATER', blankAfter: true },
    { x: 72, text: 'A single lantern swings in the sea wind.' },
  ];

  for (const item of lines) {
    doc.text(item.text, item.x, y);
    y += item.blankAfter ? lineStep * 2 : lineStep;
  }

  return doc.output('arraybuffer');
}

export function buildEmptyScannedPdfBytes(): ArrayBuffer {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  // Draw vector box only (simulates scanned/image-only PDF with zero text layer)
  doc.rect(50, 50, 400, 500);
  return doc.output('arraybuffer');
}

// --- Pure-TS standard ZIP builder (Stored method 0, zero Node dependencies) ---
function crc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concatUint8Arrays(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const arr of arrays) {
    out.set(arr, pos);
    pos += arr.length;
  }
  return out;
}

function createStoredZipBuffer(
  entries: Array<{ name: string; content: string }>
): ArrayBuffer {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = encoder.encode(entry.name);
    const rawBuf = encoder.encode(entry.content);
    const crc = crc32(rawBuf);

    const localHeader = new Uint8Array(30);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // stored (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, rawBuf.length, true);
    lv.setUint32(22, rawBuf.length, true);
    lv.setUint16(26, nameBuf.length, true);
    lv.setUint16(28, 0, true);

    localChunks.push(localHeader, nameBuf, rawBuf);

    const centralHeader = new Uint8Array(46);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, rawBuf.length, true);
    cv.setUint32(24, rawBuf.length, true);
    cv.setUint16(28, nameBuf.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + rawBuf.length;
  }

  const centralSize = centralChunks.reduce((s, b) => s + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const full = concatUint8Arrays([...localChunks, ...centralChunks, eocd]);
  return full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength) as ArrayBuffer;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildDocxFixtureBytes(paragraphs: string[]): ArrayBuffer {
  const bodyXml = paragraphs
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(p)}</w:t></w:r></w:p>`)
    .join('');

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  return createStoredZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: relsXml },
    { name: 'word/document.xml', content: documentXml },
  ]);
}
