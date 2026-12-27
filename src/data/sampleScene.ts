import courtyardImg from '../assets/images/demo_obs_courtyard_1798392339979.jpg';
import interiorImg from '../assets/images/demo_obs_interior_1798392339663.jpg';
import brassKeyImg from '../assets/images/demo_brass_key_1798392337013.jpg';
import doorwayOtsImg from '../assets/images/demo_doorway_ots_1798392340686.jpg';
import elenaCloseupImg from '../assets/images/demo_elena_closeup_1798392339238.jpg';
import domeStarsImg from '../assets/images/demo_dome_stars_1798392339354.jpg';
import { parseScriptText } from '../lib/scriptParser';
import { computeShotApprovalSignature } from '../lib/collaboration/reviewOperations';
import type {
  ActivityEvent,
  AnimaticCut,
  Approval,
  Asset,
  Character,
  Comment,
  Location,
  NotificationItem,
  Project,
  Prop,
  Scene,
  SceneState,
  Shot,
  StyleGuide,
  WorkspaceMember,
} from '../types/studio';

export const SAMPLE_SCENE_PROJECT_ID = 'proj-glass-meridian';

const GLASS_MERIDIAN_FOUNTAIN = `Title: GLASS MERIDIAN
Credit: Interactive Sample Scene
Author: Director's Ghost Sample
Draft date: 2026-12-27

EXT. OBSERVATORY COURTYARD - NIGHT

Heavy midnight rain lashes brutalist concrete walls. Warm tungsten floodlights shimmer across wet cobblestones as coastal mist rolls over the headland.

Two figures with umbrellas cross the outer walkway toward the iron service door.

INT. MIDNIGHT OBSERVATORY - NIGHT

Inside the towering brass dome, DR. ELENA VANCE (40s, dark wool trench coat, steady eyes) leans beside a century-old refractor telescope.

An amber desk lamp pools across damp star charts.

On the chart rests an antique engraved BRASS CELESTIAL KEY — rainwater beading along its astrolabe rings.

The heavy steel door clicks open behind her.

TOMAS REYES (30s, rain-soaked waxed canvas jacket, leather satchel) pauses in the doorway, backlit by sodium-amber rain.

TOMAS
The meridian opens in six minutes.

ELENA
(calm, without turning)
Then you brought the real plate.

Elena turns toward the brass eyepiece, half her face washed in cool indigo moonlight, half warm with amber console glow.

EXT. OBSERVATORY COURTYARD - NIGHT

Above the dome slit, storm clouds tear apart. Faint starlight floods the brass barrel as amber instrument dials pulse quietly below.

FADE OUT.`;

function makeAsset(
  id: string,
  kind: Asset['kind'],
  label: string,
  publicPath: string
): Asset {
  return {
    id,
    projectId: SAMPLE_SCENE_PROJECT_ID,
    kind,
    label,
    publicPath,
    license: 'Generated original studio sample',
    credit: "Director's Ghost",
    width: 1280,
    height: 720,
    isPlaceholder: false,
  };
}

export interface SampleSceneBundle {
  project: Project;
  notification: NotificationItem;
}

/**
 * Builds the complete opt-in "Glass Meridian" sample production so first-time
 * users can test every stage (Script, Director's Desk, Develop, Board, 3D Pre-Viz,
 * Animatic, Review, Handoff, Settings) with crisp bundled cinema frames.
 */
export function createSampleSceneProject(
  workspaceId: string,
  owner: WorkspaceMember
): SampleSceneBundle {
  const now = new Date().toISOString();
  const pid = SAMPLE_SCENE_PROJECT_ID;
  const scriptId = `script-${pid}`;
  const versionId = `sv-${pid}-1`;

  const parsed = parseScriptText(GLASS_MERIDIAN_FOUNTAIN, 'fountain', 'Glass Meridian');

  const assets: Asset[] = [
    makeAsset('asset-gm-1-1', 'shot_frame', '1/1 · Observatory Courtyard Establishing', courtyardImg),
    makeAsset('asset-gm-1-2', 'shot_frame', '1/2 · Elena at Brass Refractor', interiorImg),
    makeAsset('asset-gm-1-2-alt', 'shot_frame', '1/2 · Alt Framing (Tight Starlight)', domeStarsImg),
    makeAsset('asset-gm-1-3', 'shot_frame', '1/3 · Brass Celestial Key Insert', brassKeyImg),
    makeAsset('asset-gm-1-4', 'shot_frame', '1/4 · Tomas Enters Doorway OTS', doorwayOtsImg),
    makeAsset('asset-gm-1-5', 'shot_frame', '1/5 · Elena Close-Up', elenaCloseupImg),
    makeAsset('asset-gm-2-1', 'shot_frame', '2/1 · Open Dome & Starlight', domeStarsImg),
    makeAsset('asset-gm-char-elena', 'character_ref', 'Dr. Elena Vance — Hero Portrait', elenaCloseupImg),
    makeAsset('asset-gm-char-tomas', 'character_ref', 'Tomas Reyes — Doorway Still', doorwayOtsImg),
    makeAsset('asset-gm-loc-courtyard', 'location_ref', 'Brutalist Courtyard (Rain)', courtyardImg),
    makeAsset('asset-gm-loc-dome', 'location_ref', 'Brass Observatory Dome', interiorImg),
    makeAsset('asset-gm-prop-key', 'prop_ref', 'Brass Celestial Key', brassKeyImg),
    makeAsset('asset-gm-mood-1', 'mood_ref', 'Tungsten Amber & Indigo Night', domeStarsImg),
  ];

  const scene1Id = 'scene-gm-1';
  const scene2Id = 'scene-gm-2';

  const characters: Character[] = [
    {
      id: 'char-gm-elena',
      projectId: pid,
      name: 'Dr. Elena Vance',
      roleInStory: 'Lead Astrophysicist',
      identitySummary: 'Composed, watchful observatory curator safeguarding the meridian archive.',
      heightScale: '5\'7"',
      physicalTraits: ['40s', 'dark shoulder-length hair damp from rain', 'calm focused gaze'],
      pinnedContinuityNotes: ['Keep wool trench coat collar damp across Scene 1', 'No glasses during eyepiece shots'],
      wardrobeBreakdown: [
        { item: 'Charcoal wool trench coat', material: 'Heavy matte wool', note: 'Slight sheen at shoulders from rain' },
        { item: 'Ribbed knit sweater', material: 'Dark slate merino', note: 'Worn underneath coat' },
      ],
      textureNotes: ['Natural skin texture with cool indigo fill and warm amber rim'],
      references: [
        {
          id: 'ref-gm-elena-hero',
          characterId: 'char-gm-elena',
          angle: 'hero_portrait',
          label: 'Hero Portrait (85mm)',
          assetId: 'asset-gm-char-elena',
          notes: 'Primary lighting and facial continuity reference.',
          approved: true,
        },
        {
          id: 'ref-gm-elena-med',
          characterId: 'char-gm-elena',
          angle: 'three_quarter_front',
          label: 'Full Trench Coat Profile',
          assetId: 'asset-gm-1-2',
          notes: 'Wardrobe silhouette beside the refractor mount.',
          approved: true,
        },
      ],
      appearances: [
        {
          id: 'app-gm-elena-1',
          characterId: 'char-gm-elena',
          sceneId: scene1Id,
          wardrobe: 'Charcoal wool trench coat over slate knit',
          condition: 'Lightly damp at shoulders',
          propsCarried: ['Brass Celestial Key'],
          continuityNotes: 'Starts left of desk, shifts toward telescope eyepiece on beat 3.',
        },
      ],
      approvalStatus: 'approved',
      updatedAt: now,
    },
    {
      id: 'char-gm-tomas',
      projectId: pid,
      name: 'Tomas Reyes',
      roleInStory: 'Night Courier',
      identitySummary: 'Pragmatic field courier arriving with the missing transit plate before dawn.',
      heightScale: '5\'11"',
      physicalTraits: ['30s', 'weathered features', 'dark watch cap'],
      pinnedContinuityNotes: ['Waxed jacket must glisten under sodium doorway lamp', 'Leather satchel stays on left shoulder'],
      wardrobeBreakdown: [
        { item: 'Waxed canvas jacket', material: 'Olive-charcoal waxed cotton', note: 'Heavily beaded with rainwater' },
        { item: 'Leather dispatch satchel', material: 'Distressed saddle brown', note: 'Carries wrapped glass transit plate' },
      ],
      textureNotes: ['Strong backlight halo through falling rain streaks'],
      references: [
        {
          id: 'ref-gm-tomas-hero',
          characterId: 'char-gm-tomas',
          angle: 'front',
          label: 'Doorway Entrance Reference',
          assetId: 'asset-gm-char-tomas',
          notes: 'Silhouette and wet wardrobe sheen baseline.',
          approved: false,
        },
      ],
      appearances: [
        {
          id: 'app-gm-tomas-1',
          characterId: 'char-gm-tomas',
          sceneId: scene1Id,
          wardrobe: 'Rain-soaked waxed jacket, watch cap, leather satchel',
          condition: 'Soaked from exterior courtyard',
          propsCarried: ['Wrapped transit plate'],
          continuityNotes: 'Remains backlit on threshold until Elena approves entry.',
        },
      ],
      approvalStatus: 'in_review',
      updatedAt: now,
    },
  ];

  const locations: Location[] = [
    {
      id: 'loc-gm-courtyard',
      projectId: pid,
      name: 'Observatory Courtyard',
      description: 'Brutalist coastal concrete apron exposed to midnight Atlantic rain and fog.',
      architectureNotes: 'Raw board-formed concrete retaining walls, narrow exterior steps, iron service entry.',
      lightingMotifs: 'Warm sodium-amber practical floodlights bouncing across wet cobblestones against deep indigo sky.',
      assetIds: ['asset-gm-loc-courtyard'],
      continuityNotes: ['Keep puddles specular toward the service door to lead the eye inward.'],
      approvalStatus: 'approved',
    },
    {
      id: 'loc-gm-dome',
      projectId: pid,
      name: 'Midnight Observatory Dome',
      description: 'High vaulted steel dome housing an antique brass refractor telescope and wooden chart desk.',
      architectureNotes: 'Riveted curved ribs, narrow open sky slit, circular catwalk balustrade.',
      lightingMotifs: 'One low amber banker lamp + glowing analog dials contrasted by cold moonlight from slit.',
      assetIds: ['asset-gm-loc-dome', 'asset-gm-2-1'],
      continuityNotes: ['Brass telescope barrel angles upper-right toward the open meridian slit.'],
      approvalStatus: 'approved',
    },
  ];

  const props: Prop[] = [
    {
      id: 'prop-gm-key',
      projectId: pid,
      name: 'Brass Celestial Key',
      description: 'Antique engraved astrolabe key unlocking the observatory transit vault.',
      materialNotes: 'Tarnished brushed brass with etched constellation markings and concentric rotating rings.',
      assetId: 'asset-gm-prop-key',
      continuityNotes: ['Rainwater droplets rest on both the key rings and dark blueprint star chart.'],
      approvalStatus: 'approved',
    },
  ];

  const styleGuide: StyleGuide = {
    id: `sg-${pid}`,
    projectId: pid,
    visualTone: 'Restrained neo-noir mystery — tactile wet concrete, aged brass, and quiet tension before dawn.',
    lightingLanguage: 'High-contrast tungsten amber practicals (2700K) pitted against deep midnight indigo skylight (7000K).',
    lensLanguage: '2.39:1 anamorphic feel — 24mm/28mm for scale, 40mm/50mm for blocking, 85mm shallow portrait close-ups.',
    colorGradeNotes: 'Clean obsidian shadows, restrained saturation outside practical amber lamps and brass highlights.',
    palette: [
      { hex: '#0B0D14', label: 'Midnight Obsidian' },
      { hex: '#1F3047', label: 'Storm Indigo' },
      { hex: '#4B4E56', label: 'Wet Concrete' },
      { hex: '#8A673A', label: 'Aged Brass' },
      { hex: '#E8A33D', label: 'Tungsten Amber' },
    ],
    referenceAssetIds: ['asset-gm-mood-1', 'asset-gm-1-1', 'asset-gm-1-3'],
    approvalStatus: 'approved',
  };

  const scenes: Scene[] = [
    {
      id: scene1Id,
      projectId: pid,
      sceneNumber: '1',
      slugline: 'INT. MIDNIGHT OBSERVATORY - NIGHT',
      interiorExterior: 'INT',
      locationName: 'Midnight Observatory Dome',
      timeOfDay: 'NIGHT',
      summary: 'Elena awaits the night courier beside the brass refractor as rain hammers the observatory dome.',
      aiSummary: 'Tension builds from quiet solitary study into a charged threshold confrontation.',
      aiTags: ['night', 'noir', 'rain', 'tension', 'threshold'],
      mood: 'Suspended Anticipation',
      confirmedCastIds: ['char-gm-elena', 'char-gm-tomas'],
      locationId: 'loc-gm-dome',
      propIds: ['prop-gm-key'],
      scriptStartLine: 1,
      scriptEndLine: 34,
      beats: [
        {
          id: 'beat-gm-1',
          sceneId: scene1Id,
          order: 1,
          title: 'Approach in Midnight Rain',
          objective: 'Establish isolation and weather stakes before dialogue begins.',
          emotionalTransition: 'Stillness → Unease',
          scriptPassage: 'Heavy midnight rain lashes brutalist concrete walls.',
          sourceKind: 'script_fact',
          needsDirectorReview: false,
        },
        {
          id: 'beat-gm-2',
          sceneId: scene1Id,
          order: 2,
          title: 'The Key on the Star Chart',
          objective: 'Focus audience attention on the brass celestial key before Tomas interrupts.',
          emotionalTransition: 'Contemplation → Urgency',
          scriptPassage: 'On the chart rests an antique engraved BRASS CELESTIAL KEY.',
          sourceKind: 'script_fact',
          needsDirectorReview: false,
        },
        {
          id: 'beat-gm-3',
          sceneId: scene1Id,
          order: 3,
          title: 'Threshold Exchange',
          objective: 'Reveal Tomas in backlit rain without breaking the room axis.',
          emotionalTransition: 'Guard Up → Quiet Resolve',
          scriptPassage: 'The meridian opens in six minutes.',
          sourceKind: 'ai_suggestion',
          needsDirectorReview: true,
          reviewReason: 'Confirm whether Elena holds eye contact or stays turned toward the telescope.',
        },
      ],
      continuityWarnings: [
        {
          id: 'warn-gm-1',
          sceneId: scene1Id,
          severity: 'warning',
          message: 'Check coat wetness continuity between Shot 1/2 (dry wool shoulder) and Shot 1/5 (damp hair & collar).',
          affectedShotIds: ['shot-gm-1-2', 'shot-gm-1-5'],
          resolved: false,
        },
      ],
      status: 'in_review',
    },
    {
      id: scene2Id,
      projectId: pid,
      sceneNumber: '2',
      slugline: 'EXT. OBSERVATORY COURTYARD / DOME SLIT - NIGHT',
      interiorExterior: 'INT/EXT',
      locationName: 'Observatory Courtyard',
      timeOfDay: 'NIGHT',
      summary: 'Clouds clear above the open meridian slit as both characters prepare the instrument for alignment.',
      aiSummary: 'Visual release opening upward from cramped doorway tension into deep starlight.',
      aiTags: ['exterior', 'starlight', 'resolution'],
      mood: 'Awe & Resolve',
      confirmedCastIds: ['char-gm-elena', 'char-gm-tomas'],
      locationId: 'loc-gm-courtyard',
      propIds: ['prop-gm-key'],
      scriptStartLine: 35,
      scriptEndLine: 42,
      beats: [
        {
          id: 'beat-gm-4',
          sceneId: scene2Id,
          order: 1,
          title: 'Sky Opens Above the Dome',
          objective: 'Release visual pressure with a sweeping vertical reveal of the telescope and stars.',
          emotionalTransition: 'Claustrophobia → Wonder',
          scriptPassage: 'Storm clouds tear apart. Faint starlight floods the brass barrel.',
          sourceKind: 'script_fact',
          needsDirectorReview: false,
        },
      ],
      continuityWarnings: [],
      status: 'draft',
    },
  ];

  const sceneStates: SceneState[] = [
    {
      id: 'ss-gm-1',
      sceneId: scene1Id,
      timeOfDay: '02:14 AM',
      weather: 'Heavy coastal rain & drifting fog',
      lightingCondition: 'Low amber desk practical + cool top skylight fill',
      blockingNotes: 'Elena holds near the telescope pedestal (screen right); Tomas remains framed inside the left doorway arch.',
      characterPositions: [
        { characterId: 'char-gm-elena', position: 'Center-right beside brass refractor eyepiece' },
        { characterId: 'char-gm-tomas', position: 'Upstage doorway threshold, silhouetted' },
      ],
    },
    {
      id: 'ss-gm-2',
      sceneId: scene2Id,
      timeOfDay: '02:21 AM',
      weather: 'Clearing clouds, wet surfaces',
      lightingCondition: 'Starlight slit spill over glowing amber console dials',
      blockingNotes: 'Both figures step beneath the console pool as the telescope tracks zenith.',
      characterPositions: [
        { characterId: 'char-gm-elena', position: 'Lower-center analog control console' },
        { characterId: 'char-gm-tomas', position: 'Right balcony rail checking outer sky' },
      ],
    },
  ];

  const rawShots: Array<Omit<Shot, 'lastApprovedSignature'>> = [
    {
      id: 'shot-gm-1-1',
      projectId: pid,
      sceneId: scene1Id,
      shotCode: '1/1',
      order: 1,
      type: 'WIDE',
      lens: '24mm',
      aperture: 'T2.8',
      movement: 'DOLLY',
      duration: 5.5,
      beatId: 'beat-gm-1',
      scriptPassage: 'Heavy midnight rain lashes brutalist concrete walls.',
      cameraNote: 'Slow push-in across wet cobblestone reflection line toward the lit service door.',
      compositionBlocking: 'Low horizon placing domes against indigo storm clouds; two distant umbrellas frame lower right.',
      lightingNote: 'Sodium tungsten practicals raking wet concrete; heavy rain backlight.',
      performanceNote: 'Steady, purposeful approach with zero haste.',
      dialogue: '',
      aiRationale: 'Establishes geography, tone, and weather palette before cutting inside.',
      aiSuggested: false,
      needsDirectorReview: false,
      pacingScore: 4,
      characterIds: [],
      propIds: [],
      locationId: 'loc-gm-courtyard',
      status: 'approved',
      frame: {
        id: 'frame-gm-1-1',
        shotId: 'shot-gm-1-1',
        activeVersionId: 'fv-gm-1-1-v1',
        generationState: 'ready',
        versions: [
          {
            id: 'fv-gm-1-1-v1',
            frameId: 'frame-gm-1-1',
            versionNumber: 1,
            assetId: 'asset-gm-1-1',
            promptVersion: 'sample-v1',
            modelName: 'Studio Sample Plate',
            createdAt: now,
            createdBy: owner.id,
            note: 'Primary establishing wide frame.',
          },
        ],
      },
    },
    {
      id: 'shot-gm-1-2',
      projectId: pid,
      sceneId: scene1Id,
      shotCode: '1/2',
      order: 2,
      type: 'MS',
      lens: '50mm',
      aperture: 'T2.0',
      movement: 'STATIC',
      duration: 4.5,
      beatId: 'beat-gm-2',
      scriptPassage: 'DR. ELENA VANCE leans beside a century-old refractor telescope.',
      cameraNote: 'Locked tripod balanced on brass desk lamp (left) and refractor column (right). Includes alternate v2 angle for A/B Compare.',
      compositionBlocking: 'Elena enters slightly off-axis facing left toward the eyepiece and illuminated star charts.',
      lightingNote: 'Single warm banker lamp key with soft dome-slit moonlight tracing telescope silhouette.',
      performanceNote: 'Composed, listening for footsteps behind the door.',
      dialogue: '',
      aiRationale: 'Anchors Elena in her workspace and shows the telescope scale cleanly.',
      aiSuggested: false,
      needsDirectorReview: false,
      pacingScore: 5,
      characterIds: ['char-gm-elena'],
      propIds: [],
      locationId: 'loc-gm-dome',
      status: 'approved',
      frame: {
        id: 'frame-gm-1-2',
        shotId: 'shot-gm-1-2',
        activeVersionId: 'fv-gm-1-2-v1',
        generationState: 'ready',
        versions: [
          {
            id: 'fv-gm-1-2-v1',
            frameId: 'frame-gm-1-2',
            versionNumber: 1,
            assetId: 'asset-gm-1-2',
            promptVersion: 'sample-v1',
            modelName: 'Studio Sample Plate',
            createdAt: now,
            createdBy: owner.id,
            note: 'Medium hero frame beside brass telescope.',
          },
          {
            id: 'fv-gm-1-2-v2',
            frameId: 'frame-gm-1-2',
            versionNumber: 2,
            assetId: 'asset-gm-1-2-alt',
            promptVersion: 'sample-v2',
            modelName: 'Studio Sample Alt',
            createdAt: now,
            createdBy: owner.id,
            note: 'Alternate wide upward angle for A/B compare preview.',
          },
        ],
      },
    },
    {
      id: 'shot-gm-1-3',
      projectId: pid,
      sceneId: scene1Id,
      shotCode: '1/3',
      order: 3,
      type: 'INSERT',
      lens: '85mm',
      aperture: 'T1.8',
      movement: 'PAN',
      duration: 3.0,
      beatId: 'beat-gm-2',
      scriptPassage: 'On the chart rests an antique engraved BRASS CELESTIAL KEY.',
      cameraNote: 'Subtle macro drift along engraved key shaft onto constellation markings.',
      compositionBlocking: 'Diagonal key placement across damp blueprint grid with shallow falloff.',
      lightingNote: 'Tight amber rim light catching water beads and engraved brass lettering.',
      performanceNote: 'Hold quietly over steady rain ambience.',
      dialogue: '',
      aiRationale: 'Plants the key prop visually so the upcoming dialogue needs no exposition.',
      aiSuggested: true,
      needsDirectorReview: false,
      pacingScore: 6,
      characterIds: [],
      propIds: ['prop-gm-key'],
      locationId: 'loc-gm-dome',
      status: 'in_review',
      frame: {
        id: 'frame-gm-1-3',
        shotId: 'shot-gm-1-3',
        activeVersionId: 'fv-gm-1-3-v1',
        generationState: 'ready',
        versions: [
          {
            id: 'fv-gm-1-3-v1',
            frameId: 'frame-gm-1-3',
            versionNumber: 1,
            assetId: 'asset-gm-1-3',
            promptVersion: 'sample-v1',
            modelName: 'Studio Sample Plate',
            createdAt: now,
            createdBy: owner.id,
            note: 'Macro insert of engraved brass celestial key.',
          },
        ],
      },
    },
    {
      id: 'shot-gm-1-4',
      projectId: pid,
      sceneId: scene1Id,
      shotCode: '1/4',
      order: 4,
      type: 'OTS',
      lens: '40mm',
      aperture: 'T2.4',
      movement: 'HANDHELD',
      duration: 4.0,
      beatId: 'beat-gm-3',
      scriptPassage: 'TOMAS REYES pauses in the doorway, backlit by sodium-amber rain.',
      cameraNote: 'Breathing shoulder rig over Elena’s left silhouette framing Tomas cleanly inside the stone arch.',
      compositionBlocking: 'Foreground darkness consumes left third; sodium rain doorway creates natural frame-within-frame.',
      lightingNote: 'Strong amber practical overhead exterior lamp backlighting falling rain.',
      performanceNote: 'Tomas speaks clipped and urgent, checking the yard behind him.',
      dialogue: 'TOMAS: The meridian opens in six minutes.',
      aiRationale: 'Delivers confrontation tension without crossing the 180° doorway axis.',
      aiSuggested: false,
      needsDirectorReview: true,
      reviewReason: 'Verify whether leather satchel strap reads clearly against wet waxed jacket.',
      pacingScore: 7,
      characterIds: ['char-gm-elena', 'char-gm-tomas'],
      propIds: [],
      locationId: 'loc-gm-dome',
      status: 'in_review',
      frame: {
        id: 'frame-gm-1-4',
        shotId: 'shot-gm-1-4',
        activeVersionId: 'fv-gm-1-4-v1',
        generationState: 'ready',
        versions: [
          {
            id: 'fv-gm-1-4-v1',
            frameId: 'frame-gm-1-4',
            versionNumber: 1,
            assetId: 'asset-gm-1-4',
            promptVersion: 'sample-v1',
            modelName: 'Studio Sample Plate',
            createdAt: now,
            createdBy: owner.id,
            note: 'Over-the-shoulder doorway confrontation.',
          },
        ],
      },
    },
    {
      id: 'shot-gm-1-5',
      projectId: pid,
      sceneId: scene1Id,
      shotCode: '1/5',
      order: 5,
      type: 'CU',
      lens: '85mm',
      aperture: 'T1.5',
      movement: 'STATIC',
      duration: 3.5,
      beatId: 'beat-gm-3',
      scriptPassage: 'ELENA: Then you brought the real plate.',
      cameraNote: 'Intimate portrait reaction framing Elena’s eyes against dark eyepiece bokeh.',
      compositionBlocking: 'Rule-of-thirds left gaze toward the dark brass lens housing on screen right.',
      lightingNote: 'Dual-tone split: cool indigo skylight behind left cheek, warm amber gauge bounce on front key.',
      performanceNote: 'Barely a whisper — unblinking certainty.',
      dialogue: 'ELENA: Then you brought the real plate.',
      aiRationale: 'Punctuates scene turn with minimal movement and high emotional clarity.',
      aiSuggested: false,
      needsDirectorReview: false,
      pacingScore: 8,
      characterIds: ['char-gm-elena'],
      propIds: [],
      locationId: 'loc-gm-dome',
      status: 'draft',
      frame: {
        id: 'frame-gm-1-5',
        shotId: 'shot-gm-1-5',
        activeVersionId: 'fv-gm-1-5-v1',
        generationState: 'ready',
        versions: [
          {
            id: 'fv-gm-1-5-v1',
            frameId: 'frame-gm-1-5',
            versionNumber: 1,
            assetId: 'asset-gm-1-5',
            promptVersion: 'sample-v1',
            modelName: 'Studio Sample Plate',
            createdAt: now,
            createdBy: owner.id,
            note: '85mm close-up portrait study.',
          },
        ],
      },
    },
    {
      id: 'shot-gm-2-1',
      projectId: pid,
      sceneId: scene2Id,
      shotCode: '2/1',
      order: 1,
      type: 'WIDE',
      lens: '24mm',
      aperture: 'T2.8',
      movement: 'TILT',
      duration: 5.5,
      beatId: 'beat-gm-4',
      scriptPassage: 'Storm clouds tear apart. Faint starlight floods the brass barrel.',
      cameraNote: 'Gentle upward tilt revealing the full open dome slit and starfield above glowing amber dials.',
      compositionBlocking: 'Symmetrical catwalk silhouette grounding the bottom fifth while stars dominate upper center.',
      lightingNote: 'Balanced amber instrument pool below against clean deep-sky silhouette.',
      performanceNote: 'Small measured movements around the console.',
      dialogue: '',
      aiRationale: 'Delivers visual exhale and closes the sequence with wonder.',
      aiSuggested: false,
      needsDirectorReview: false,
      pacingScore: 5,
      characterIds: ['char-gm-elena', 'char-gm-tomas'],
      propIds: [],
      locationId: 'loc-gm-dome',
      status: 'draft',
      frame: {
        id: 'frame-gm-2-1',
        shotId: 'shot-gm-2-1',
        activeVersionId: 'fv-gm-2-1-v1',
        generationState: 'ready',
        versions: [
          {
            id: 'fv-gm-2-1-v1',
            frameId: 'frame-gm-2-1',
            versionNumber: 1,
            assetId: 'asset-gm-2-1',
            promptVersion: 'sample-v1',
            modelName: 'Studio Sample Plate',
            createdAt: now,
            createdBy: owner.id,
            note: 'Final open-dome starfield reveal.',
          },
        ],
      },
    },
  ];

  const shots: Shot[] = rawShots.map((s) =>
    s.status === 'approved'
      ? { ...s, lastApprovedSignature: computeShotApprovalSignature(s) }
      : { ...s }
  );

  // Build initial Animatic Cut with sequential video clips + audio beds
  let cursor = 0;
  const videoClips = shots.map((s) => {
    const startSec = cursor;
    cursor += s.duration;
    return {
      id: `clip-v-${s.id}`,
      trackId: 'trk-gm-video',
      shotId: s.id,
      label: `${s.shotCode} ${s.type}`,
      startSec,
      durationSec: s.duration,
      color: s.status === 'approved' ? '#59B36E' : '#E8A33D',
    };
  });

  const animaticCuts: AnimaticCut[] = [
    {
      id: 'cut-gm-rough',
      projectId: pid,
      name: 'Cut 01 — Rough Assembly',
      fps: 24,
      updatedAt: now,
      markers: [
        { id: 'mk-gm-1', timeSec: 0, label: 'Rain Establishing', color: '#7BA3CC' },
        { id: 'mk-gm-2', timeSec: 10.0, label: 'Key Insert', color: '#E8A33D' },
        { id: 'mk-gm-3', timeSec: 13.0, label: 'Doorway Dialogue', color: '#D9645E' },
        { id: 'mk-gm-4', timeSec: 20.5, label: 'Dome Opens', color: '#59B36E' },
      ],
      tracks: [
        {
          id: 'trk-gm-video',
          cutId: 'cut-gm-rough',
          kind: 'video',
          label: 'V1 · Storyboard',
          muted: false,
          solo: false,
          volume: 1,
          clips: videoClips,
        },
        {
          id: 'trk-gm-dialogue',
          cutId: 'cut-gm-rough',
          kind: 'dialogue',
          label: 'A1 · Dialogue',
          muted: false,
          solo: false,
          volume: 0.9,
          clips: [
            {
              id: 'clip-d-1',
              trackId: 'trk-gm-dialogue',
              label: 'TOMAS: Six minutes',
              startSec: 13.8,
              durationSec: 2.6,
              color: '#D9645E',
            },
            {
              id: 'clip-d-2',
              trackId: 'trk-gm-dialogue',
              label: 'ELENA: Real plate',
              startSec: 17.5,
              durationSec: 2.4,
              color: '#D9645E',
            },
          ],
        },
        {
          id: 'trk-gm-ambience',
          cutId: 'cut-gm-rough',
          kind: 'ambience',
          label: 'A2 · Rain & Dome',
          muted: false,
          solo: false,
          volume: 0.65,
          clips: [
            {
              id: 'clip-amb-1',
              trackId: 'trk-gm-ambience',
              label: 'Midnight rain bed',
              startSec: 0,
              durationSec: 20.5,
              color: '#7BA3CC',
            },
            {
              id: 'clip-amb-2',
              trackId: 'trk-gm-ambience',
              label: 'Clearing wind & hum',
              startSec: 20.5,
              durationSec: 5.5,
              color: '#7BA3CC',
            },
          ],
        },
        {
          id: 'trk-gm-music',
          cutId: 'cut-gm-rough',
          kind: 'music',
          label: 'A3 · Score Pulse',
          muted: false,
          solo: false,
          volume: 0.55,
          clips: [
            {
              id: 'clip-mus-1',
              trackId: 'trk-gm-music',
              label: 'Sub-bass tension pulse',
              startSec: 5.5,
              durationSec: 20.5,
              color: '#9C82D4',
            },
          ],
        },
      ],
    },
  ];

  const comments: Comment[] = [
    {
      id: 'cmt-gm-1',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-gm-1-3',
      authorId: owner.id,
      body: 'Love the engraved astrolabe highlights here — keep rainwater droplets sharp on the lower star grid.',
      mentions: [],
      resolved: false,
      annotation: {
        id: 'ann-gm-1',
        kind: 'pin',
        x: 42,
        y: 44,
        shotId: 'shot-gm-1-3',
        frameVersionId: 'fv-gm-1-3-v1',
        label: 'Brass rim specular highlight',
      },
      createdAt: now,
    },
    {
      id: 'cmt-gm-2',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-gm-1-4',
      authorId: owner.id,
      body: 'Hold 12 extra frames on the rain doorway before cutting to Elena’s close-up reaction.',
      mentions: [],
      resolved: false,
      createdAt: now,
    },
  ];

  const approvals: Approval[] = [
    {
      id: 'appr-gm-1',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-gm-1-1',
      status: 'approved',
      decision: 'approve',
      actorId: owner.id,
      note: 'Approved wide establishing frame and lighting ratio.',
      createdAt: now,
    },
    {
      id: 'appr-gm-2',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-gm-1-2',
      status: 'approved',
      decision: 'approve',
      actorId: owner.id,
      note: 'Approved primary telescope blocking frame.',
      createdAt: now,
    },
  ];

  const activities: ActivityEvent[] = [
    {
      id: 'act-gm-1',
      projectId: pid,
      actorId: owner.id,
      action: 'loaded sample scene',
      targetLabel: 'Glass Meridian (6 shots · 2 scenes)',
      createdAt: now,
    },
  ];

  const mappedElements = parsed.elements.map((el) => ({
    id: el.id,
    type: el.type,
    text: el.text,
    sceneId: el.lineNumber >= 35 ? scene2Id : scene1Id,
    lineNumber: el.lineNumber,
  }));

  const project: Project = {
    id: pid,
    workspaceId,
    title: 'Glass Meridian',
    logline: 'On a storm-lashed coastal headland, an astronomer and a night courier must align a century-old brass refractor before dawn.',
    genre: 'Sci-Fi Noir',
    aspectRatio: '2.39:1',
    fps: 24,
    defaultShotDurationSec: 4,
    lifecycleState: 'in_review',
    boardRevision: 1,
    createdAt: now,
    updatedAt: now,
    script: {
      id: scriptId,
      projectId: pid,
      title: 'Glass Meridian',
      format: 'fountain',
      currentVersionId: versionId,
      rawText: GLASS_MERIDIAN_FOUNTAIN,
      confirmed: true,
      elements: mappedElements,
      versions: [
        {
          id: versionId,
          scriptId,
          versionNumber: 1,
          label: 'Sample Shooting Draft',
          authorId: owner.id,
          createdAt: now,
          rawText: GLASS_MERIDIAN_FOUNTAIN,
          summary: 'Complete 2-scene noir sequence with 6 storyboarded shots.',
          diffHighlights: ['2 scenes parsed', '2 cast linked', '6 storyboard frames bundled'],
        },
      ],
      detectedCast: ['DR. ELENA VANCE', 'TOMAS REYES'],
      detectedLocations: ['OBSERVATORY COURTYARD', 'MIDNIGHT OBSERVATORY'],
      detectedProps: ['BRASS CELESTIAL KEY'],
      pageCount: 2,
    },
    scenes,
    shots,
    characters,
    locations,
    props,
    styleGuide,
    sceneStates,
    animaticCuts,
    comments,
    approvals,
    jobs: [],
    assets,
    activities,
    shareLinks: [],
    exports: [],
    versionHistory: [
      {
        id: 'ver-gm-1',
        projectId: pid,
        versionNumber: 1,
        label: 'Initial Sample Slate',
        authorId: owner.id,
        createdAt: now,
        summary: 'Bundled 6 cinema frames, visual bibles, rough animatic cut, and pinned review comments.',
        diffItems: ['6 shots ready', 'Alternate version on 1/2', 'Rough assembly cut (26s)'],
        approvedOnly: false,
      },
    ],
  };

  const notification: NotificationItem = {
    id: `notif-gm-loaded`,
    projectId: pid,
    category: 'system',
    title: 'Sample scene loaded: Glass Meridian',
    detail: 'Explore 6 storyboard frames, A/B compare on Shot 1/2, Animatic cut, Review pins, and Handoff exports.',
    read: false,
    createdAt: now,
    routeHash: `#/projects/${pid}/board`,
  };

  return { project, notification };
}
