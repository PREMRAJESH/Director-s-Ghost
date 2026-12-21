import { describe, it, expect } from 'vitest';
import lighthouseFountainRaw from './fixtures/lighthouse.fountain?raw';
import sampleFdxRaw from './fixtures/sample.fdx?raw';
import messyTxtRaw from './fixtures/messy.txt?raw';
import {
  MAX_SCRIPT_FILE_BYTES,
  ScriptImportError,
  parseFdxScript,
  parseFountainScript,
  parseScriptFile,
  parseScriptText,
  parseTxtScript,
  reserializeElementsToOriginalPositions,
} from '../lib/scriptParser';
import {
  commitScriptReviewToProject,
  createReviewDraft,
  mergeCharactersInDraft,
  mergeSceneWithNext,
  renameCharacterInDraft,
  splitSceneAtLine,
} from '../lib/scriptParser/applyReview';
import { computeLineDiff } from '../lib/textDiff';
import { createA15DemoDatabase } from '../data/a15BoardSeed';
import {
  buildDocxFixtureBytes,
  buildEmptyScannedPdfBytes,
  buildTextLayerPdfBytes,
} from './fixtures/binaryFixtures';

describe('Slice B Deterministic Screenplay Parsers & Fixtures', () => {
  it('parses The Lighthouse Fountain fixture with scene numbers, dialogue, props, and lossless positions', () => {
    const raw = lighthouseFountainRaw;
    const parsed = parseFountainScript(raw);

    expect(parsed.title).toBe('THE LIGHTHOUSE');
    expect(parsed.detectedScenes.map((s) => s.sceneNumber)).toEqual(['1', '2', '3']);
    expect(parsed.detectedCast).toEqual(['VERA', 'MARCUS']);
    expect(parsed.detectedProps).toContain('DAMP MATCHBOOK');
    expect(parsed.rawText).toBe(raw);
    expect(parsed.warnings).toHaveLength(0);

    // Every element's slice matches exact source offsets
    for (const el of parsed.elements) {
      expect(raw.slice(el.startOffset, el.endOffset)).toBe(el.rawSlice);
    }

    // Round-trip: parsed elements re-serialize to original text positions
    const reconstructed = reserializeElementsToOriginalPositions(parsed.elements, raw);
    expect(reconstructed).toBe(raw);
  });

  it('parses Final Draft (.fdx) fixture including scene numbers, extensions, and DualDialogue', () => {
    const xml = sampleFdxRaw;
    const parsed = parseFdxScript(xml);

    expect(parsed.format).toBe('fdx');
    expect(parsed.detectedScenes).toHaveLength(2);
    expect(parsed.detectedScenes[0]!.sceneNumber).toBe('1A');
    expect(parsed.detectedScenes[1]!.sceneNumber).toBe('2');
    expect(parsed.detectedCast).toEqual(['COLE', 'INES']);
    expect(parsed.elements.some((e) => e.characterExtension === 'V.O.')).toBe(true);
    expect(parsed.elements.some((e) => e.dualDialogue === true)).toBe(true);
    expect(parsed.elements.some((e) => e.type === 'transition' && e.text === 'CUT TO:')).toBe(
      true
    );

    const reconstructed = reserializeElementsToOriginalPositions(
      parsed.elements,
      parsed.rawText
    );
    expect(reconstructed).toBe(parsed.rawText);
  });

  it('parses messy TXT fixture and emits rule-based warnings without confidence scores', () => {
    const messy = messyTxtRaw;
    const parsed = parseTxtScript(messy);

    expect(parsed.detectedScenes).toHaveLength(2);
    expect(parsed.detectedCast).toContain('COLE');
    expect(parsed.detectedCast).toContain('INES');
    expect(
      parsed.warnings.some((w) => w.code === 'heading_without_int_ext')
    ).toBe(true);
    expect(
      parsed.warnings.some((w) => w.code === 'character_without_dialogue')
    ).toBe(true);

    const reconstructed = reserializeElementsToOriginalPositions(parsed.elements, messy);
    expect(reconstructed).toBe(messy);
  });

  it('parses text-layer PDF fixture via pdfjs-dist layout-aware grouping and warns on scanned PDF', async () => {
    const pdfBytes = buildTextLayerPdfBytes();
    const parsed = await parseScriptFile({
      name: 'harbor_office.pdf',
      size: pdfBytes.byteLength,
      arrayBuffer: async () => pdfBytes,
    });

    expect(parsed.format).toBe('pdf');
    expect(parsed.detectedScenes.length).toBe(2);
    expect(parsed.detectedCast).toContain('VERA');
    expect(parsed.detectedCast).toContain('MARCUS');

    const scannedBytes = buildEmptyScannedPdfBytes();
    await expect(
      parseScriptFile({
        name: 'scanned_pages.pdf',
        size: scannedBytes.byteLength,
        arrayBuffer: async () => scannedBytes,
      })
    ).rejects.toMatchObject({
      code: 'SCANNED_PDF',
    });
  });

  it('parses DOCX OOXML fixture via mammoth and routes through heuristic screenplay parser', async () => {
    const docxBytes = buildDocxFixtureBytes([
      'INT. DISPATCH ROOM - NIGHT',
      '',
      'COLE checks a cracked RADIO.',
      '',
      'COLE (V.O.)',
      '(quiet)',
      'Signal lost at three miles.',
      '',
      'CUT TO:',
    ]);

    const parsed = await parseScriptFile({
      name: 'dispatch.docx',
      size: docxBytes.byteLength,
      arrayBuffer: async () => docxBytes,
    });

    expect(parsed.format).toBe('docx');
    expect(parsed.detectedScenes).toHaveLength(1);
    expect(parsed.detectedCast).toEqual(['COLE']);
    expect(parsed.detectedProps).toContain('RADIO');
  });

  it('handles Fountain edge cases: CRLF, unicode, empty scenes, scene numbers, dual dialogue, notes, boneyard, sections, synopses, page breaks', () => {
    const fountain = [
      '# Act I',
      '= Opening encounter at café pier.',
      '',
      '/* Multi-line boneyard note',
      'should not leak into cast */',
      '',
      'INT. CAFÉ PIER — DUSK #12A#',
      '',
      '[[Director note: keep 35mm lens low]]',
      '',
      'RENÉE (V.O.)',
      '“Stay off the catwalk.”',
      '',
      '@McCLANE (CONT\'D) ^',
      'Always.',
      '',
      '===',
      '',
      'EXT. EMPTY PIER - NIGHT #12B#',
      '',
      '> FADE OUT.',
    ].join('\r\n');

    const parsed = parseFountainScript(fountain);

    expect(parsed.elements.some((e) => e.subType === 'section')).toBe(true);
    expect(parsed.elements.some((e) => e.subType === 'synopsis')).toBe(true);
    expect(parsed.elements.some((e) => e.subType === 'boneyard')).toBe(true);
    expect(parsed.elements.some((e) => e.subType === 'note')).toBe(true);
    expect(parsed.elements.some((e) => e.subType === 'page_break')).toBe(true);

    expect(parsed.detectedScenes.map((s) => s.sceneNumber)).toEqual(['12A', '12B']);
    expect(parsed.detectedScenes[0]!.locationName).toBe('Café Pier');
    expect(parsed.detectedCast).toEqual(['RENÉE', 'MCCLANE']);
    expect(parsed.elements.some((e) => e.dualDialogue === true)).toBe(true);
    expect(parsed.elements.some((e) => e.characterExtension === 'V.O.')).toBe(true);
    expect(parsed.elements.some((e) => e.characterExtension === "CONT'D")).toBe(true);
    expect(parsed.warnings.some((w) => w.code === 'empty_scene')).toBe(true);

    // Byte-for-byte CRLF + Unicode round-trip position reconstruction
    expect(parsed.rawText).toBe(fountain);
    const reconstructed = reserializeElementsToOriginalPositions(parsed.elements, fountain);
    expect(reconstructed).toBe(fountain);
  });

  it('rejects malformed FDX, oversized files, empty files, wrong formats, and unreadable buffers with actionable errors', async () => {
    expect(() =>
      parseScriptText('<FinalDraft><Content><Paragraph><Text>Broken', 'fdx')
    ).toThrow(ScriptImportError);

    try {
      parseScriptText('<FinalDraft><Content><Paragraph><Text>Broken', 'fdx');
    } catch (err) {
      expect((err as ScriptImportError).code).toBe('MALFORMED_FDX');
    }

    await expect(
      parseScriptFile({
        name: 'empty.fountain',
        size: 0,
        arrayBuffer: async () => new ArrayBuffer(0),
      })
    ).rejects.toMatchObject({ code: 'EMPTY_FILE' });

    await expect(
      parseScriptFile({
        name: 'epic.fountain',
        size: MAX_SCRIPT_FILE_BYTES + 1024,
        arrayBuffer: async () => new ArrayBuffer(10),
      })
    ).rejects.toMatchObject({ code: 'OVERSIZED_FILE' });

    await expect(
      parseScriptFile({
        name: 'storyboard.png',
        size: 128,
        arrayBuffer: async () => new ArrayBuffer(128),
      })
    ).rejects.toMatchObject({ code: 'WRONG_FORMAT' });

    await expect(
      parseScriptFile({
        name: 'corrupt.fountain',
        size: 128,
        arrayBuffer: async () => {
          throw new Error('Disk read denied');
        },
      })
    ).rejects.toMatchObject({ code: 'UNREADABLE_FILE' });
  });

  it('preserves original rawText byte-for-byte across review edits and creates immutable ScriptVersion', () => {
    const db = createA15DemoDatabase();
    const project = db.projects[0]!;
    const raw = lighthouseFountainRaw;
    const parsed = parseFountainScript(raw);

    let draft = createReviewDraft(parsed, 'Review Edited Draft');
    // Rename & merge cast and split/merge scenes in detected-structure layer
    draft = renameCharacterInDraft(draft, 'VERA', 'DETECTIVE VERA');
    draft = mergeCharactersInDraft(draft, 'DETECTIVE VERA', 'VERA');
    const splitScenes = splitSceneAtLine(draft.scenes, 0, 14);
    expect(splitScenes).toHaveLength(4);
    const mergedScenes = mergeSceneWithNext(splitScenes, 0);
    expect(mergedScenes).toHaveLength(3);
    draft = { ...draft, scenes: mergedScenes };

    const updated = commitScriptReviewToProject(
      project,
      draft,
      'member-alex-rivera',
      '2026-12-12T23:55:00.000Z'
    );

    // Previous versions remain intact & untouched
    expect(updated.script.versions.length).toBe(project.script.versions.length + 1);
    expect(updated.script.versions[0]!.rawText).toBe(project.script.versions[0]!.rawText);
    const latest = updated.script.versions[updated.script.versions.length - 1]!;
    // New version preserves original imported text byte-for-byte
    expect(latest.rawText).toBe(raw);
    expect(updated.script.rawText).toBe(raw);
  });

  it('computes accurate line diffs across Lighthouse v1, v2, and v3 drafts', () => {
    const db = createA15DemoDatabase();
    const lh = db.projects[0]!;
    const v1 = lh.script.versions[0]!;
    const v2 = lh.script.versions[1]!;
    const v3 = lh.script.versions[2]!;

    const diff12 = computeLineDiff(v1.rawText, v2.rawText);
    expect(diff12.addedCount).toBeGreaterThan(5);
    expect(diff12.lines.some((l) => l.kind === 'added' && l.text.includes('EXT. LIGHTHOUSE CLIFFSIDE'))).toBe(true);

    const diff23 = computeLineDiff(v2.rawText, v3.rawText);
    expect(diff23.addedCount).toBeGreaterThan(5);
    expect(diff23.lines.some((l) => l.kind === 'added' && l.text.includes('INT. LANTERN GALLERY'))).toBe(true);
  });
});
