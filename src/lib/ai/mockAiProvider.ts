import { getSlotsForEntity, getSlotsForShot } from '../assetManifest';
import { parseFountainScript } from '../scriptParser';
import type {
  Asset,
  CharacterReference,
  Movement,
  Project,
  Scene,
  ScriptElement,
  ShotType,
} from '../../types/studio';
import type {
  AIProvider,
  AIResultEnvelope,
  AnalyzeSceneInput,
  BuildReferenceSheetInput,
  CheckContinuityInput,
  GenerateFrameInput,
  PlanShotsInput,
  RegenerateFrameInput,
  SummarizeSceneInput,
} from './types';
import type {
  AnalyzeSceneOutput,
  BuildReferenceSheetOutput,
  CheckContinuityOutput,
  GeneratedFrameOutput,
  PlanShotsOutput,
  SummarizeSceneOutput,
} from './schemas';

interface ExtractedSceneScript {
  elements: ScriptElement[];
  actions: string[];
  dialogues: Array<{ speaker: string; line: string }>;
  castInScene: string[];
  propsInScene: string[];
  rawSlice: string;
}

function normalizeCharCue(raw: string): string {
  return raw
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/\s*\^\s*$/g, '')
    .replace(/^@/, '')
    .trim()
    .toUpperCase();
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildLocalStoryboardSvgDataUrl(opts: {
  shotCode: string;
  shotType: ShotType | string;
  lens: string;
  caption: string;
  paletteHex?: string;
  variationNumber: number;
}): string {
  const accent = opts.paletteHex ?? '#E8A33D';
  const shift = (opts.variationNumber - 1) * 18;
  const label = escapeXml(`${opts.shotCode} · ${opts.shotType} · ${opts.lens}`);
  const sub = escapeXml(opts.caption.slice(0, 68));
  const varTag = escapeXml(`VAR ${opts.variationNumber} · LOCAL SVG SLATE`);

  const silhouette =
    opts.shotType === 'WIDE'
      ? `<rect x="40" y="255" width="720" height="4" fill="${accent}" fill-opacity="0.32"/><circle cx="${370 + shift}" cy="190" r="18" fill="#0b0b0e"/><path d="M${340 + shift} 214 L${400 + shift} 214 L${412 + shift} 360 L${328 + shift} 360 Z" fill="#0b0b0e"/>`
      : opts.shotType === 'INSERT'
        ? `<rect x="${275 + shift}" y="150" width="230" height="140" rx="4" fill="#1e1b18" stroke="${accent}" stroke-opacity="0.65" stroke-width="2"/><line x1="${305 + shift}" y1="195" x2="${475 + shift}" y2="195" stroke="${accent}" stroke-opacity="0.55" stroke-width="3"/>`
        : opts.shotType === 'TWO-SHOT' || opts.shotType === 'OTS'
          ? `<circle cx="245" cy="185" r="38" fill="#0c0c10"/><path d="M165 420 L185 245 Q245 215 305 245 L325 420 Z" fill="#0c0c10"/><circle cx="${525 + shift}" cy="175" r="38" fill="#141418"/><path d="M${445 + shift} 420 L${465 + shift} 235 Q${525 + shift} 205 ${585 + shift} 235 L${605 + shift} 420 Z" fill="#141418"/>`
          : `<circle cx="${400 + shift}" cy="182" r="64" fill="#131318"/><path d="M${260 + shift} 430 Q${400 + shift} 260 ${540 + shift} 430 Z" fill="#0e0e12"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#17191f"/><stop offset="55%" stop-color="#1f1c18"/><stop offset="100%" stop-color="#0b0b0e"/></linearGradient><radialGradient id="key" cx="55%" cy="42%" r="55%"><stop offset="0%" stop-color="${accent}" stop-opacity="0.34"/><stop offset="100%" stop-color="#0b0b0e" stop-opacity="0"/></radialGradient></defs><rect width="800" height="450" fill="url(#bg)"/><rect width="800" height="450" fill="url(#key)"/>${silhouette}<rect x="20" y="18" width="250" height="24" rx="2" fill="#111113" fill-opacity="0.88" stroke="#36363f"/><text x="30" y="34" fill="${accent}" font-family="monospace" font-size="12" font-weight="bold">${label}</text><rect x="595" y="18" width="185" height="24" rx="2" fill="#111113" fill-opacity="0.88" stroke="#36363f"/><text x="605" y="34" fill="#a8a8b3" font-family="monospace" font-size="10">${varTag}</text><rect x="20" y="406" width="760" height="26" rx="2" fill="#111113" fill-opacity="0.88" stroke="#2d2d35"/><text x="30" y="423" fill="#e4e4e7" font-family="monospace" font-size="11">${sub}</text></svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildLocalRefSheetSvgDataUrl(opts: {
  entityName: string;
  angleLabel: string;
  notes: string;
  paletteHex?: string;
}): string {
  const accent = opts.paletteHex ?? '#E8A33D';
  const title = escapeXml(`${opts.entityName.toUpperCase()} · ${opts.angleLabel.toUpperCase()}`);
  const desc = escapeXml(opts.notes.slice(0, 72));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 800"><rect width="640" height="800" fill="#15161a"/><rect x="24" y="24" width="592" height="752" fill="#1a1b20" stroke="#36363f" stroke-width="2"/><line x1="24" y1="680" x2="616" y2="680" stroke="#2c2c34" stroke-width="2"/><circle cx="320" cy="230" r="68" fill="#111115" stroke="${accent}" stroke-opacity="0.45" stroke-width="2"/><path d="M210 640 L235 350 Q320 305 405 350 L430 640 Z" fill="#111115" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/><text x="42" y="58" fill="${accent}" font-family="monospace" font-size="16" font-weight="bold">${title}</text><text x="42" y="716" fill="#d4d4d8" font-family="monospace" font-size="12">${desc}</text><text x="42" y="746" fill="#71717a" font-family="monospace" font-size="11">LOCAL REFERENCE SHEET · DEMO SLATE ENGINE</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function getAllowedSceneCast(project: Project, scene: Scene, extractedCast: string[]): string[] {
  if (scene.confirmedCastIds.length > 0) {
    const mapped = scene.confirmedCastIds
      .map((cid) => project.characters.find((ch) => ch.id === cid)?.name.toUpperCase())
      .filter((name): name is string => Boolean(name));
    if (mapped.length > 0) {
      return Array.from(new Set(mapped));
    }
  }
  const projectCast = project.script.detectedCast.map((c) => c.toUpperCase());
  const inScene = extractedCast.filter((c) => projectCast.length === 0 || projectCast.includes(c));
  if (inScene.length > 0) return Array.from(new Set(inScene));
  if (projectCast.length > 0) {
    // Check which project cast appear in the scene raw slice/summary
    const combined = `${scene.summary}`.toUpperCase();
    const matched = projectCast.filter((c) => combined.includes(c));
    return matched.length > 0 ? matched : [];
  }
  return [];
}

function extractSceneScriptData(project: Project, scene: Scene): ExtractedSceneScript {
  let elements = project.script.elements.filter(
    (el) =>
      el.sceneId === scene.id ||
      (el.lineNumber >= scene.scriptStartLine && el.lineNumber <= scene.scriptEndLine)
  );

  if (elements.length === 0 && project.script.rawText.trim().length > 0) {
    const parsed = parseFountainScript(project.script.rawText, project.script.title);
    elements = parsed.elements
      .filter(
        (el) => el.lineNumber >= scene.scriptStartLine && el.lineNumber <= scene.scriptEndLine
      )
      .map((el) => ({
        id: el.id,
        type: el.type,
        text: el.text,
        sceneId: scene.id,
        lineNumber: el.lineNumber,
      }));
  }

  const actions: string[] = [];
  const dialogues: Array<{ speaker: string; line: string }> = [];
  const castSet = new Set<string>();
  let currentSpeaker = '';

  for (const el of elements) {
    if (el.type === 'action') {
      actions.push(el.text);
    } else if (el.type === 'character') {
      currentSpeaker = normalizeCharCue(el.text);
      if (currentSpeaker) castSet.add(currentSpeaker);
    } else if (el.type === 'dialogue') {
      if (currentSpeaker) {
        dialogues.push({ speaker: currentSpeaker, line: el.text });
      }
    }
  }

  const rawLines = project.script.rawText.split(/\r\n|\n|\r/);
  const rawSlice = rawLines
    .slice(Math.max(0, scene.scriptStartLine - 1), Math.max(scene.scriptStartLine, scene.scriptEndLine))
    .join('\n');

  const upperCombined = `${rawSlice}\n${actions.join('\n')}`.toUpperCase();
  const knownProps = Array.from(
    new Set([
      ...project.script.detectedProps.map((p) => p.toUpperCase()),
      ...project.props.map((p) => p.name.toUpperCase()),
    ])
  );
  const propsInScene = knownProps.filter((prop) => {
    const tokens = prop.split(/\s+/).filter((t) => t.length >= 4);
    return upperCombined.includes(prop) || tokens.some((tok) => upperCombined.includes(tok));
  });

  // Also check if cast names appear in action lines when no dialogue cue exists
  for (const c of project.script.detectedCast) {
    if (upperCombined.includes(c.toUpperCase())) {
      castSet.add(c.toUpperCase());
    }
  }

  return {
    elements,
    actions,
    dialogues,
    castInScene: Array.from(castSet),
    propsInScene,
    rawSlice,
  };
}

function chooseLensAndMovement(
  shotType: ShotType,
  scene: Scene
): { lens: string; aperture: string; movement: Movement } {
  const isExt = scene.interiorExterior !== 'INT';
  const isNight = /NIGHT|01:|02:|03:|PRE-DAWN|DUSK/i.test(scene.timeOfDay);
  const aperture = isNight ? 'T1.4' : 'T2.8';

  switch (shotType) {
    case 'WIDE':
      return { lens: isExt ? '24mm' : '28mm', aperture: isNight ? 'T2.0' : 'T2.8', movement: isExt ? 'CRANE' : 'DOLLY' };
    case 'MS':
      return { lens: '35mm', aperture, movement: 'TRACK' };
    case 'TWO-SHOT':
      return { lens: '40mm', aperture, movement: 'STATIC' };
    case 'OTS':
      return { lens: '50mm', aperture, movement: 'STATIC' };
    case 'CU':
      return { lens: '85mm', aperture, movement: 'STATIC' };
    case 'ECU':
      return { lens: '100mm', aperture, movement: 'STATIC' };
    case 'INSERT':
      return { lens: '85mm', aperture: 'T2.8', movement: 'STATIC' };
    case 'POV':
      return { lens: '35mm', aperture, movement: 'HANDHELD' };
  }
}

function selectAssetForShot(
  project: Project,
  shotId: string,
  shotCode: string,
  shotType: ShotType,
  lens: string,
  caption: string,
  usedAssetIds: Set<string>,
  variationNumber: number
): { assetId: string; publicPath?: string; dataUrl?: string; label: string } {
  const slots = getSlotsForShot(shotId);
  const unusedSlot = slots.find((s) => !usedAssetIds.has(s.id));
  if (unusedSlot) {
    return {
      assetId: unusedSlot.id,
      publicPath: unusedSlot.publicPath,
      label: `${shotCode} (${shotType}) Var ${(unusedSlot.variationIndex ?? 0) + 1}`,
    };
  }

  const paletteHex = project.styleGuide.palette[0]?.hex ?? '#E8A33D';
  const dataUrl = buildLocalStoryboardSvgDataUrl({
    shotCode,
    shotType,
    lens,
    caption,
    paletteHex,
    variationNumber,
  });

  return {
    assetId: `asset-${shotId}-gen-v${variationNumber}`,
    dataUrl,
    label: `${shotCode} (${shotType}) Slate v${variationNumber}`,
  };
}

export class MockAIProvider implements AIProvider {
  readonly name = 'demo-deterministic-cinema';
  readonly modelId = 'dg-cinematic-planner-v1';
  readonly promptVersion = '2026.12.c1';

  isAvailable(): boolean {
    return true;
  }

  private meta(credits: number, inputUnits: number, outputUnits: number) {
    return {
      providerName: this.name,
      modelId: this.modelId,
      promptVersion: this.promptVersion,
      usageCost: { credits, inputUnits, outputUnits },
    };
  }

  async analyzeScene({
    project,
    scene,
  }: AnalyzeSceneInput): Promise<AIResultEnvelope<AnalyzeSceneOutput>> {
    const extracted = extractSceneScriptData(project, scene);
    const allowedCast = getAllowedSceneCast(project, scene, extracted.castInScene);
    const paletteNote = project.styleGuide.lightingLanguage || 'Motivated practical contrast';
    const isNight = /NIGHT|01:|02:|03:|PRE-DAWN|DUSK/i.test(scene.timeOfDay);
    const weather =
      scene.interiorExterior === 'EXT'
        ? isNight
          ? 'Cool mist / night wind'
          : 'Overcast directional daylight'
        : 'Enclosed interior; exterior ambient bleed';
    const lightingCondition = `${scene.timeOfDay} · ${paletteNote}`;

    const beats: AnalyzeSceneOutput['beats'] = [];
    const firstAction = extracted.actions[0];
    const firstDialogue = extracted.dialogues[0];
    const secondAction = extracted.actions[1];

    beats.push({
      id: `beat-${scene.id}-1`,
      order: 1,
      title: `${scene.locationName} Threshold`,
      objective: firstAction
        ? `Establish ${scene.locationName} tension: ${firstAction.slice(0, 96)}`
        : `Establish spatial geography in ${scene.slugline}.`,
      emotionalTransition: 'Baseline -> alerted attention',
      scriptPassage: firstAction ?? scene.summary,
      sourceKind: firstAction ? 'script_fact' : 'ai_suggestion',
      needsDirectorReview: !firstAction || scene.confirmedCastIds.length === 0,
      reviewReason: !firstAction
        ? 'No explicit action paragraph found; beat derived from slugline summary.'
        : scene.confirmedCastIds.length === 0
          ? 'Scene cast not yet linked to Character Bible entities; verify cast blocking.'
          : undefined,
      characterNames: allowedCast.slice(0, 2),
    });

    if (firstDialogue) {
      const speakerAllowed = allowedCast.includes(firstDialogue.speaker);
      beats.push({
        id: `beat-${scene.id}-2`,
        order: 2,
        title: `${firstDialogue.speaker} Turning Point`,
        objective: `Deliver key turn: "${firstDialogue.line.slice(0, 72)}"`,
        emotionalTransition: 'Alertness -> commitment',
        scriptPassage: firstDialogue.line,
        sourceKind: 'script_fact',
        needsDirectorReview: !speakerAllowed,
        reviewReason: !speakerAllowed
          ? `Speaker ${firstDialogue.speaker} is not linked to confirmed scene cast.`
          : undefined,
        characterNames: speakerAllowed ? [firstDialogue.speaker] : [],
      });
    }

    if (secondAction || extracted.dialogues.length > 1 || beats.length < 2) {
      const closingPassage =
        secondAction ??
        extracted.dialogues[extracted.dialogues.length - 1]?.line ??
        firstAction ??
        scene.summary;
      beats.push({
        id: `beat-${scene.id}-${beats.length + 1}`,
        order: beats.length + 1,
        title:
          extracted.propsInScene.length > 0
            ? `${extracted.propsInScene[0]} Escalation`
            : `${scene.locationName} Turn`,
        objective: `Escalate visual tension around ${extracted.propsInScene[0] ?? scene.locationName} before scene cut.`,
        emotionalTransition: 'Tension -> unresolved hook',
        scriptPassage: closingPassage,
        sourceKind: 'ai_suggestion',
        needsDirectorReview: true,
        reviewReason: 'AI coverage inflection suggestion — confirm lens/blocking emphasis.',
        characterNames: allowedCast.slice(0, 2),
      });
    }

    const blockingNotes = `${scene.interiorExterior} staging at ${scene.locationName} (${scene.timeOfDay}); preserve clean sightlines between foreground subject and key practical.`;
    const characterPositions = allowedCast.map((name, idx) => ({
      characterName: name,
      position:
        idx === 0
          ? `Primary mark near center-left focal point (${extracted.propsInScene[0] ?? 'practical source'})`
          : `Counter-position across depth plane (${idx * 1.5 + 2}m separation)`,
    }));

    const summary =
      firstAction && firstDialogue
        ? `${firstAction} ${firstDialogue.speaker}: "${firstDialogue.line}"`.slice(0, 220)
        : firstAction ?? scene.summary;

    const aiSummary = `${scene.interiorExterior} ${scene.timeOfDay} breakdown for ${scene.locationName}: ${beats.length} dramatic beats across ${allowedCast.length || 'environment-only'} cast${extracted.propsInScene.length ? ` featuring ${extracted.propsInScene.join(', ')}` : ''}.`;

    const needsReview = beats.some((b) => b.needsDirectorReview) || scene.confirmedCastIds.length === 0;

    return {
      ...this.meta(25, Math.max(10, extracted.rawSlice.length), beats.length * 120),
      data: {
        sceneId: scene.id,
        summary,
        aiSummary,
        aiTags: [
          scene.interiorExterior.toLowerCase(),
          scene.timeOfDay.toLowerCase(),
          ...(extracted.propsInScene[0] ? [extracted.propsInScene[0].toLowerCase()] : ['atmospheric']),
        ],
        mood: `${scene.timeOfDay} ${scene.interiorExterior === 'EXT' ? 'atmospheric exposure' : 'practical contrast'}`,
        beats,
        geography: {
          weather,
          lightingCondition,
          blockingNotes,
          characterPositions,
          needsDirectorReview: needsReview,
          reviewReason: needsReview
            ? 'Verify blocking marks and lighting temperatures against script continuity.'
            : undefined,
        },
        groundedProps: extracted.propsInScene.map((name) => ({
          name,
          creativeSuggestion: false,
        })),
        groundedLocation: {
          name: scene.locationName,
          creativeSuggestion: false,
        },
        needsDirectorReview: needsReview,
        reviewReason: needsReview
          ? 'Contains AI dramatic inflection suggestions or unlinked cast/prop bibles.'
          : undefined,
      },
    };
  }

  async planShots({
    project,
    scene,
    existingShots,
    partialFailureShotIndex,
  }: PlanShotsInput): Promise<AIResultEnvelope<PlanShotsOutput>> {
    const extracted = extractSceneScriptData(project, scene);
    const allowedCast = getAllowedSceneCast(project, scene, extracted.castInScene);
    const lockedAndApproved = existingShots.filter(
      (s) => s.sceneId === scene.id && (s.status === 'approved' || s.status === 'locked')
    );
    const editableExisting = existingShots
      .filter((s) => s.sceneId === scene.id && s.status !== 'approved' && s.status !== 'locked')
      .sort((a, b) => a.order - b.order);

    const lockedIds = lockedAndApproved.map((s) => s.id);
    const baseBeat = scene.beats[0]?.id;

    // Cinematography coverage pattern driven by parsed scene content
    interface PlannedSlotSpec {
      type: ShotType;
      passage: string;
      dialogue: string;
      chars: string[];
      props: string[];
      rationale: string;
      pacing: number;
      duration: number;
      isInferred: boolean;
      reviewReason?: string;
    }

    const specs: PlannedSlotSpec[] = [];
    const openingAction = extracted.actions[0] ?? scene.summary;

    // 1. Establishing master WIDE
    specs.push({
      type: 'WIDE',
      passage: openingAction,
      dialogue: '',
      chars: allowedCast.slice(0, 2),
      props: extracted.propsInScene.slice(0, 1),
      rationale: `Establish ${scene.locationName} (${scene.interiorExterior} ${scene.timeOfDay}) spatial geography before tightening coverage.`,
      pacing: 42,
      duration: 4.5,
      isInferred: false,
    });

    // 2. Character / two-shot medium or movement beat
    if (allowedCast.length >= 2) {
      specs.push({
        type: 'TWO-SHOT',
        passage: extracted.actions[1] ?? openingAction,
        dialogue: '',
        chars: allowedCast.slice(0, 2),
        props: [],
        rationale: `Hold ${allowedCast.slice(0, 2).join(' & ')} axis relationship prior to single coverage.`,
        pacing: 56,
        duration: 3.5,
        isInferred: true,
        reviewReason: 'Confirm 180-degree camera axis placement between characters.',
      });
    } else if (allowedCast.length === 1) {
      specs.push({
        type: 'MS',
        passage: openingAction,
        dialogue: '',
        chars: [allowedCast[0]!],
        props: extracted.propsInScene.slice(0, 1),
        rationale: `Track ${allowedCast[0]} posture and eye-line inside ${scene.locationName}.`,
        pacing: 58,
        duration: 3.5,
        isInferred: false,
      });
    }

    // 3. Prop / environment INSERT when props or environmental cues exist
    if (extracted.propsInScene.length > 0 || extracted.actions.length > 1) {
      const focusProp = extracted.propsInScene[0];
      const propPassage = extracted.actions[1] ?? openingAction;
      specs.push({
        type: 'INSERT',
        passage: propPassage,
        dialogue: '',
        chars: [],
        props: focusProp ? [focusProp] : [],
        rationale: focusProp
          ? `Isolate ${focusProp} tactile storytelling beat referenced in script.`
          : `Detail insert accenting environmental tension in ${scene.locationName}.`,
        pacing: 70,
        duration: 2.5,
        isInferred: !focusProp,
        reviewReason: !focusProp ? 'Creative insert suggestion — confirm macro subject.' : undefined,
      });
    }

    // 4. Dialogue coverage (OTS / CU) grounded in verbatim script dialogue
    for (let i = 0; i < Math.min(2, extracted.dialogues.length); i++) {
      const dlg = extracted.dialogues[i]!;
      const hasSpeaker = allowedCast.includes(dlg.speaker);
      const shotType: ShotType = i === 0 && allowedCast.length >= 2 ? 'OTS' : 'CU';
      specs.push({
        type: shotType,
        passage: dlg.line,
        dialogue: `${dlg.speaker}: ${dlg.line}`,
        chars: hasSpeaker ? [dlg.speaker] : [],
        props: [],
        rationale: `${shotType} coverage on ${dlg.speaker}'s turn for vocal intimacy and reaction timing.`,
        pacing: 74 + i * 8,
        duration: Math.max(2.5, Math.min(5.5, Number((dlg.line.length / 18 + 1.5).toFixed(1)))),
        isInferred: !hasSpeaker,
        reviewReason: !hasSpeaker
          ? `Speaker ${dlg.speaker} not bound to confirmed scene cast; review before Board accept.`
          : undefined,
      });
    }

    // 5. Closing POV / reaction beat if scene has few shots so far
    if (specs.length < 3) {
      specs.push({
        type: 'POV',
        passage: extracted.actions[extracted.actions.length - 1] ?? scene.summary,
        dialogue: '',
        chars: allowedCast.slice(0, 1),
        props: [],
        rationale: `Subjective POV angle closing ${scene.locationName} suspense beat.`,
        pacing: 82,
        duration: 3.0,
        isInferred: true,
        reviewReason: 'AI suggested closing POV beat — confirm handheld vs locked camera.',
      });
    }

    // Filter out slots whose order already belongs to an approved/locked shot? No, allocate new orders after locked shots or preserve editable shot IDs!
    const startOrder =
      existingShots.filter((s) => s.sceneId === scene.id && (s.status === 'approved' || s.status === 'locked')).length +
      1;

    const proposals = specs.map((spec, idx) => {
      const existingReuse = editableExisting[idx];
      const shotId = existingReuse?.id ?? `shot-${scene.id}-p${idx + 1}`;
      const shotCode = existingReuse?.shotCode ?? `${scene.sceneNumber}/${startOrder + idx}`;
      const cam = chooseLensAndMovement(spec.type, scene);
      const usedAssetIds = new Set(existingReuse?.frame.versions.map((v) => v.assetId) ?? []);
      const verNum = (existingReuse?.frame.versions.length ?? 0) + 1;
      const assetPick = selectAssetForShot(
        project,
        shotId,
        shotCode,
        spec.type,
        cam.lens,
        spec.passage,
        usedAssetIds,
        verNum
      );

      const partialFailed = partialFailureShotIndex === idx;

      return {
        id: shotId,
        beatId: scene.beats[Math.min(idx, Math.max(0, scene.beats.length - 1))]?.id ?? baseBeat,
        order: existingReuse?.order ?? startOrder + idx,
        type: spec.type,
        lens: cam.lens,
        aperture: cam.aperture,
        movement: cam.movement,
        duration: spec.duration,
        scriptPassage: spec.passage,
        cameraNote: `${cam.lens} ${cam.aperture} ${cam.movement} · ${scene.interiorExterior} ${scene.timeOfDay}`,
        compositionBlocking: `${spec.type} framing in ${scene.locationName}${spec.chars.length ? ` tracking ${spec.chars.join(' & ')}` : ''}.`,
        lightingNote: `${scene.timeOfDay} motivated key · ${project.styleGuide.lightingLanguage || 'High-contrast practical'}`,
        performanceNote: spec.dialogue ? 'Measured vocal pacing with beat pause.' : 'Deliberate physical blocking.',
        dialogue: spec.dialogue,
        aiRationale: spec.rationale,
        pacingScore: spec.pacing,
        characterNames: spec.chars,
        propNames: spec.props.map((name) => ({ name, creativeSuggestion: false })),
        locationName: scene.locationName,
        locationCreativeSuggestion: false,
        needsDirectorReview: spec.isInferred || partialFailed,
        reviewReason: partialFailed
          ? 'Partial frame synthesis failed; retry single shot without discarding scene coverage.'
          : spec.reviewReason,
        assetId: assetPick.assetId,
        assetPublicPath: assetPick.publicPath,
        assetDataUrl: assetPick.dataUrl,
        assetLabel: assetPick.label,
        partialFailureError: partialFailed
          ? `Simulated shot render timeout on ${shotCode} (${spec.type}).`
          : undefined,
      };
    });

    return {
      ...this.meta(proposals.length * 10, extracted.rawSlice.length, proposals.length * 140),
      data: {
        sceneId: scene.id,
        proposals,
        preservedLockedShotIds: lockedIds,
      },
    };
  }

  async buildReferenceSheet({
    project,
    entityType,
    entityId,
  }: BuildReferenceSheetInput): Promise<AIResultEnvelope<BuildReferenceSheetOutput>> {
    const paletteHex = project.styleGuide.palette[0]?.hex ?? '#E8A33D';

    if (entityType === 'character') {
      const char = project.characters.find((c) => c.id === entityId);
      if (!char) throw new Error(`Character ${entityId} not found in project.`);
      const usedAssetIds = new Set(char.references.map((r) => r.assetId));
      const slots = getSlotsForEntity(char.id);
      const nextSlot = slots.find((s) => !usedAssetIds.has(s.id));

      const varIndex = char.references.length + 1;
      const angle: CharacterReference['angle'] =
        varIndex === 1
          ? 'hero_portrait'
          : varIndex % 2 === 0
            ? 'expression'
            : 'three_quarter_front';
      const label = nextSlot
        ? nextSlot.description.split(':')[0] ?? `Turnaround Study ${varIndex}`
        : varIndex === 1
          ? 'Hero Portrait Study'
          : `Expression Pass v${varIndex}`;
      const notes = nextSlot
        ? nextSlot.description
        : `Consistent ${char.heightScale} silhouette and wardrobe continuity pass.`;

      const assetId = nextSlot ? nextSlot.id : `asset-${char.id}-sheet-v${varIndex}`;
      const assetDataUrl = nextSlot
        ? undefined
        : buildLocalRefSheetSvgDataUrl({
            entityName: char.name,
            angleLabel: label,
            notes,
            paletteHex,
          });

      return {
        ...this.meta(30, 120, 260),
        data: {
          entityType: 'character',
          entityId: char.id,
          entityName: char.name,
          variations: [
            {
              refId: `cref-${char.id}-gen-${varIndex}`,
              angle,
              label,
              notes,
              assetId,
              assetPublicPath: nextSlot?.publicPath,
              assetDataUrl,
              assetLabel: `${char.name} · ${label}`,
            },
          ],
          needsDirectorReview: true,
          reviewReason: 'New reference variation appended; review before approving.',
        },
      };
    }

    if (entityType === 'location') {
      const loc = project.locations.find((l) => l.id === entityId);
      if (!loc) throw new Error(`Location ${entityId} not found in project.`);
      const usedAssetIds = new Set(loc.assetIds);
      const slots = getSlotsForEntity(loc.id);
      const nextSlot = slots.find((s) => !usedAssetIds.has(s.id));
      const varIndex = loc.assetIds.length + 1;
      const assetId = nextSlot ? nextSlot.id : `asset-${loc.id}-look-v${varIndex}`;
      const assetDataUrl = nextSlot
        ? undefined
        : buildLocalRefSheetSvgDataUrl({
            entityName: loc.name,
            angleLabel: `Location Lookdev v${varIndex}`,
            notes: loc.lightingMotifs || loc.description,
            paletteHex,
          });

      return {
        ...this.meta(25, 100, 200),
        data: {
          entityType: 'location',
          entityId: loc.id,
          entityName: loc.name,
          variations: [
            {
              refId: `lref-${loc.id}-gen-${varIndex}`,
              angle: 'front',
              label: `Location Plate v${varIndex}`,
              notes: loc.lightingMotifs || loc.description,
              assetId,
              assetPublicPath: nextSlot?.publicPath,
              assetDataUrl,
              assetLabel: `${loc.name} · Plate v${varIndex}`,
            },
          ],
          needsDirectorReview: true,
          reviewReason: 'Confirm architectural lighting plate matches style guide.',
        },
      };
    }

    const prop = project.props.find((p) => p.id === entityId);
    if (!prop) throw new Error(`Prop ${entityId} not found in project.`);
    const slots = getSlotsForEntity(prop.id);
    const nextSlot = slots.find((s) => s.id !== prop.assetId);
    const assetId = nextSlot ? nextSlot.id : `asset-${prop.id}-detail-v2`;
    const assetDataUrl = nextSlot
      ? undefined
      : buildLocalRefSheetSvgDataUrl({
          entityName: prop.name,
          angleLabel: 'Macro Detail',
          notes: prop.materialNotes || prop.description,
          paletteHex,
        });

    return {
      ...this.meta(20, 80, 160),
      data: {
        entityType: 'prop',
        entityId: prop.id,
        entityName: prop.name,
        variations: [
          {
            refId: `pref-${prop.id}-gen`,
            angle: 'front',
            label: `${prop.name} Macro Detail`,
            notes: prop.materialNotes || prop.description,
            assetId,
            assetPublicPath: nextSlot?.publicPath,
            assetDataUrl,
            assetLabel: `${prop.name} · Detail Sheet`,
          },
        ],
        needsDirectorReview: true,
        reviewReason: 'Inspect hero prop surface patina before locking.',
      },
    };
  }

  async generateFrame({
    project,
    shot,
    note,
  }: GenerateFrameInput): Promise<AIResultEnvelope<GeneratedFrameOutput>> {
    const usedIds = new Set(shot.frame.versions.map((v) => v.assetId));
    const nextVersionNumber =
      shot.frame.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

    const pick = selectAssetForShot(
      project,
      shot.id,
      shot.shotCode,
      shot.type,
      shot.lens,
      shot.scriptPassage,
      usedIds,
      nextVersionNumber
    );

    return {
      ...this.meta(20, 90, 180),
      data: {
        shotId: shot.id,
        assetId: pick.assetId,
        assetLabel: pick.label,
        assetPublicPath: pick.publicPath,
        assetDataUrl: pick.dataUrl,
        note: note?.trim() || `${shot.lens} ${shot.aperture} pass v${nextVersionNumber}`,
        needsDirectorReview: false,
      },
    };
  }

  async regenerateFrame(
    input: RegenerateFrameInput
  ): Promise<AIResultEnvelope<GeneratedFrameOutput>> {
    const res = await this.generateFrame(input);
    return {
      ...res,
      data: {
        ...res.data,
        note:
          input.note?.trim() ||
          `Regenerated ${input.shot.type} ${input.shot.lens} framing pass`,
      },
    };
  }

  async summarizeScene({
    project,
    scene,
  }: SummarizeSceneInput): Promise<AIResultEnvelope<SummarizeSceneOutput>> {
    const extracted = extractSceneScriptData(project, scene);
    const cast = getAllowedSceneCast(project, scene, extracted.castInScene);
    const summary =
      extracted.actions[0] ??
      scene.summary ??
      `${scene.interiorExterior}. ${scene.locationName} (${scene.timeOfDay})`;
    const aiSummary = `${scene.slugline}: ${cast.length ? `Cast ${cast.join(', ')}. ` : ''}${extracted.dialogues.length} dialogue turns, ${extracted.actions.length} action blocks.`;

    return {
      ...this.meta(10, extracted.rawSlice.length, aiSummary.length),
      data: {
        sceneId: scene.id,
        summary,
        aiSummary,
        aiTags: [scene.interiorExterior.toLowerCase(), scene.timeOfDay.toLowerCase()],
        needsDirectorReview: false,
      },
    };
  }

  async checkContinuity({
    project,
    scene,
  }: CheckContinuityInput): Promise<AIResultEnvelope<CheckContinuityOutput>> {
    const extracted = extractSceneScriptData(project, scene);
    const sceneShots = project.shots.filter((s) => s.sceneId === scene.id);
    const warnings: CheckContinuityOutput['warnings'] = [];

    const failedShots = sceneShots.filter((s) => s.frame.generationState === 'failed');
    if (failedShots.length > 0) {
      warnings.push({
        id: `cw-${scene.id}-failed-frames`,
        sceneId: scene.id,
        severity: 'warning',
        message: `${failedShots.map((s) => s.shotCode).join(', ')} frame render failed and blocks clean animatic assembly.`,
        affectedShotIds: failedShots.map((s) => s.id),
      });
    }

    // Check shots flagged out-of-sync by Develop reference edits
    const refChangedShots = sceneShots.filter((s) => s.affectedByReferenceChange);
    if (refChangedShots.length > 0) {
      warnings.push({
        id: `cw-${scene.id}-ref-sync`,
        sceneId: scene.id,
        severity: 'warning',
        message: `${refChangedShots.map((s) => s.shotCode).join(', ')} affected by Develop Bible reference edits and should be regenerated.`,
        affectedShotIds: refChangedShots.map((s) => s.id),
      });
    }

    // Check location & scene state mismatches vs Develop Bibles
    const sceneState = project.sceneStates.find((ss) => ss.sceneId === scene.id);
    if (
      sceneState &&
      sceneState.timeOfDay.trim().toUpperCase() !== scene.timeOfDay.trim().toUpperCase()
    ) {
      warnings.push({
        id: `cw-${scene.id}-tod-mismatch`,
        sceneId: scene.id,
        severity: 'warning',
        message: `Scene State time-of-day "${sceneState.timeOfDay}" diverges from script heading "${scene.timeOfDay}".`,
        affectedShotIds: sceneShots.map((s) => s.id),
      });
    }

    if (scene.locationId) {
      const mismatchedLocShots = sceneShots.filter(
        (s) => s.locationId && s.locationId !== scene.locationId
      );
      if (mismatchedLocShots.length > 0) {
        const expectedLoc =
          project.locations.find((l) => l.id === scene.locationId)?.name ?? scene.locationName;
        warnings.push({
          id: `cw-${scene.id}-loc-mismatch`,
          sceneId: scene.id,
          severity: 'warning',
          message: `Shots ${mismatchedLocShots.map((s) => s.shotCode).join(', ')} reference a different Location Bible entry than "${expectedLoc}".`,
          affectedShotIds: mismatchedLocShots.map((s) => s.id),
        });
      }
    }

    // Check prop carry continuity in scene & vs Bible appearances
    for (const propName of extracted.propsInScene) {
      const matchedProp = project.props.find((p) =>
        p.name.toUpperCase().includes(propName.toUpperCase())
      );
      if (matchedProp) {
        const referencingShots = sceneShots.filter((s) => s.propIds.includes(matchedProp.id));
        if (sceneShots.length > 0 && referencingShots.length === 0) {
          warnings.push({
            id: `cw-${scene.id}-prop-${matchedProp.id}`,
            sceneId: scene.id,
            severity: 'warning',
            message: `Script references "${matchedProp.name}", but no shot in Sc ${scene.sceneNumber} links it in the Board Inspector.`,
            affectedShotIds: sceneShots.slice(0, 1).map((s) => s.id),
          });
        }
      }
    }

    // Check character wardrobe/appearance & carried prop continuity vs Bible
    for (const char of project.characters) {
      const appearances = char.appearances.filter((a) => a.sceneId === scene.id);
      const sceneCharShots = sceneShots.filter((s) => s.characterIds.includes(char.id));
      if (appearances.length === 0 && sceneCharShots.length > 0) {
        warnings.push({
          id: `cw-${scene.id}-app-${char.id}`,
          sceneId: scene.id,
          severity: 'info',
          message: `${char.name} appears in ${sceneCharShots.length} shot(s) in Sc ${scene.sceneNumber} without a per-scene wardrobe note.`,
          affectedShotIds: sceneCharShots.map((s) => s.id),
        });
      }

      for (const app of appearances) {
        // Wardrobe mismatch vs Character Bible wardrobeBreakdown
        if (char.wardrobeBreakdown.length > 0 && app.wardrobe.trim().length > 0) {
          const appLower = app.wardrobe.toLowerCase();
          const matchesBible = char.wardrobeBreakdown.some(
            (wb) =>
              appLower.includes(wb.item.toLowerCase().split(' ')[0] ?? '') ||
              wb.item.toLowerCase().includes(appLower.split(' ')[0] ?? '')
          );
          if (!matchesBible) {
            warnings.push({
              id: `cw-${scene.id}-wardrobe-${char.id}`,
              sceneId: scene.id,
              severity: 'warning',
              message: `${char.name} Sc ${scene.sceneNumber} wardrobe ("${app.wardrobe}") does not match Character Bible breakdown.`,
              affectedShotIds: sceneCharShots.map((s) => s.id),
            });
          }
        }

        // Carried prop mismatch vs shots in scene
        for (const carriedPropName of app.propsCarried) {
          const propEntity = project.props.find(
            (pr) =>
              pr.name.toLowerCase().includes(carriedPropName.toLowerCase()) ||
              carriedPropName.toLowerCase().includes(pr.name.toLowerCase())
          );
          if (propEntity && sceneCharShots.length > 0) {
            const carriedInShots = sceneCharShots.some((s) => s.propIds.includes(propEntity.id));
            if (!carriedInShots) {
              warnings.push({
                id: `cw-${scene.id}-carried-${char.id}-${propEntity.id}`,
                sceneId: scene.id,
                severity: 'warning',
                message: `${char.name} carries "${propEntity.name}" in Develop Bible Sc ${scene.sceneNumber}, but none of their shots tag that prop.`,
                affectedShotIds: sceneCharShots.map((s) => s.id),
              });
            }
          }
        }
      }
    }

    return {
      ...this.meta(15, extracted.rawSlice.length, warnings.length * 80 + 40),
      data: {
        sceneId: scene.id,
        warnings,
        needsDirectorReview: warnings.length > 0,
        reviewReason:
          warnings.length > 0
            ? `${warnings.length} continuity item(s) flagged for review.`
            : undefined,
      },
    };
  }
}

export function createGeneratedAsset(
  projectId: string,
  kind: Asset['kind'],
  input: { assetId: string; label: string; publicPath?: string; dataUrl?: string }
): Asset {
  return {
    id: input.assetId,
    projectId,
    kind,
    label: input.label,
    publicPath: input.publicPath,
    dataUrl: input.dataUrl,
    license: input.dataUrl ? 'Local SVG Demo Slate' : 'Demo Manifest Slot',
    credit: 'Director’s Ghost Demo Engine',
    width: 800,
    height: 450,
    isPlaceholder: !input.publicPath,
  };
}
