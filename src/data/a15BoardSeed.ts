import type {
  Approval,
  Asset,
  AuditLogEntry,
  BoardLayoutState,
  Comment,
  ContinuityWarning,
  ExportRecord,
  Project,
  ProjectVersionSnapshot,
  SceneBeat,
  ScriptElement,
  ShareLink,
  Shot,
  StudioDatabase,
  UsageLedgerEntry,
  WorkspaceMember,
} from '../types/studio';
import { hashSharePasscode } from '../lib/collaboration/shareLinks';

export const DEFAULT_BOARD_LAYOUT: BoardLayoutState = {
  mediaPoolWidth: 260,
  inspectorWidth: 312,
  timelineHeight: 204,
  showMediaPool: true,
  showInspector: true,
  showTimeline: true,
  centerMode: 'viewer',
  viewerZoom: 100,
  gridZoom: 220,
  showSafeGuides: false,
  letterboxRatio: 'auto',
};

const MEMBERS: WorkspaceMember[] = [
  {
    id: 'member-alex-rivera',
    name: 'Alex Rivera',
    email: 'alex.rivera@demostudio.local',
    role: 'Director',
    initials: 'AR',
    avatarColor: '#E8A33D',
    department: 'Directing',
    joinedAt: '2026-11-01T09:00:00.000Z',
  },
  {
    id: 'member-maya-lin',
    name: 'Maya Lin',
    email: 'maya.lin@demostudio.local',
    role: 'Cinematographer',
    initials: 'ML',
    avatarColor: '#7BA3CC',
    department: 'Camera',
    joinedAt: '2026-11-02T09:00:00.000Z',
  },
  {
    id: 'member-jordan-hale',
    name: 'Jordan Hale',
    email: 'jordan.hale@demostudio.local',
    role: 'Producer',
    initials: 'JH',
    avatarColor: '#59B36E',
    department: 'Production',
    joinedAt: '2026-11-03T09:00:00.000Z',
  },
  {
    id: 'member-samira-patel',
    name: 'Samira Patel',
    email: 'samira.patel@demostudio.local',
    role: 'Reviewer',
    initials: 'SP',
    avatarColor: '#A1A1AA',
    department: 'Editorial',
    joinedAt: '2026-11-04T09:00:00.000Z',
  },
  {
    id: 'member-elena-brooks',
    name: 'Elena Brooks',
    email: 'elena.brooks@demostudio.local',
    role: 'Owner',
    initials: 'EB',
    avatarColor: '#D9645E',
    department: 'Studio Head',
    joinedAt: '2026-11-01T08:00:00.000Z',
  },
];

const LIGHTHOUSE_FOUNTAIN_V3 = `Title: THE LIGHTHOUSE
Credit: Original Pre-Production Demo Script
Author: Alex Rivera
Draft date: 2026-12-10

INT. ABANDONED LIGHTHOUSE - DUSK

VERA (40s, weathered, sharp-eyed) stands in the doorway, backlit by dying amber light. She surveys the room — dust, rot, something wrong.

She crosses to a shelf. Picks up a DAMP MATCHBOOK.

Her jaw tightens.

VERA
(quiet)
How?

From the shadows: MARCUS (50s, grey-faced) steps forward from behind the spiral iron stair.

MARCUS
You got my message.

VERA
I thought you were dead.

MARCUS
I am. You're the only one who knows it.

They face the salt-frosted window as the last orange bar slips off the sea.

EXT. LIGHTHOUSE CLIFFSIDE - NIGHT

White surf detonates against black basalt. Rain lashes the iron catwalk.

Marcus grips the rusted railing, staring down toward the boathouse cove.

MARCUS
Patrol launch checks the lower cove at midnight.

Vera shields a wavering tungsten flashlight beam against the spray.

VERA
Then we do not use the cove.

The beam sweeps slick basalt steps down to a padlocked boathouse hatch. Below the headland, a patrol cutter searchlight grazes the fog bank.

INT. LANTERN GALLERY - PRE-DAWN

Cracked Fresnel prism glass catches pale blue sky. Vera and Marcus stand beside the dormant rotation gear.

MARCUS
Everything on that reel puts both of us on the pier.

Marcus slides a salt-crusted brass cassette across the cast-iron rail.

Vera strikes a single sulfur match against the damp Harbor View cover.

VERA
Then we burn the pier first.

Pale dawn breaks across empty Pacific water.`;

function parseFountainElements(rawText: string, sceneMap: Array<{ heading: string; sceneId: string }>): ScriptElement[] {
  const lines = rawText.split('\n');
  const elements: ScriptElement[] = [];
  let currentSceneId: string | undefined;
  let lastWasCharacter = false;

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      lastWasCharacter = false;
      return;
    }
    if (/^(Title|Credit|Author|Draft date):/i.test(line)) {
      elements.push({
        id: `el-${index + 1}`,
        type: 'note',
        text: line,
        lineNumber: index + 1,
      });
      return;
    }

    const matchedScene = sceneMap.find((sc) =>
      line.toUpperCase().startsWith(sc.heading.toUpperCase().slice(0, 14))
    );
    if (/^(INT\.|EXT\.|INT\/EXT\.)/i.test(line)) {
      currentSceneId = matchedScene?.sceneId ?? currentSceneId;
      elements.push({
        id: `el-${index + 1}`,
        type: 'scene_heading',
        text: line,
        sceneId: currentSceneId,
        lineNumber: index + 1,
      });
      lastWasCharacter = false;
      return;
    }

    if (/^[A-Z][A-Z0-9\s\-().']{1,26}$/.test(line) && !line.endsWith('.')) {
      elements.push({
        id: `el-${index + 1}`,
        type: 'character',
        text: line,
        sceneId: currentSceneId,
        lineNumber: index + 1,
      });
      lastWasCharacter = true;
      return;
    }

    if (lastWasCharacter && /^\(.*\)$/.test(line)) {
      elements.push({
        id: `el-${index + 1}`,
        type: 'parenthetical',
        text: line,
        sceneId: currentSceneId,
        lineNumber: index + 1,
      });
      return;
    }

    if (lastWasCharacter) {
      elements.push({
        id: `el-${index + 1}`,
        type: 'dialogue',
        text: line,
        sceneId: currentSceneId,
        lineNumber: index + 1,
      });
      lastWasCharacter = false;
      return;
    }

    elements.push({
      id: `el-${index + 1}`,
      type: 'action',
      text: line,
      sceneId: currentSceneId,
      lineNumber: index + 1,
    });
  });

  return elements;
}

function makeAsset(
  id: string,
  projectId: string,
  kind: Asset['kind'],
  label: string,
  publicPath: string
): Asset {
  return {
    id,
    projectId,
    kind,
    label,
    publicPath,
    license: '',
    credit: '',
    width: 1920,
    height: 1080,
    isPlaceholder: true,
  };
}

function makeLighthouseShots(): Shot[] {
  const specs: Array<{
    id: string;
    sceneId: string;
    shotCode: string;
    order: number;
    type: Shot['type'];
    lens: string;
    aperture: string;
    movement: Shot['movement'];
    duration: number;
    status: Shot['status'];
    assetId: string;
    altAssetId?: string;
    beatId: string;
    failed?: boolean;
    failureReason?: string;
    needsReview?: boolean;
    reviewReason?: string;
    scriptPassage: string;
    cameraNote: string;
    compositionBlocking: string;
    lightingNote: string;
    performanceNote: string;
    dialogue: string;
    aiRationale: string;
    aiSuggested: boolean;
    pacingScore: number;
    characterIds: string[];
    propIds: string[];
  }> = [
    {
      id: 'shot-lh-1-1',
      sceneId: 'scene-lh-1',
      shotCode: '1/1',
      order: 1,
      type: 'WIDE',
      lens: '24mm',
      aperture: 'T2.8',
      movement: 'STATIC',
      duration: 4.5,
      status: 'locked',
      assetId: 'asset-lh-1-1-v0',
      altAssetId: 'asset-lh-1-1-v1',
      beatId: 'beat-lh-1-1',
      scriptPassage: 'VERA (40s, weathered, sharp-eyed) stands in the doorway, backlit by dying amber light. She surveys the room — dust, rot, something wrong.',
      cameraNote: 'Doorframe silhouette at threshold, 24mm anamorphic prime on sticks.',
      compositionBlocking: 'Vera centered inside rotting frame; deep slate foreground shadow.',
      lightingNote: 'Motivated dusk horizon kick (3200K warm amber break); zero front fill.',
      performanceNote: 'Stillness before stepping inside; one slow breath.',
      dialogue: '',
      aiRationale: 'Establishes geographic isolation and threshold tension.',
      aiSuggested: false,
      pacingScore: 44,
      characterIds: ['char-vera'],
      propIds: [],
    },
    {
      id: 'shot-lh-1-2',
      sceneId: 'scene-lh-1',
      shotCode: '1/2',
      order: 2,
      type: 'MS',
      lens: '35mm',
      aperture: 'T2.0',
      movement: 'DOLLY',
      duration: 3.5,
      status: 'approved',
      assetId: 'asset-lh-1-2-v0',
      beatId: 'beat-lh-1-1',
      scriptPassage: 'She steps across peeling floorboards, hand brushing her coat.',
      cameraNote: 'Slow push-in 3ft tracking laterally from coat hem to eye line.',
      compositionBlocking: 'Vera enters left third, dust motes catching narrow window shaft.',
      lightingNote: 'Single warm shaft across timber wall; cool ambient negative fill.',
      performanceNote: 'Controlled weight transfer; eyes scanning upper iron stair.',
      dialogue: '',
      aiRationale: 'Connects threshold entry to investigative posture.',
      aiSuggested: true,
      pacingScore: 58,
      characterIds: ['char-vera'],
      propIds: ['prop-revolver'],
    },
    {
      id: 'shot-lh-1-3',
      sceneId: 'scene-lh-1',
      shotCode: '1/3',
      order: 3,
      type: 'INSERT',
      lens: '85mm',
      aperture: 'T1.4',
      movement: 'STATIC',
      duration: 2.5,
      status: 'approved',
      assetId: 'asset-lh-1-3-v0',
      altAssetId: 'asset-lh-1-3-v1',
      beatId: 'beat-lh-1-2',
      needsReview: true,
      reviewReason: 'Check coat cuff button continuity against shot 1/6.',
      scriptPassage: 'She crosses to a shelf. Picks up a DAMP MATCHBOOK. Her jaw tightens.',
      cameraNote: 'Macro 85mm shallow focus on Harbor View cover flap.',
      compositionBlocking: 'Diagonal shelf wood leading directly to matchbook.',
      lightingNote: 'Warm rim tungsten grazing damp paper fiber.',
      performanceNote: 'Minimal finger hesitation before opening flap.',
      dialogue: 'VERA: How?',
      aiRationale: 'Plants physical clue linking Marcus to the harbor diner.',
      aiSuggested: true,
      pacingScore: 64,
      characterIds: ['char-vera'],
      propIds: ['prop-matchbook'],
    },
    {
      id: 'shot-lh-1-4',
      sceneId: 'scene-lh-1',
      shotCode: '1/4',
      order: 4,
      type: 'OTS',
      lens: '50mm',
      aperture: 'T2.0',
      movement: 'STATIC',
      duration: 4.0,
      status: 'in_review',
      assetId: 'asset-lh-1-4-v0',
      altAssetId: 'asset-lh-1-4-v1',
      beatId: 'beat-lh-1-3',
      needsReview: true,
      reviewReason: 'DP flagged key light 200K warm on Marcus shoulder.',
      scriptPassage: 'From the shadows: MARCUS (50s, grey-faced) steps forward from behind the spiral iron stair.',
      cameraNote: 'Over Vera right shoulder; hold focus rack as Marcus clears shadow.',
      compositionBlocking: 'Vera soft foreground silhouette; Marcus framed in stair cage.',
      lightingNote: 'Tungsten lantern low practical edge against cool slate shadow.',
      performanceNote: 'Marcus keeps hands visible; calm, resigned cadence.',
      dialogue: 'MARCUS: You got my message.',
      aiRationale: 'Reveals Marcus alive while maintaining Vera spatial dominance.',
      aiSuggested: true,
      pacingScore: 80,
      characterIds: ['char-vera', 'char-marcus'],
      propIds: [],
    },
    {
      id: 'shot-lh-1-5',
      sceneId: 'scene-lh-1',
      shotCode: '1/5',
      order: 5,
      type: 'ECU',
      lens: '85mm',
      aperture: 'T1.4',
      movement: 'STATIC',
      duration: 3.0,
      status: 'approved',
      assetId: 'asset-lh-1-5-v0',
      beatId: 'beat-lh-1-3',
      scriptPassage: 'VERA: I thought you were dead. MARCUS: I am.',
      cameraNote: 'Tight ECU across eyes and faint left brow scar.',
      compositionBlocking: 'Eye-line slightly camera right toward Marcus.',
      lightingNote: 'Dying dusk catchlight in iris; shadow wraps left cheek.',
      performanceNote: 'Micro-shift from suspicion to guarded recognition.',
      dialogue: "VERA: I thought you were dead.",
      aiRationale: 'Anchors emotional shift before silence breaks.',
      aiSuggested: false,
      pacingScore: 88,
      characterIds: ['char-vera'],
      propIds: [],
    },
    {
      id: 'shot-lh-1-6',
      sceneId: 'scene-lh-1',
      shotCode: '1/6',
      order: 6,
      type: 'TWO-SHOT',
      lens: '35mm',
      aperture: 'T2.8',
      movement: 'CRANE',
      duration: 5.0,
      status: 'draft',
      assetId: 'asset-lh-1-6-v0',
      beatId: 'beat-lh-1-4',
      needsReview: true,
      reviewReason: 'Coat zipped vs unbuttoned discontinuity with 1/3.',
      scriptPassage: 'They face the salt-frosted window as the last orange bar slips off the sea.',
      cameraNote: 'Subtle 2ft elevation rise placing horizon band behind both heads.',
      compositionBlocking: 'Balanced two-shot separated by vertical window mullion.',
      lightingNote: 'Cold exterior twilight overtaking interior amber practical.',
      performanceNote: 'Shoulder tension softens slightly; shared silence.',
      dialogue: '',
      aiRationale: 'Visualizes divide and shared secret before storm escalates.',
      aiSuggested: true,
      pacingScore: 54,
      characterIds: ['char-vera', 'char-marcus'],
      propIds: [],
    },
    {
      id: 'shot-lh-2-1',
      sceneId: 'scene-lh-2',
      shotCode: '2/1',
      order: 7,
      type: 'WIDE',
      lens: '24mm',
      aperture: 'T4.0',
      movement: 'TRACK',
      duration: 4.0,
      status: 'approved',
      assetId: 'asset-lh-2-1-v0',
      altAssetId: 'asset-lh-2-1-v1',
      beatId: 'beat-lh-2-1',
      scriptPassage: 'EXT. LIGHTHOUSE CLIFFSIDE — NIGHT. White surf detonates against black basalt.',
      cameraNote: 'Low tracking lateral move along wet seawall.',
      compositionBlocking: 'Tower dominates right vertical third; storm surf fills lower frame.',
      lightingNote: 'Moonlight cyan-slate wash with periodic harbor beacon sweep.',
      performanceNote: 'No cast in frame; pure atmospheric transition.',
      dialogue: '',
      aiRationale: 'Re-establishes time jump into night squall.',
      aiSuggested: true,
      pacingScore: 76,
      characterIds: [],
      propIds: [],
    },
    {
      id: 'shot-lh-2-2',
      sceneId: 'scene-lh-2',
      shotCode: '2/2',
      order: 8,
      type: 'MS',
      lens: '35mm',
      aperture: 'T2.0',
      movement: 'HANDHELD',
      duration: 3.5,
      status: 'in_review',
      assetId: 'asset-lh-2-2-v0',
      beatId: 'beat-lh-2-1',
      scriptPassage: 'Marcus grips the rusted catwalk railing against wind-whipped rain.',
      cameraNote: 'Tight handheld shoulder rig reacting to wind gusts.',
      compositionBlocking: 'Marcus braced right third looking down toward boathouse.',
      lightingNote: 'Wet specular edge on wool collar from distant sodium dock flood.',
      performanceNote: 'Squinting against spray; urgent gesture down cliff.',
      dialogue: 'MARCUS: Patrol launch checks the lower cove at midnight.',
      aiRationale: 'Injects kinetic urgency into exterior sequence.',
      aiSuggested: true,
      pacingScore: 86,
      characterIds: ['char-marcus'],
      propIds: [],
    },
    {
      id: 'shot-lh-2-3',
      sceneId: 'scene-lh-2',
      shotCode: '2/3',
      order: 9,
      type: 'CU',
      lens: '50mm',
      aperture: 'T1.4',
      movement: 'HANDHELD',
      duration: 3.0,
      status: 'draft',
      assetId: 'asset-lh-2-3-v0',
      beatId: 'beat-lh-2-2',
      failed: true,
      failureReason: 'Render worker timeout on volumetric rain refraction pass.',
      needsReview: true,
      reviewReason: 'Frame generation failed; retry from Board or Jobs drawer.',
      scriptPassage: 'Vera shields a wavering tungsten flashlight beam with her gloved palm.',
      cameraNote: 'Shallow 50mm close-up inside rain spray; lens flare controlled.',
      compositionBlocking: 'Flashlight flare lower left grazing Vera damp cheek.',
      lightingNote: 'Practical 2900K torch core against pitch night rain.',
      performanceNote: 'Focused brow; listening beneath wind roar.',
      dialogue: 'VERA: Then we do not use the cove.',
      aiRationale: 'Holds intimacy despite chaotic storm soundscape.',
      aiSuggested: true,
      pacingScore: 72,
      characterIds: ['char-vera'],
      propIds: ['prop-revolver'],
    },
    {
      id: 'shot-lh-2-4',
      sceneId: 'scene-lh-2',
      shotCode: '2/4',
      order: 10,
      type: 'POV',
      lens: '24mm',
      aperture: 'T2.8',
      movement: 'HANDHELD',
      duration: 3.0,
      status: 'approved',
      assetId: 'asset-lh-2-4-v0',
      beatId: 'beat-lh-2-3',
      scriptPassage: 'The flashlight sweeps slick basalt steps down to a padlocked boathouse hatch.',
      cameraNote: 'Subjective walking POV descending slick stairs.',
      compositionBlocking: 'Torch cone cuts diagonal center into brass padlock.',
      lightingNote: 'Narrow hard practical pool; corners fall to pure black.',
      performanceNote: 'Measured downward cadence.',
      dialogue: '',
      aiRationale: 'Shows escape route obstacle from Vera POV.',
      aiSuggested: true,
      pacingScore: 68,
      characterIds: [],
      propIds: [],
    },
    {
      id: 'shot-lh-2-5',
      sceneId: 'scene-lh-2',
      shotCode: '2/5',
      order: 11,
      type: 'WIDE',
      lens: '50mm',
      aperture: 'T2.8',
      movement: 'PAN',
      duration: 4.5,
      status: 'draft',
      assetId: 'asset-lh-2-5-v0',
      beatId: 'beat-lh-2-3',
      scriptPassage: 'Below the headland, a patrol cutter searchlight grazes the fog bank.',
      cameraNote: 'Slow pan left-to-right tracking distant cutter beam.',
      compositionBlocking: 'Black cliff ridge lower third; sweeping searchlight above sea.',
      lightingNote: 'Harsh xenon beam diffusing through slate coastal fog.',
      performanceNote: 'Atmospheric tick-down cue.',
      dialogue: '',
      aiRationale: 'Externalizes ticking clock before final confrontation.',
      aiSuggested: true,
      pacingScore: 61,
      characterIds: [],
      propIds: [],
    },
    {
      id: 'shot-lh-3-1',
      sceneId: 'scene-lh-3',
      shotCode: '3/1',
      order: 12,
      type: 'WIDE',
      lens: '24mm',
      aperture: 'T2.8',
      movement: 'TILT',
      duration: 4.5,
      status: 'approved',
      assetId: 'asset-lh-3-1-v0',
      beatId: 'beat-lh-3-1',
      scriptPassage: 'INT. LANTERN GALLERY — PRE-DAWN. Cracked Fresnel prism glass catches blue sky.',
      cameraNote: 'Tilt down from fractured brass lens dome to Vera and Marcus.',
      compositionBlocking: 'Circular prism ribs frame both figures symmetrically.',
      lightingNote: 'Pre-dawn cool skylight contrasting residual lantern bounce.',
      performanceNote: 'Exhausted stillness at end of night.',
      dialogue: '',
      aiRationale: 'Establishes cathedral-like climax chamber.',
      aiSuggested: false,
      pacingScore: 52,
      characterIds: ['char-vera', 'char-marcus'],
      propIds: [],
    },
    {
      id: 'shot-lh-3-2',
      sceneId: 'scene-lh-3',
      shotCode: '3/2',
      order: 13,
      type: 'OTS',
      lens: '50mm',
      aperture: 'T2.0',
      movement: 'STATIC',
      duration: 4.0,
      status: 'in_review',
      assetId: 'asset-lh-3-2-v0',
      altAssetId: 'asset-lh-3-2-v1',
      beatId: 'beat-lh-3-2',
      scriptPassage: 'Marcus stands beside the dormant rotation gear, coat soaked through.',
      cameraNote: 'Over Vera shoulder through vertical prism edge.',
      compositionBlocking: 'Glass refraction streaks soft foreground left edge.',
      lightingNote: 'Soft pre-dawn cyan wrap with faint warm brass bounce.',
      performanceNote: 'Marcus sets cassette on cast-iron rail.',
      dialogue: 'MARCUS: Everything on that reel puts both of us on the pier.',
      aiRationale: 'Raises moral stakes ahead of handoff.',
      aiSuggested: true,
      pacingScore: 84,
      characterIds: ['char-vera', 'char-marcus'],
      propIds: [],
    },
    {
      id: 'shot-lh-3-3',
      sceneId: 'scene-lh-3',
      shotCode: '3/3',
      order: 14,
      type: 'CU',
      lens: '85mm',
      aperture: 'T1.4',
      movement: 'STATIC',
      duration: 3.5,
      status: 'approved',
      assetId: 'asset-lh-3-3-v0',
      beatId: 'beat-lh-3-2',
      scriptPassage: 'Marcus slides the salt-crusted brass cassette toward her.',
      cameraNote: 'CU hands and Marcus jaw line; shallow falloff.',
      compositionBlocking: 'Cassette sits sharp on lower third horizontal.',
      lightingNote: 'Muted overcast daylight edge.',
      performanceNote: 'Steady hand; final release of burden.',
      dialogue: '',
      aiRationale: 'Centers physical MacGuffin transfer.',
      aiSuggested: true,
      pacingScore: 78,
      characterIds: ['char-marcus'],
      propIds: [],
    },
    {
      id: 'shot-lh-3-4',
      sceneId: 'scene-lh-3',
      shotCode: '3/4',
      order: 15,
      type: 'INSERT',
      lens: '85mm',
      aperture: 'T2.0',
      movement: 'STATIC',
      duration: 2.5,
      status: 'locked',
      assetId: 'asset-lh-3-4-v0',
      beatId: 'beat-lh-3-3',
      scriptPassage: 'Vera strikes a single sulfur match against the damp Harbor View cover.',
      cameraNote: 'Tight insert; exposure locked for flame highlight.',
      compositionBlocking: 'Warm orange flame blooms center frame against dark oilskin.',
      lightingNote: 'Self-lit sulfur flare (2200K) overpowering cool gallery ambient.',
      performanceNote: 'Decisive strike; holds flame steady.',
      dialogue: 'VERA: Then we burn the pier first.',
      aiRationale: 'Callback to Scene 1 matchbook; resolves arc cleanly.',
      aiSuggested: false,
      pacingScore: 95,
      characterIds: ['char-vera'],
      propIds: ['prop-matchbook', 'prop-revolver'],
    },
    {
      id: 'shot-lh-3-5',
      sceneId: 'scene-lh-3',
      shotCode: '3/5',
      order: 16,
      type: 'WIDE',
      lens: '24mm',
      aperture: 'T4.0',
      movement: 'CRANE',
      duration: 6.0,
      status: 'approved',
      assetId: 'asset-lh-3-5-v0',
      beatId: 'beat-lh-3-3',
      scriptPassage: 'Pull back outside the lantern gallery as pale dawn breaks across empty Pacific water.',
      cameraNote: 'Continuous crane pull back through open gallery shutter.',
      compositionBlocking: 'Lighthouse shrinks toward lower left rule-of-thirds intersection.',
      lightingNote: 'Flat silver dawn horizon with tiny amber pinprick inside gallery.',
      performanceNote: 'Two silhouettes motionless inside glass cage.',
      dialogue: '',
      aiRationale: 'Symmetrical closing bookend mirroring opening silhouette.',
      aiSuggested: false,
      pacingScore: 46,
      characterIds: ['char-vera', 'char-marcus'],
      propIds: [],
    },
  ];

  return specs.map((s) => {
    const versions = [
      {
        id: `fv-${s.id}-1`,
        frameId: `frame-${s.id}`,
        versionNumber: 1,
        assetId: s.assetId,
        promptVersion: 'v2.1',
        modelName: 'demo-slate-engine',
        createdAt: '2026-12-10T16:00:00.000Z',
        createdBy: 'member-alex-rivera',
        note: 'Primary blocking slate',
      },
    ];
    if (s.altAssetId) {
      versions.push({
        id: `fv-${s.id}-2`,
        frameId: `frame-${s.id}`,
        versionNumber: 2,
        assetId: s.altAssetId,
        promptVersion: 'v2.2',
        modelName: 'demo-slate-engine',
        createdAt: '2026-12-11T11:20:00.000Z',
        createdBy: 'member-maya-lin',
        note: 'Alternate lens pass',
      });
    }

    return {
      id: s.id,
      projectId: 'proj-the-lighthouse',
      sceneId: s.sceneId,
      shotCode: s.shotCode,
      order: s.order,
      type: s.type,
      lens: s.lens,
      aperture: s.aperture,
      movement: s.movement,
      duration: s.duration,
      beatId: s.beatId,
      scriptPassage: s.scriptPassage,
      cameraNote: s.cameraNote,
      compositionBlocking: s.compositionBlocking,
      lightingNote: s.lightingNote,
      performanceNote: s.performanceNote,
      dialogue: s.dialogue,
      aiRationale: s.aiRationale,
      aiSuggested: s.aiSuggested,
      needsDirectorReview: Boolean(s.needsReview),
      reviewReason: s.reviewReason,
      pacingScore: s.pacingScore,
      characterIds: s.characterIds,
      propIds: s.propIds,
      locationId: 'loc-lighthouse',
      status: s.status,
      frame: {
        id: `frame-${s.id}`,
        shotId: s.id,
        activeVersionId: versions[0]!.id,
        versions,
        generationState: s.failed ? 'failed' : 'ready',
        failureReason: s.failureReason,
      },
    };
  });
}

function buildLighthouseAssets(shots: Shot[]): Asset[] {
  const pid = 'proj-the-lighthouse';
  const shotAssets = shots.flatMap((shot) =>
    shot.frame.versions.map((v, idx) =>
      makeAsset(
        v.assetId,
        pid,
        'shot_frame',
        `${shot.shotCode} (${shot.type})${idx > 0 ? ` Var ${idx + 1}` : ''}`,
        `/demo-assets/lighthouse/shots/shot-${shot.shotCode.replace('/', '-')}-v${idx}.jpg`
      )
    )
  );

  const entityAssets: Asset[] = [
    makeAsset('asset-vera-hero', pid, 'character_ref', 'Vera Hero Portrait', '/demo-assets/lighthouse/characters/vera-hero.jpg'),
    makeAsset('asset-vera-front', pid, 'character_ref', 'Vera Turnaround Front', '/demo-assets/lighthouse/characters/vera-front.jpg'),
    makeAsset('asset-vera-3qfront', pid, 'character_ref', 'Vera Turnaround 3/4 Front', '/demo-assets/lighthouse/characters/vera-3q-front.jpg'),
    makeAsset('asset-vera-side', pid, 'character_ref', 'Vera Turnaround Side', '/demo-assets/lighthouse/characters/vera-side.jpg'),
    makeAsset('asset-vera-3qback', pid, 'character_ref', 'Vera Turnaround 3/4 Back', '/demo-assets/lighthouse/characters/vera-3q-back.jpg'),
    makeAsset('asset-vera-back', pid, 'character_ref', 'Vera Turnaround Back', '/demo-assets/lighthouse/characters/vera-back.jpg'),
    makeAsset('asset-vera-expr-guarded', pid, 'character_ref', 'Vera Expression: Guarded', '/demo-assets/lighthouse/characters/vera-expr-guarded.jpg'),
    makeAsset('asset-vera-expr-relief', pid, 'character_ref', 'Vera Expression: Relief', '/demo-assets/lighthouse/characters/vera-expr-relief.jpg'),

    makeAsset('asset-marcus-hero', pid, 'character_ref', 'Marcus Hero Portrait', '/demo-assets/lighthouse/characters/marcus-hero.jpg'),
    makeAsset('asset-marcus-front', pid, 'character_ref', 'Marcus Turnaround Front', '/demo-assets/lighthouse/characters/marcus-front.jpg'),
    makeAsset('asset-marcus-3qfront', pid, 'character_ref', 'Marcus Turnaround 3/4 Front', '/demo-assets/lighthouse/characters/marcus-3q-front.jpg'),
    makeAsset('asset-marcus-side', pid, 'character_ref', 'Marcus Turnaround Side', '/demo-assets/lighthouse/characters/marcus-side.jpg'),
    makeAsset('asset-marcus-back', pid, 'character_ref', 'Marcus Turnaround Back', '/demo-assets/lighthouse/characters/marcus-back.jpg'),
    makeAsset('asset-marcus-expr-weary', pid, 'character_ref', 'Marcus Expression: Weary', '/demo-assets/lighthouse/characters/marcus-expr-weary.jpg'),

    makeAsset('asset-loc-lighthouse-int', pid, 'location_ref', 'Lighthouse Interior', '/demo-assets/lighthouse/locations/lighthouse-interior.jpg'),
    makeAsset('asset-loc-lighthouse-cliff', pid, 'location_ref', 'Cliffside Headland', '/demo-assets/lighthouse/locations/lighthouse-cliffside.jpg'),
    makeAsset('asset-loc-lighthouse-lantern', pid, 'location_ref', 'Lantern Gallery', '/demo-assets/lighthouse/locations/lighthouse-lantern-room.jpg'),

    makeAsset('asset-prop-matchbook', pid, 'prop_ref', 'Damp Matchbook', '/demo-assets/lighthouse/props/matchbook.jpg'),
    makeAsset('asset-prop-revolver', pid, 'prop_ref', 'Service Revolver', '/demo-assets/lighthouse/props/service-revolver.jpg'),

    makeAsset('asset-mood-lh-1', pid, 'mood_ref', 'Coastal Dusk Horizon', '/demo-assets/lighthouse/mood/coastal-dusk-horizon.jpg'),
    makeAsset('asset-mood-lh-2', pid, 'mood_ref', 'Tungsten Lantern Shadow', '/demo-assets/lighthouse/mood/tungsten-lantern-shadow.jpg'),
    makeAsset('asset-mood-lh-3', pid, 'mood_ref', 'Salt Glass Texture', '/demo-assets/lighthouse/mood/salt-glass-texture.jpg'),
  ];

  return [...shotAssets, ...entityAssets];
}

function buildLighthouseVersions(): ProjectVersionSnapshot[] {
  const labels: Array<[string, string, string, boolean]> = [
    ['Script Import', 'Initial Fountain import with 3 scenes.', 'member-alex-rivera', false],
    ['Scene Analysis Pass', 'Extracted 11 beats across Sc 1–3.', 'member-alex-rivera', false],
    ['Character Bible Draft', 'Added Vera & Marcus silhouettes and wardrobe specs.', 'member-maya-lin', false],
    ['Matchbook Prop Lock', 'Locked Harbour View matchbook continuity.', 'member-jordan-hale', false],
    ['Scene 1 Coverage Pass', 'Blocked 6 shots for dusk confrontation.', 'member-alex-rivera', false],
    ['2.39:1 Lens Spec', 'Standardized anamorphic prime progression.', 'member-maya-lin', false],
    ['Scene 2 Night Squall', 'Added exterior storm shots 2/1–2/5.', 'member-alex-rivera', false],
    ['Scene 3 Pre-Dawn Gallery', 'Added Fresnel gallery climax 3/1–3/5.', 'member-alex-rivera', false],
    ['Color & Grade Pass', 'Defined warm amber kick vs slate mist palette.', 'member-maya-lin', false],
    ['Animatic Assembly Cuts', 'Added Cut 02 Tension Pass & Cut 03 Director Select.', 'member-samira-patel', true],
    ['Board Rev 11', 'Locked 1/1 and 3/4; flagged 2/3 frame timeout.', 'member-alex-rivera', false],
  ];

  return labels.map(([label, summary, authorId, approvedOnly], i) => ({
    id: `pv-lh-${i + 1}`,
    projectId: 'proj-the-lighthouse',
    versionNumber: i + 1,
    label,
    authorId,
    createdAt: `2026-12-${String(2 + i).padStart(2, '0')}T10:30:00.000Z`,
    summary,
    diffItems: [summary],
    approvedOnly,
  }));
}

function buildLighthouseProject(): Project {
  const pid = 'proj-the-lighthouse';
  const shots = makeLighthouseShots();
  const assets = buildLighthouseAssets(shots);

  let cursor = 0;
  const videoClips = shots.map((shot) => {
    const clip = {
      id: `clip-lh-v1-${shot.id}`,
      trackId: 'track-lh-c1-v1',
      shotId: shot.id,
      label: `${shot.shotCode} ${shot.type}`,
      startSec: Number(cursor.toFixed(2)),
      durationSec: shot.duration,
    };
    cursor += shot.duration;
    return clip;
  });

  const dialogueClips = shots
    .map((shot, idx) => {
      const start = videoClips[idx]!.startSec;
      if (!shot.dialogue.trim()) return null;
      return {
        id: `clip-lh-a1-${shot.id}`,
        trackId: 'track-lh-c1-a1',
        shotId: shot.id,
        label: shot.dialogue,
        startSec: start,
        durationSec: shot.duration,
      };
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  // Cut 02: Tightened Tension Pass (0.85x durations)
  let c2Cursor = 0;
  const cut2Clips = shots.map((shot) => {
    const dur = Math.max(1.5, Number((shot.duration * 0.85).toFixed(1)));
    const clip = {
      id: `clip-lh-c2-${shot.id}`,
      trackId: 'track-lh-c2-v1',
      shotId: shot.id,
      label: `${shot.shotCode} ${shot.type}`,
      startSec: Number(c2Cursor.toFixed(2)),
      durationSec: dur,
    };
    c2Cursor += dur;
    return clip;
  });

  // Cut 03: Director Select Cut (approved + locked + key dramatic shots)
  const selectShots = shots.filter(
    (s) => s.status === 'approved' || s.status === 'locked' || s.id === 'shot-lh-1-4'
  );
  let c3Cursor = 0;
  const cut3Clips = selectShots.map((shot) => {
    const clip = {
      id: `clip-lh-c3-${shot.id}`,
      trackId: 'track-lh-c3-v1',
      shotId: shot.id,
      label: `${shot.shotCode} ${shot.type}`,
      startSec: Number(c3Cursor.toFixed(2)),
      durationSec: shot.duration,
    };
    c3Cursor += shot.duration;
    return clip;
  });

  const sc1Beats: SceneBeat[] = [
    {
      id: 'beat-lh-1-1',
      sceneId: 'scene-lh-1',
      order: 1,
      title: 'Threshold Entry',
      objective: 'Vera enters the derelict tower alert for ambush.',
      emotionalTransition: 'Guarded vigilance -> suspicion',
      scriptPassage: 'VERA stands in the doorway, backlit by dying amber light, and steps across peeling floorboards.',
      sourceKind: 'script_fact',
      needsDirectorReview: false,
    },
    {
      id: 'beat-lh-1-2',
      sceneId: 'scene-lh-1',
      order: 2,
      title: 'Matchbook Discovery',
      objective: 'Confirm Marcus passed through here recently.',
      emotionalTransition: 'Suspicion -> tactical proof',
      scriptPassage: 'Her gloved fingers lift a damp matchbook from the splintered shelf.',
      sourceKind: 'script_fact',
      needsDirectorReview: false,
    },
    {
      id: 'beat-lh-1-3',
      sceneId: 'scene-lh-1',
      order: 3,
      title: 'Marcus Emerges',
      objective: 'Establish uneasy truce without drawing weapons.',
      emotionalTransition: 'Hostile standoff -> reluctant truce',
      scriptPassage: 'MARCUS steps out from behind the spiral iron stair, grey-faced.',
      sourceKind: 'ai_suggestion',
      needsDirectorReview: true,
      reviewReason: 'Confirm 50mm OTS lens keeps Vera silhouette dominant.',
    },
    {
      id: 'beat-lh-1-4',
      sceneId: 'scene-lh-1',
      order: 4,
      title: 'Dusk Horizon Pause',
      objective: 'Share silence before night storm locks them inside.',
      emotionalTransition: 'Truce -> shared dread',
      scriptPassage: 'They face the salt-frosted window as the last orange bar slips off the sea.',
      sourceKind: 'ai_suggestion',
      needsDirectorReview: false,
    },
  ];

  const sc2Beats: SceneBeat[] = [
    {
      id: 'beat-lh-2-1',
      sceneId: 'scene-lh-2',
      order: 1,
      title: 'Squall Watch',
      objective: 'Spot patrol launch sealing the sea exit.',
      emotionalTransition: 'Containment -> urgency',
      scriptPassage: 'Marcus grips the rusted catwalk railing against wind-whipped rain.',
      sourceKind: 'script_fact',
      needsDirectorReview: false,
    },
    {
      id: 'beat-lh-2-2',
      sceneId: 'scene-lh-2',
      order: 2,
      title: 'Flashlight Pivot',
      objective: 'Vera rejects the cove escape route.',
      emotionalTransition: 'Urgency -> resolve',
      scriptPassage: 'Vera shields a wavering tungsten flashlight beam with her gloved palm.',
      sourceKind: 'ai_suggestion',
      needsDirectorReview: true,
      reviewReason: 'Shot 2/3 failed render; confirm torch color temp.',
    },
    {
      id: 'beat-lh-2-3',
      sceneId: 'scene-lh-2',
      order: 3,
      title: 'Cutter Sweep',
      objective: 'Show ticking clock closing in from the headland.',
      emotionalTransition: 'Resolve -> entrapment',
      scriptPassage: 'Below the headland, a patrol cutter searchlight grazes the fog bank.',
      sourceKind: 'script_fact',
      needsDirectorReview: false,
    },
  ];

  const sc3Beats: SceneBeat[] = [
    {
      id: 'beat-lh-3-1',
      sceneId: 'scene-lh-3',
      order: 1,
      title: 'Gallery Sanctuary',
      objective: 'Reach pre-dawn vantage inside broken Fresnel housing.',
      emotionalTransition: 'Exhaustion -> clarity',
      scriptPassage: 'Cracked Fresnel prism glass catches blue sky.',
      sourceKind: 'script_fact',
      needsDirectorReview: false,
    },
    {
      id: 'beat-lh-3-2',
      sceneId: 'scene-lh-3',
      order: 2,
      title: 'Cassette Transfer',
      objective: 'Marcus hands over incriminating harbor audio reel.',
      emotionalTransition: 'Burden -> surrender',
      scriptPassage: 'Marcus slides the salt-crusted brass cassette toward her.',
      sourceKind: 'script_fact',
      needsDirectorReview: false,
    },
    {
      id: 'beat-lh-3-3',
      sceneId: 'scene-lh-3',
      order: 3,
      title: 'Sulfur Match Pact',
      objective: 'Vera commits to destroying the cover-up first.',
      emotionalTransition: 'Doubt -> irreversible pact',
      scriptPassage: 'Vera strikes a single sulfur match against the damp Harbor View cover.',
      sourceKind: 'ai_suggestion',
      needsDirectorReview: false,
    },
  ];

  const sc1Warnings: ContinuityWarning[] = [
    {
      id: 'cw-lh-1',
      sceneId: 'scene-lh-1',
      severity: 'warning',
      message: 'Vera oilskin collar buttoned in shot 1/3 vs unbuttoned in shot 1/6.',
      affectedShotIds: ['shot-lh-1-3', 'shot-lh-1-6'],
      resolved: false,
    },
  ];

  const sc2Warnings: ContinuityWarning[] = [
    {
      id: 'cw-lh-2',
      sceneId: 'scene-lh-2',
      severity: 'info',
      message: 'Wet hair & wool saturation must carry from catwalk (2/2) into pre-dawn gallery (3/1).',
      affectedShotIds: ['shot-lh-2-2', 'shot-lh-3-1'],
      resolved: false,
    },
  ];

  const comments: Comment[] = [
    {
      id: 'cmt-lh-1',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-lh-1-4',
      authorId: 'member-maya-lin',
      body: '@alexrivera The practical bounce on Marcus shoulder feels 200K too warm in 1/4. Cool down toward slate?',
      mentions: ['member-alex-rivera'],
      timestampSec: 12.0,
      annotation: { id: 'ann-1', kind: 'pin', x: 62, y: 42, label: 'Shoulder key bounce' },
      resolved: false,
      createdAt: '2026-12-11T15:10:00.000Z',
    },
    {
      id: 'cmt-lh-2',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-lh-1-4',
      parentId: 'cmt-lh-1',
      authorId: 'member-alex-rivera',
      body: '@mayalin Agreed — pull practical down 200K so his face stays colder than Vera dusk rim.',
      mentions: ['member-maya-lin'],
      resolved: false,
      createdAt: '2026-12-11T15:42:00.000Z',
    },
    {
      id: 'cmt-lh-3',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-lh-1-3',
      authorId: 'member-samira-patel',
      body: '@jordanhale Coat cuff shows brass button in 1/3 insert, check against 1/6 two-shot.',
      mentions: ['member-jordan-hale'],
      timestampSec: 8.5,
      annotation: { id: 'ann-2', kind: 'rect', x: 24, y: 58, width: 22, height: 18, label: 'Cuff detail' },
      resolved: false,
      createdAt: '2026-12-11T17:05:00.000Z',
    },
    {
      id: 'cmt-lh-4',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-lh-2-3',
      authorId: 'member-alex-rivera',
      body: 'Volumetric rain refraction pass timed out on 2/3 — keep 50mm T1.4 blocking intact on retry.',
      mentions: [],
      timestampSec: 31.0,
      resolved: false,
      createdAt: '2026-12-12T08:45:00.000Z',
    },
    {
      id: 'cmt-lh-5',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-lh-3-4',
      authorId: 'member-elena-brooks',
      body: 'Sulfur flare insert is locked for handoff. @samirapatel please mirror in Cut 03.',
      mentions: ['member-samira-patel'],
      timestampSec: 52.0,
      resolved: true,
      createdAt: '2026-12-12T09:10:00.000Z',
    },
    {
      id: 'cmt-lh-6',
      projectId: pid,
      targetType: 'animatic',
      targetId: 'cut-lh-2',
      authorId: 'member-samira-patel',
      body: '@alexrivera Tightened Tension Pass shaves 9.1s across Scenes 1–3; pacing spike hits cleaner at 3/4.',
      mentions: ['member-alex-rivera'],
      timestampSec: 44.2,
      resolved: false,
      createdAt: '2026-12-12T09:40:00.000Z',
    },
  ];

  const approvals: Approval[] = [
    {
      id: 'app-lh-1',
      projectId: pid,
      targetType: 'shot',
      targetId: 'shot-lh-1-1',
      status: 'locked',
      actorId: 'member-alex-rivera',
      note: 'Threshold composition locked for camera prep.',
      createdAt: '2026-12-10T18:00:00.000Z',
    },
    {
      id: 'app-lh-2',
      projectId: pid,
      targetType: 'prop',
      targetId: 'prop-matchbook',
      status: 'locked',
      actorId: 'member-jordan-hale',
      note: 'Art dept matchbook artwork signed off.',
      createdAt: '2026-12-11T09:15:00.000Z',
    },
    {
      id: 'app-lh-3',
      projectId: pid,
      targetType: 'character',
      targetId: 'char-vera',
      status: 'approved',
      actorId: 'member-alex-rivera',
      note: 'Vera turnaround & brow scar notes approved.',
      createdAt: '2026-12-11T12:00:00.000Z',
    },
  ];

  const shareLinks: ShareLink[] = [
    {
      id: 'sl-lh-1',
      projectId: pid,
      label: 'DP & Art Dept Review — Rev 11',
      token: 'lh-rev11-dp-9f4a',
      scope: 'project',
      role: 'comment',
      expiresAt: '2026-12-26T23:59:00.000Z',
      passwordProtected: true,
      passcodeHash: hashSharePasscode('lighthouse24'),
      revoked: false,
      usageCount: 3,
      lastOpenedAt: '2026-12-12T09:50:00.000Z',
      createdBy: 'member-alex-rivera',
      createdAt: '2026-12-12T09:35:00.000Z',
    },
    {
      id: 'sl-lh-2',
      projectId: pid,
      label: 'Early Script Breakdown Share (Expired)',
      token: 'lh-rev04-old-2c1b',
      scope: 'project',
      role: 'view',
      expiresAt: '2026-12-08T23:59:00.000Z',
      passwordProtected: false,
      revoked: true,
      usageCount: 7,
      lastOpenedAt: '2026-12-08T19:00:00.000Z',
      createdBy: 'member-jordan-hale',
      createdAt: '2026-12-04T14:00:00.000Z',
    },
  ];

  const exportsHistory: ExportRecord[] = [
    {
      id: 'exp-lh-1',
      projectId: pid,
      kind: 'storyboard_pdf',
      fileName: 'The_Lighthouse_Storyboard_Rev10.pdf',
      createdBy: 'member-jordan-hale',
      createdAt: '2026-12-11T19:00:00.000Z',
      shotCount: 16,
      boardRevision: 10,
    },
    {
      id: 'exp-lh-2',
      projectId: pid,
      kind: 'shotlist_xlsx',
      fileName: 'The_Lighthouse_Camera_ShotList_Rev11.xlsx',
      createdBy: 'member-maya-lin',
      createdAt: '2026-12-12T09:00:00.000Z',
      shotCount: 16,
      boardRevision: 11,
    },
    {
      id: 'exp-lh-3',
      projectId: pid,
      kind: 'crew_onesheet',
      fileName: 'The_Lighthouse_Crew_OneSheet_Rev11.pdf',
      createdBy: 'member-alex-rivera',
      createdAt: '2026-12-12T09:45:00.000Z',
      shotCount: 16,
      boardRevision: 11,
    },
  ];

  const scriptElements = parseFountainElements(LIGHTHOUSE_FOUNTAIN_V3, [
    { heading: 'INT. ABANDONED LIGHTHOUSE', sceneId: 'scene-lh-1' },
    { heading: 'EXT. LIGHTHOUSE CLIFFSIDE', sceneId: 'scene-lh-2' },
    { heading: 'INT. LANTERN GALLERY', sceneId: 'scene-lh-3' },
  ]);

  return {
    id: pid,
    workspaceId: 'ws-demo-studio',
    title: 'The Lighthouse',
    logline:
      'A coastal detective confronts the informant she thought she buried inside a storm-beaten lighthouse.',
    genre: 'Neo-Noir Thriller',
    aspectRatio: '2.39:1',
    lifecycleState: 'in_development',
    boardRevision: 11,
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-12-12T10:00:00.000Z',
    script: {
      id: 'script-lh',
      projectId: pid,
      title: 'The Lighthouse',
      format: 'fountain',
      currentVersionId: 'sv-lh-3',
      rawText: LIGHTHOUSE_FOUNTAIN_V3,
      confirmed: true,
      elements: scriptElements,
      versions: [
        {
          id: 'sv-lh-1',
          scriptId: 'script-lh',
          versionNumber: 1,
          label: 'Initial Fountain Import',
          authorId: 'member-alex-rivera',
          createdAt: '2026-11-28T11:00:00.000Z',
          rawText:
            "INT. ABANDONED LIGHTHOUSE - DUSK\n\nVERA (40s, weathered, sharp-eyed) stands in the doorway, backlit by dying amber light. She surveys the room — dust, rot, something wrong.\n\nVERA\n(quiet)\nHow?\n\nMARCUS\nYou got my message.\n\nVERA\nI thought you were dead.\n\nMARCUS\nI am. You're the only one who knows it.",
          summary: 'Scene 1 opening draft imported.',
          diffHighlights: ['Added Vera threshold opening lines'],
        },
        {
          id: 'sv-lh-2',
          scriptId: 'script-lh',
          versionNumber: 2,
          label: 'Blue Pages — Cliffside Storm',
          authorId: 'member-alex-rivera',
          createdAt: '2026-12-04T15:20:00.000Z',
          rawText: LIGHTHOUSE_FOUNTAIN_V3.split('\n\nINT. LANTERN GALLERY - PRE-DAWN')[0] ?? LIGHTHOUSE_FOUNTAIN_V3,
          summary: 'Added Scene 2 cliffside storm confrontation.',
          diffHighlights: ['Added Scene 2 squall dialogue', 'Tightened boathouse flashlight beat'],
        },
        {
          id: 'sv-lh-3',
          scriptId: 'script-lh',
          versionNumber: 3,
          label: 'Shooting Draft (Pink)',
          authorId: 'member-alex-rivera',
          createdAt: '2026-12-10T10:00:00.000Z',
          rawText: LIGHTHOUSE_FOUNTAIN_V3,
          summary: 'Locked matchbook callback in Lantern Gallery pre-dawn climax.',
          diffHighlights: ['Added Scene 3 cassette handoff & sulfur match burn'],
        },
      ],
      detectedCast: ['VERA', 'MARCUS'],
      detectedLocations: ['ABANDONED LIGHTHOUSE', 'LIGHTHOUSE CLIFFSIDE', 'LANTERN GALLERY'],
      detectedProps: ['DAMP MATCHBOOK', 'SERVICE REVOLVER', 'BRASS CASSETTE'],
      pageCount: 4,
    },
    scenes: [
      {
        id: 'scene-lh-1',
        projectId: pid,
        sceneNumber: '1',
        slugline: 'INT. ABANDONED LIGHTHOUSE — DUSK',
        interiorExterior: 'INT',
        locationName: 'Abandoned Lighthouse',
        timeOfDay: 'DUSK',
        summary: 'Vera enters at dusk, recovers a damp matchbook, and discovers Marcus alive.',
        aiSummary:
          'Slow-burn threshold entry anchored by a single 3200K horizon rim. Reveal of Marcus relies on depth separation behind the spiral iron stair before moving into ECU eye-line.',
        aiTags: ['neo-noir', 'dusk', 'confrontation'],
        mood: 'Tense, isolated, amber horizon',
        confirmedCastIds: ['char-vera', 'char-marcus'],
        locationId: 'loc-lighthouse',
        propIds: ['prop-matchbook', 'prop-revolver'],
        scriptStartLine: 6,
        scriptEndLine: 26,
        beats: sc1Beats,
        continuityWarnings: sc1Warnings,
        status: 'in_review',
      },
      {
        id: 'scene-lh-2',
        projectId: pid,
        sceneNumber: '2',
        slugline: 'EXT. LIGHTHOUSE CLIFFSIDE — NIGHT',
        interiorExterior: 'EXT',
        locationName: 'Cliffside Headland',
        timeOfDay: 'NIGHT',
        summary: 'During a night squall, Marcus and Vera spot the harbor patrol launch below.',
        aiSummary:
          'Kinetic handheld sequence built around wind spray, sodium dock spill, and subjective flashlight beam descending basalt steps.',
        aiTags: ['night', 'storm', 'urgency'],
        mood: 'Kinetic, wet basalt, searchlight tension',
        confirmedCastIds: ['char-vera', 'char-marcus'],
        locationId: 'loc-lighthouse',
        propIds: ['prop-revolver'],
        scriptStartLine: 27,
        scriptEndLine: 44,
        beats: sc2Beats,
        continuityWarnings: sc2Warnings,
        status: 'draft',
      },
      {
        id: 'scene-lh-3',
        projectId: pid,
        sceneNumber: '3',
        slugline: 'INT. LANTERN GALLERY — PRE-DAWN',
        interiorExterior: 'INT',
        locationName: 'Lantern Gallery',
        timeOfDay: 'PRE-DAWN',
        summary: 'Inside the fractured Fresnel gallery, Marcus surrenders the brass cassette.',
        aiSummary:
          'Cool silver pre-dawn containment broken only by the 2200K sulfur match insert in 3/4, pulling back to mirror the opening isolation.',
        aiTags: ['pre-dawn', 'climax', 'resolution'],
        mood: 'Cold silver dawn, single sulfur flame',
        confirmedCastIds: ['char-vera', 'char-marcus'],
        locationId: 'loc-lighthouse',
        propIds: ['prop-matchbook', 'prop-revolver'],
        scriptStartLine: 45,
        scriptEndLine: 61,
        beats: sc3Beats,
        continuityWarnings: [],
        status: 'approved',
      },
    ],
    shots,
    characters: [
      {
        id: 'char-vera',
        projectId: pid,
        name: 'Vera',
        roleInStory: 'Lead Detective',
        identitySummary: '40s, weathered coastal detective, sharp-eyed, faint scar above left eyebrow.',
        heightScale: '5ft 8in / 173cm',
        physicalTraits: ['Left brow scar', 'Damp tied-back dark hair', 'Calloused shooting hand'],
        pinnedContinuityNotes: [
          'Keep left eyebrow scar clearly visible in CU/ECU frames',
          'Coat collar must stay buttoned from Sc 1/3 through Sc 1/6',
        ],
        wardrobeBreakdown: [
          { item: 'Charcoal Oilskin Coat', material: 'Waxed cotton', note: 'Salt-darkened lower hem' },
          { item: 'Storm Boots', material: 'Oiled leather', note: 'Mud-flecked soles' },
          { item: 'Leather Cross-Draw Holster', material: 'Distressed calfskin', note: 'Left hip placement' },
        ],
        textureNotes: ['Matte wet waxed cotton', 'Cool salt mist on skin'],
        references: [
          { id: 'cref-v-hero', characterId: 'char-vera', angle: 'hero_portrait', label: 'Hero Portrait', assetId: 'asset-vera-hero', notes: 'Primary lighting & brow scar key.', approved: true },
          { id: 'cref-v-front', characterId: 'char-vera', angle: 'front', label: 'Front', assetId: 'asset-vera-front', notes: 'Full oilskin silhouette.', approved: true },
          { id: 'cref-v-3qf', characterId: 'char-vera', angle: 'three_quarter_front', label: '3/4 Front', assetId: 'asset-vera-3qfront', notes: 'Holster & lapel drape.', approved: true },
          { id: 'cref-v-side', characterId: 'char-vera', angle: 'side', label: 'Side', assetId: 'asset-vera-side', notes: 'Tied hair profile.', approved: true },
          { id: 'cref-v-3qb', characterId: 'char-vera', angle: 'three_quarter_back', label: '3/4 Back', assetId: 'asset-vera-3qback', notes: 'Shoulder seam weathering.', approved: false },
          { id: 'cref-v-back', characterId: 'char-vera', angle: 'back', label: 'Back', assetId: 'asset-vera-back', notes: 'Rear hem & boot heels.', approved: true },
          { id: 'cref-v-ex1', characterId: 'char-vera', angle: 'expression', label: 'Expr: Guarded', assetId: 'asset-vera-expr-guarded', notes: 'Tight jaw, shadowed rim.', approved: true },
          { id: 'cref-v-ex2', characterId: 'char-vera', angle: 'expression', label: 'Expr: Relief', assetId: 'asset-vera-expr-relief', notes: 'Softened amber catchlight.', approved: true },
        ],
        appearances: [
          {
            id: 'app-v-1',
            characterId: 'char-vera',
            sceneId: 'scene-lh-1',
            wardrobe: 'Charcoal oilskin coat (dry shoulders, damp hem), leather gloves',
            condition: 'Alert, dry hair at entry',
            propsCarried: ['Service Revolver', 'Damp Matchbook (picked up 1/3)'],
            continuityNotes: 'Matchbook goes into right coat pocket after 1/3.',
          },
          {
            id: 'app-v-2',
            characterId: 'char-vera',
            sceneId: 'scene-lh-2',
            wardrobe: 'Charcoal oilskin coat (soaked), collar turned up',
            condition: 'Rain-lashed, stray hair strands across cheek',
            propsCarried: ['Tungsten Flashlight', 'Service Revolver'],
            continuityNotes: 'Shields beam with left gloved palm.',
          },
          {
            id: 'app-v-3',
            characterId: 'char-vera',
            sceneId: 'scene-lh-3',
            wardrobe: 'Charcoal oilskin coat (damp, salt-crusted cuffs)',
            condition: 'Exhausted, calm resolve',
            propsCarried: ['Damp Matchbook', 'Service Revolver'],
            continuityNotes: 'Strikes sulfur match in 3/4 with right hand.',
          },
        ],
        approvalStatus: 'approved',
        updatedAt: '2026-12-11T12:00:00.000Z',
      },
      {
        id: 'char-marcus',
        projectId: pid,
        name: 'Marcus',
        roleInStory: 'Informant',
        identitySummary: '50s, gaunt former harbor clerk, grey beard stubble, salt-stained navy peacoat.',
        heightScale: '5ft 11in / 180cm',
        physicalTraits: ['Grey beard stubble', 'Crooked nose bridge', 'Slight forward stoop'],
        pinnedContinuityNotes: [
          'Right sleeve cuff torn 1.5 inches along seam',
          'Keep hands visible whenever stepping out of shadow in Sc 1/4',
        ],
        wardrobeBreakdown: [
          { item: 'Navy Wool Peacoat', material: 'Heavy melton wool', note: 'Frayed hem, torn right cuff' },
          { item: 'Fisherman Knit Sweater', material: 'Coarse slate wool', note: 'Visible at collar' },
        ],
        textureNotes: ['Coarse wet melton wool', 'Hollow under-eye shadow'],
        references: [
          { id: 'cref-m-hero', characterId: 'char-marcus', angle: 'hero_portrait', label: 'Hero Portrait', assetId: 'asset-marcus-hero', notes: 'Gaunt side-key profile.', approved: true },
          { id: 'cref-m-front', characterId: 'char-marcus', angle: 'front', label: 'Front', assetId: 'asset-marcus-front', notes: 'Peacoat + knit collar.', approved: true },
          { id: 'cref-m-3qf', characterId: 'char-marcus', angle: 'three_quarter_front', label: '3/4 Front', assetId: 'asset-marcus-3qfront', notes: 'Stooped posture.', approved: false },
          { id: 'cref-m-side', characterId: 'char-marcus', angle: 'side', label: 'Side', assetId: 'asset-marcus-side', notes: 'Crooked nose bridge.', approved: true },
          { id: 'cref-m-back', characterId: 'char-marcus', angle: 'back', label: 'Back', assetId: 'asset-marcus-back', notes: 'Frayed peacoat hem.', approved: false },
          { id: 'cref-m-ex1', characterId: 'char-marcus', angle: 'expression', label: 'Expr: Weary', assetId: 'asset-marcus-expr-weary', notes: 'Resigned under tungsten.', approved: true },
        ],
        appearances: [
          {
            id: 'app-m-1',
            characterId: 'char-marcus',
            sceneId: 'scene-lh-1',
            wardrobe: 'Navy wool peacoat, damp at shoulders',
            condition: 'Grey-faced, shivering slightly',
            propsCarried: [],
            continuityNotes: 'Conceals brass cassette inside left inner pocket.',
          },
          {
            id: 'app-m-2',
            characterId: 'char-marcus',
            sceneId: 'scene-lh-2',
            wardrobe: 'Navy peacoat drenched in gale',
            condition: 'Wind-whipped, bracing iron rail',
            propsCarried: [],
            continuityNotes: 'Maintain saturated collar into Scene 3.',
          },
          {
            id: 'app-m-3',
            characterId: 'char-marcus',
            sceneId: 'scene-lh-3',
            wardrobe: 'Navy peacoat still damp through shoulders',
            condition: 'Resigned stillness',
            propsCarried: ['Brass Cassette'],
            continuityNotes: 'Slides cassette across iron rail in 3/3.',
          },
        ],
        approvalStatus: 'in_review',
        updatedAt: '2026-12-11T14:20:00.000Z',
      },
    ],
    locations: [
      {
        id: 'loc-lighthouse',
        projectId: pid,
        name: 'Abandoned Lighthouse',
        description: 'Timber threshold, spiral iron stair, basalt cliffside catwalk, fractured Fresnel gallery.',
        architectureNotes: '1920s coastal masonry tower, cast-iron spiral stair, tarnished brass prism cage.',
        lightingMotifs: 'Warm amber dusk break (3200K) transitioning to cyan gale and pre-dawn silver.',
        assetIds: ['asset-loc-lighthouse-int', 'asset-loc-lighthouse-cliff', 'asset-loc-lighthouse-lantern'],
        continuityNotes: [
          'Keep salt condensation & frost across upper gallery glass panes',
          'Practical lantern stays stage-left of spiral stair throughout Scene 1',
        ],
        approvalStatus: 'approved',
      },
    ],
    props: [
      {
        id: 'prop-matchbook',
        projectId: pid,
        name: 'Damp Matchbook',
        description: 'Faded Harbour View diner matchbook with handwritten number inside cover flap.',
        materialNotes: 'Water-stained cardboard cover, 4 remaining sulfur matches.',
        assetId: 'asset-prop-matchbook',
        continuityNotes: ['Picked up from shelf in 1/3; single sulfur strike in 3/4'],
        approvalStatus: 'locked',
      },
      {
        id: 'prop-revolver',
        projectId: pid,
        name: 'Service Revolver',
        description: 'Matte blued steel detective sidearm in worn leather cross-draw retention holster.',
        materialNotes: 'Worn calfskin + matte blued steel.',
        assetId: 'asset-prop-revolver',
        continuityNotes: ['Remains holstered left hip throughout Scenes 1–3'],
        approvalStatus: 'approved',
      },
    ],
    styleGuide: {
      id: 'sg-lighthouse',
      projectId: pid,
      visualTone: 'Muted coastal neo-noir punctuated by restrained amber practicals.',
      lightingLanguage: 'Single motivated key; deep shadow retention.',
      lensLanguage: '24mm / 35mm / 50mm / 85mm anamorphic prime progression.',
      colorGradeNotes: 'Desaturated neutral slate shadow floor; warm tungsten highlights.',
      palette: [
        { hex: '#E8A33D', label: 'Lantern Amber' },
        { hex: '#8B5A2B', label: 'Warm Timber' },
        { hex: '#34343A', label: 'Slate Mist' },
        { hex: '#1B1B1D', label: 'Graphite Core' },
        { hex: '#7BA3CC', label: 'Pre-Dawn Blue' },
        { hex: '#D9645E', label: 'Sulfur Flare' },
      ],
      referenceAssetIds: ['asset-mood-lh-1', 'asset-mood-lh-2', 'asset-mood-lh-3'],
      approvalStatus: 'approved',
    },
    sceneStates: [
      {
        id: 'ss-lh-1',
        sceneId: 'scene-lh-1',
        timeOfDay: 'Dusk (17:45)',
        weather: 'Calm coastal haze before front',
        lightingCondition: 'Low 3200K sunset break + single interior tungsten lantern',
        blockingNotes: 'Vera enters center doorway; Marcus concealed behind spiral stair.',
        characterPositions: [
          { characterId: 'char-vera', position: 'Threshold -> timber shelf -> window' },
          { characterId: 'char-marcus', position: 'Behind iron stair -> center shadow' },
        ],
      },
      {
        id: 'ss-lh-2',
        sceneId: 'scene-lh-2',
        timeOfDay: 'Night (23:50)',
        weather: 'Driving rain squall, 35kt wind',
        lightingCondition: 'Cyan moonlight wash + sodium harbor spill + flashlight cone',
        blockingNotes: 'Braced along rusted outer catwalk descending toward boathouse.',
        characterPositions: [
          { characterId: 'char-vera', position: 'Catwalk steps behind Marcus' },
          { characterId: 'char-marcus', position: 'Outer railing overlooking cove' },
        ],
      },
      {
        id: 'ss-lh-3',
        sceneId: 'scene-lh-3',
        timeOfDay: 'Pre-Dawn (05:15)',
        weather: 'Clearing fog bank',
        lightingCondition: 'Flat silver pre-dawn skylight + 2200K sulfur flare',
        blockingNotes: 'Symmetrical placement flanking dormant Fresnel rotation gear.',
        characterPositions: [
          { characterId: 'char-vera', position: 'East prism rib facing Marcus' },
          { characterId: 'char-marcus', position: 'West rotation gear beside rail' },
        ],
      },
    ],
    animaticCuts: [
      {
        id: 'cut-lh-1',
        projectId: pid,
        name: 'Cut 01 — Board Assembly',
        fps: 24,
        updatedAt: '2026-12-12T09:30:00.000Z',
        markers: [
          { id: 'mk-1', timeSec: 0, label: 'Sc 1 Dusk', color: '#E8A33D' },
          { id: 'mk-2', timeSec: 22.5, label: 'Sc 2 Squall', color: '#7BA3CC' },
          { id: 'mk-3', timeSec: 40.5, label: 'Sc 3 Pre-Dawn', color: '#59B36E' },
        ],
        tracks: [
          {
            id: 'track-lh-c1-v1',
            cutId: 'cut-lh-1',
            kind: 'video',
            label: 'V1 · Board',
            muted: false,
            solo: false,
            volume: 1,
            clips: videoClips,
          },
          {
            id: 'track-lh-c1-a1',
            cutId: 'cut-lh-1',
            kind: 'dialogue',
            label: 'A1 · Dialogue',
            muted: false,
            solo: false,
            volume: 0.92,
            clips: dialogueClips,
          },
          {
            id: 'track-lh-c1-a2',
            cutId: 'cut-lh-1',
            kind: 'sfx',
            label: 'A2 · Foley & Match',
            muted: false,
            solo: false,
            volume: 0.78,
            clips: [
              { id: 'clip-c1-sfx-1', trackId: 'track-lh-c1-a2', label: 'Boots on Timber', startSec: 4.5, durationSec: 3.5 },
              { id: 'clip-c1-sfx-2', trackId: 'track-lh-c1-a2', label: 'Sulfur Match Strike', startSec: 53.0, durationSec: 2.5 },
            ],
          },
          {
            id: 'track-lh-c1-a3',
            cutId: 'cut-lh-1',
            kind: 'ambience',
            label: 'A3 · Surf & Gale',
            muted: false,
            solo: false,
            volume: 0.65,
            clips: [
              { id: 'clip-c1-amb-1', trackId: 'track-lh-c1-a3', label: 'Coastal Swell & Wind', startSec: 0, durationSec: Number(cursor.toFixed(2)) },
            ],
          },
          {
            id: 'track-lh-c1-a4',
            cutId: 'cut-lh-1',
            kind: 'music',
            label: 'A4 · Low Cello Drone',
            muted: false,
            solo: false,
            volume: 0.55,
            clips: [
              { id: 'clip-c1-mus-1', trackId: 'track-lh-c1-a4', label: 'Tension Pulse Cue', startSec: 10.5, durationSec: 45.0 },
            ],
          },
        ],
      },
      {
        id: 'cut-lh-2',
        projectId: pid,
        name: 'Cut 02 — Tightened Tension Pass',
        fps: 24,
        updatedAt: '2026-12-12T09:42:00.000Z',
        markers: [
          { id: 'mk-c2-1', timeSec: 0, label: 'Cold Open', color: '#E8A33D' },
          { id: 'mk-c2-2', timeSec: 19.1, label: 'Gale Shift', color: '#7BA3CC' },
          { id: 'mk-c2-3', timeSec: 34.4, label: 'Gallery Turn', color: '#59B36E' },
        ],
        tracks: [
          {
            id: 'track-lh-c2-v1',
            cutId: 'cut-lh-2',
            kind: 'video',
            label: 'V1 · Board',
            muted: false,
            solo: false,
            volume: 1,
            clips: cut2Clips,
          },
          {
            id: 'track-lh-c2-a1',
            cutId: 'cut-lh-2',
            kind: 'dialogue',
            label: 'A1 · Dialogue',
            muted: false,
            solo: false,
            volume: 0.94,
            clips: dialogueClips.map((c, i) => ({
              ...c,
              id: `clip-lh-c2-a1-${i}`,
              trackId: 'track-lh-c2-a1',
              startSec: Number((c.startSec * 0.85).toFixed(2)),
              durationSec: Math.max(1.5, Number((c.durationSec * 0.85).toFixed(1))),
            })),
          },
          {
            id: 'track-lh-c2-a2',
            cutId: 'cut-lh-2',
            kind: 'sfx',
            label: 'A2 · Foley',
            muted: false,
            solo: false,
            volume: 0.8,
            clips: [],
          },
          {
            id: 'track-lh-c2-a3',
            cutId: 'cut-lh-2',
            kind: 'ambience',
            label: 'A3 · Surf & Gale',
            muted: false,
            solo: false,
            volume: 0.6,
            clips: [
              { id: 'clip-c2-amb-1', trackId: 'track-lh-c2-a3', label: 'Tightened Gale Bed', startSec: 0, durationSec: Number(c2Cursor.toFixed(2)) },
            ],
          },
          {
            id: 'track-lh-c2-a4',
            cutId: 'cut-lh-2',
            kind: 'music',
            label: 'A4 · Score Temp',
            muted: true,
            solo: false,
            volume: 0.5,
            clips: [],
          },
        ],
      },
      {
        id: 'cut-lh-3',
        projectId: pid,
        name: 'Cut 03 — Director Select Cut',
        fps: 24,
        updatedAt: '2026-12-12T09:55:00.000Z',
        markers: [
          { id: 'mk-c3-1', timeSec: 0, label: 'Approved Selects', color: '#59B36E' },
          { id: 'mk-c3-2', timeSec: 28.0, label: 'Sulfur Climax', color: '#E8A33D' },
        ],
        tracks: [
          {
            id: 'track-lh-c3-v1',
            cutId: 'cut-lh-3',
            kind: 'video',
            label: 'V1 · Selects',
            muted: false,
            solo: false,
            volume: 1,
            clips: cut3Clips,
          },
          {
            id: 'track-lh-c3-a1',
            cutId: 'cut-lh-3',
            kind: 'dialogue',
            label: 'A1 · Dialogue',
            muted: false,
            solo: false,
            volume: 0.95,
            clips: [],
          },
          {
            id: 'track-lh-c3-a2',
            cutId: 'cut-lh-3',
            kind: 'sfx',
            label: 'A2 · Foley',
            muted: false,
            solo: false,
            volume: 0.75,
            clips: [],
          },
          {
            id: 'track-lh-c3-a3',
            cutId: 'cut-lh-3',
            kind: 'ambience',
            label: 'A3 · Room Tone',
            muted: false,
            solo: false,
            volume: 0.65,
            clips: [
              { id: 'clip-c3-amb-1', trackId: 'track-lh-c3-a3', label: 'Gallery Wind & Dawn', startSec: 0, durationSec: Number(c3Cursor.toFixed(2)) },
            ],
          },
          {
            id: 'track-lh-c3-a4',
            cutId: 'cut-lh-3',
            kind: 'music',
            label: 'A4 · End Cue',
            muted: false,
            solo: false,
            volume: 0.6,
            clips: [],
          },
        ],
      },
    ],
    comments,
    approvals,
    jobs: [
      {
        id: 'job-lh-failed-2-3',
        projectId: pid,
        kind: 'generate_frame',
        targetId: 'shot-lh-2-3',
        label: 'Generate Frame · 2/3 CU',
        status: 'failed',
        progress: 64,
        idempotencyKey: 'lh-2-3-r1',
        attempt: 1,
        maxAttempts: 3,
        providerName: 'MockAIProvider',
        modelVersion: 'demo-slate-engine',
        promptVersion: 'v2.1',
        creditCost: 20,
        errorMessage: 'Volumetric rain refraction pass timed out.',
        payload: { shotId: 'shot-lh-2-3' },
        createdAt: '2026-12-12T08:40:00.000Z',
        updatedAt: '2026-12-12T08:41:00.000Z',
      },
      {
        id: 'job-lh-done-vera',
        projectId: pid,
        kind: 'build_reference_sheet',
        targetId: 'char-vera',
        status: 'succeeded',
        progress: 100,
        idempotencyKey: 'lh-vera-sheet-1',
        attempt: 1,
        maxAttempts: 3,
        modelVersion: 'demo-slate-engine',
        promptVersion: 'v2.2',
        creditCost: 45,
        createdAt: '2026-12-11T10:15:00.000Z',
        updatedAt: '2026-12-11T10:16:00.000Z',
      },
    ],
    assets,
    activities: [
      { id: 'act-1', projectId: pid, actorId: 'member-alex-rivera', action: 'locked shot', targetLabel: '1/1 WIDE', createdAt: '2026-12-10T18:00:00.000Z' },
      { id: 'act-2', projectId: pid, actorId: 'member-jordan-hale', action: 'locked prop', targetLabel: 'Damp Matchbook', createdAt: '2026-12-11T09:15:00.000Z' },
      { id: 'act-3', projectId: pid, actorId: 'member-maya-lin', action: 'uploaded alternate lens pass', targetLabel: '1/4 OTS (50mm)', createdAt: '2026-12-11T11:20:00.000Z' },
      { id: 'act-4', projectId: pid, actorId: 'member-alex-rivera', action: 'approved character bible', targetLabel: 'Vera', createdAt: '2026-12-11T12:00:00.000Z' },
      { id: 'act-5', projectId: pid, actorId: 'member-maya-lin', action: 'commented on', targetLabel: 'Shot 1/4', createdAt: '2026-12-11T15:10:00.000Z' },
      { id: 'act-6', projectId: pid, actorId: 'member-samira-patel', action: 'flagged continuity warning', targetLabel: 'Shot 1/3 -> 1/6', createdAt: '2026-12-11T17:05:00.000Z' },
      { id: 'act-7', projectId: pid, actorId: 'member-jordan-hale', action: 'exported', targetLabel: 'Storyboard Rev 10 PDF', createdAt: '2026-12-11T19:00:00.000Z' },
      { id: 'act-8', projectId: pid, actorId: 'member-elena-brooks', action: 'locked shot', targetLabel: '3/4 INSERT', createdAt: '2026-12-12T09:10:00.000Z' },
      { id: 'act-9', projectId: pid, actorId: 'member-samira-patel', action: 'updated animatic cut', targetLabel: 'Cut 02 — Tightened Tension Pass', createdAt: '2026-12-12T09:42:00.000Z' },
      { id: 'act-10', projectId: pid, actorId: 'member-alex-rivera', action: 'saved snapshot', targetLabel: 'Board Rev 11', createdAt: '2026-12-12T09:55:00.000Z' },
    ],
    shareLinks,
    exports: exportsHistory,
    versionHistory: buildLighthouseVersions(),
  };
}

function buildHarborFogProject(): Project {
  const pid = 'proj-harbor-fog';
  const rawScript = `Title: HARBOR FOG
Author: Alex Rivera

EXT. PIER 7 CONTAINER APRON - NIGHT

Fog swallows gantry cranes under amber sodium floodlights. COLE (30s, dock foreman) checks a rusted manifest clipboard.

INES (30s, port inspector) steps out of the orange cone of light.

INT. HARBOR MASTER BOOTH - NIGHT

Cole and Ines lean over the glowing green radar sweep. An unregistered barge drifts inside the outer buoy.`;

  const shots: Shot[] = [
    {
      id: 'shot-hf-1-1',
      projectId: pid,
      sceneId: 'scene-hf-1',
      shotCode: '1/1',
      order: 1,
      type: 'WIDE',
      lens: '24mm',
      aperture: 'T2.8',
      movement: 'STATIC',
      duration: 4.5,
      beatId: 'beat-hf-1-1',
      scriptPassage: 'Fog swallows gantry cranes under amber sodium floodlights.',
      cameraNote: 'Wide dock establishing shot.',
      compositionBlocking: 'Cranes receding into harbor fog.',
      lightingNote: 'Sodium vapor top-down spill.',
      performanceNote: 'Single figure crosses lower apron.',
      dialogue: '',
      aiRationale: 'Establishes industrial scale.',
      aiSuggested: true,
      needsDirectorReview: false,
      pacingScore: 62,
      characterIds: [],
      propIds: [],
      locationId: 'loc-pier-7',
      status: 'approved',
      frame: {
        id: 'frame-hf-1-1',
        shotId: 'shot-hf-1-1',
        activeVersionId: 'fv-hf-1-1',
        versions: [
          {
            id: 'fv-hf-1-1',
            frameId: 'frame-hf-1-1',
            versionNumber: 1,
            assetId: 'asset-hf-1-1-v0',
            promptVersion: 'v1.0',
            modelName: 'demo-slate-engine',
            createdAt: '2026-12-11T17:00:00.000Z',
            createdBy: 'member-alex-rivera',
            note: 'Initial establishing slate',
          },
        ],
        generationState: 'ready',
      },
    },
    {
      id: 'shot-hf-1-2',
      projectId: pid,
      sceneId: 'scene-hf-1',
      shotCode: '1/2',
      order: 2,
      type: 'MS',
      lens: '35mm',
      aperture: 'T2.0',
      movement: 'DOLLY',
      duration: 3.5,
      beatId: 'beat-hf-1-1',
      scriptPassage: 'COLE checks a rusted manifest clipboard beside the tug line.',
      cameraNote: 'Tracking lateral past wet container flank.',
      compositionBlocking: 'Cole positioned left third beneath sodium pool.',
      lightingNote: 'Overhead amber sodium grazing knit watch cap.',
      performanceNote: 'Pencils missing seal serial.',
      dialogue: 'COLE: Manifest says twelve crates. Gate logged thirteen.',
      aiRationale: 'Introduces foreman and discrepancy.',
      aiSuggested: true,
      needsDirectorReview: false,
      pacingScore: 70,
      characterIds: ['char-cole'],
      propIds: [],
      locationId: 'loc-pier-7',
      status: 'in_review',
      frame: {
        id: 'frame-hf-1-2',
        shotId: 'shot-hf-1-2',
        activeVersionId: 'fv-hf-1-2',
        versions: [
          {
            id: 'fv-hf-1-2',
            frameId: 'frame-hf-1-2',
            versionNumber: 1,
            assetId: 'asset-hf-1-2-v0',
            promptVersion: 'v1.0',
            modelName: 'demo-slate-engine',
            createdAt: '2026-12-11T17:20:00.000Z',
            createdBy: 'member-maya-lin',
            note: 'Crane sodium key',
          },
        ],
        generationState: 'ready',
      },
    },
    {
      id: 'shot-hf-1-3',
      projectId: pid,
      sceneId: 'scene-hf-1',
      shotCode: '1/3',
      order: 3,
      type: 'CU',
      lens: '50mm',
      aperture: 'T1.4',
      movement: 'STATIC',
      duration: 3.0,
      beatId: 'beat-hf-1-2',
      scriptPassage: 'INES steps into orange crane light, rain beading on yellow slicker.',
      cameraNote: 'Tight CU holding hood edge.',
      compositionBlocking: 'Ines eye-line right toward Cole.',
      lightingNote: 'Rain beads catching warm crane edge.',
      performanceNote: 'Sharp analytical pause.',
      dialogue: 'INES: Show me the seal log.',
      aiRationale: 'Establishes inspector authority.',
      aiSuggested: false,
      needsDirectorReview: false,
      pacingScore: 78,
      characterIds: ['char-ines'],
      propIds: [],
      locationId: 'loc-pier-7',
      status: 'in_review',
      frame: {
        id: 'frame-hf-1-3',
        shotId: 'shot-hf-1-3',
        activeVersionId: 'fv-hf-1-3',
        versions: [
          {
            id: 'fv-hf-1-3',
            frameId: 'frame-hf-1-3',
            versionNumber: 1,
            assetId: 'asset-hf-1-3-v0',
            promptVersion: 'v1.0',
            modelName: 'demo-slate-engine',
            createdAt: '2026-12-11T17:40:00.000Z',
            createdBy: 'member-maya-lin',
            note: 'Wet slicker close-up',
          },
        ],
        generationState: 'ready',
      },
    },
    {
      id: 'shot-hf-2-1',
      projectId: pid,
      sceneId: 'scene-hf-2',
      shotCode: '2/1',
      order: 4,
      type: 'TWO-SHOT',
      lens: '35mm',
      aperture: 'T2.0',
      movement: 'STATIC',
      duration: 4.0,
      beatId: 'beat-hf-2-1',
      scriptPassage: 'Cole and Ines inside harbor master dispatch booth.',
      cameraNote: 'Through rain-streaked glass looking inward.',
      compositionBlocking: 'Green radar glow underlights both faces.',
      lightingNote: 'CRT phosphor green vs exterior sodium.',
      performanceNote: 'Hushed exchange over VHF static.',
      dialogue: 'COLE: No transponder ping since Pier 3.',
      aiRationale: 'Frames uneasy collaboration inside cramped booth.',
      aiSuggested: true,
      needsDirectorReview: true,
      reviewReason: 'Balance CRT green spill on skin tones.',
      pacingScore: 82,
      characterIds: ['char-cole', 'char-ines'],
      propIds: [],
      locationId: 'loc-pier-7',
      status: 'in_review',
      frame: {
        id: 'frame-hf-2-1',
        shotId: 'shot-hf-2-1',
        activeVersionId: 'fv-hf-2-1',
        versions: [
          {
            id: 'fv-hf-2-1',
            frameId: 'frame-hf-2-1',
            versionNumber: 1,
            assetId: 'asset-hf-2-1-v0',
            promptVersion: 'v1.0',
            modelName: 'demo-slate-engine',
            createdAt: '2026-12-11T18:00:00.000Z',
            createdBy: 'member-alex-rivera',
            note: 'Booth exterior glass two-shot',
          },
        ],
        generationState: 'ready',
      },
    },
    {
      id: 'shot-hf-2-2',
      projectId: pid,
      sceneId: 'scene-hf-2',
      shotCode: '2/2',
      order: 5,
      type: 'INSERT',
      lens: '85mm',
      aperture: 'T2.8',
      movement: 'STATIC',
      duration: 2.5,
      beatId: 'beat-hf-2-1',
      scriptPassage: 'Radar sweep screen showing drifting unregistered barge.',
      cameraNote: 'Macro sweep capture across phosphor reticle.',
      compositionBlocking: 'Single unflagged echo blinking near outer channel.',
      lightingNote: 'Screen luminescence only.',
      performanceNote: 'Insert beat.',
      dialogue: '',
      aiRationale: 'Visual confirmation of rogue vessel.',
      aiSuggested: false,
      needsDirectorReview: false,
      pacingScore: 88,
      characterIds: [],
      propIds: [],
      locationId: 'loc-pier-7',
      status: 'draft',
      frame: {
        id: 'frame-hf-2-2',
        shotId: 'shot-hf-2-2',
        activeVersionId: 'fv-hf-2-2',
        versions: [
          {
            id: 'fv-hf-2-2',
            frameId: 'frame-hf-2-2',
            versionNumber: 1,
            assetId: 'asset-hf-2-2-v0',
            promptVersion: 'v1.0',
            modelName: 'demo-slate-engine',
            createdAt: '2026-12-11T18:10:00.000Z',
            createdBy: 'member-alex-rivera',
            note: 'Radar insert',
          },
        ],
        generationState: 'ready',
      },
    },
  ];

  const assets: Asset[] = [
    makeAsset('asset-hf-1-1-v0', pid, 'shot_frame', '1/1 (WIDE)', '/demo-assets/harbor-fog/shots/shot-1-1-v0.jpg'),
    makeAsset('asset-hf-1-2-v0', pid, 'shot_frame', '1/2 (MS)', '/demo-assets/harbor-fog/shots/shot-1-2-v0.jpg'),
    makeAsset('asset-hf-1-3-v0', pid, 'shot_frame', '1/3 (CU)', '/demo-assets/harbor-fog/shots/shot-1-3-v0.jpg'),
    makeAsset('asset-hf-2-1-v0', pid, 'shot_frame', '2/1 (TWO-SHOT)', '/demo-assets/harbor-fog/shots/shot-2-1-v0.jpg'),
    makeAsset('asset-hf-2-2-v0', pid, 'shot_frame', '2/2 (INSERT)', '/demo-assets/harbor-fog/shots/shot-2-2-v0.jpg'),
    makeAsset('asset-cole-hero', pid, 'character_ref', 'Cole Hero Portrait', '/demo-assets/harbor-fog/characters/cole-hero.jpg'),
    makeAsset('asset-ines-hero', pid, 'character_ref', 'Ines Hero Portrait', '/demo-assets/harbor-fog/characters/ines-hero.jpg'),
    makeAsset('asset-loc-pier-7', pid, 'location_ref', 'Pier 7 Container Apron', '/demo-assets/harbor-fog/locations/pier-7.jpg'),
  ];

  let c = 0;
  const vClips = shots.map((sh) => {
    const cl = {
      id: `clip-hf-${sh.id}`,
      trackId: 'track-hf-v1',
      shotId: sh.id,
      label: `${sh.shotCode} ${sh.type}`,
      startSec: Number(c.toFixed(2)),
      durationSec: sh.duration,
    };
    c += sh.duration;
    return cl;
  });

  return {
    id: pid,
    workspaceId: 'ws-demo-studio',
    title: 'Harbor Fog',
    logline: 'A night dock foreman uncovers an unregistered container barge during dense harbor fog.',
    genre: 'Maritime Mystery',
    aspectRatio: '16:9',
    lifecycleState: 'in_review',
    boardRevision: 4,
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-12-11T18:15:00.000Z',
    script: {
      id: 'script-hf',
      projectId: pid,
      title: 'Harbor Fog',
      format: 'fountain',
      currentVersionId: 'sv-hf-1',
      rawText: rawScript,
      confirmed: true,
      elements: parseFountainElements(rawScript, [
        { heading: 'EXT. PIER 7', sceneId: 'scene-hf-1' },
        { heading: 'INT. HARBOR MASTER', sceneId: 'scene-hf-2' },
      ]),
      versions: [
        {
          id: 'sv-hf-1',
          scriptId: 'script-hf',
          versionNumber: 1,
          label: 'Review Draft',
          authorId: 'member-alex-rivera',
          createdAt: '2026-12-08T14:00:00.000Z',
          rawText: rawScript,
          summary: 'Two-scene dockside sequence.',
          diffHighlights: ['Added radar booth beat'],
        },
      ],
      detectedCast: ['COLE', 'INES'],
      detectedLocations: ['PIER 7 CONTAINER APRON', 'HARBOR MASTER BOOTH'],
      detectedProps: ['MANIFEST CLIPBOARD', 'RADAR CONSOLE'],
      pageCount: 2,
    },
    scenes: [
      {
        id: 'scene-hf-1',
        projectId: pid,
        sceneNumber: '1',
        slugline: 'EXT. PIER 7 CONTAINER APRON — NIGHT',
        interiorExterior: 'EXT',
        locationName: 'Pier 7 Container Apron',
        timeOfDay: 'NIGHT',
        summary: 'Cole flags a missing container seal as Inspector Ines arrives.',
        aiSummary: 'Sodium-lit container corridor establishing industrial scale before Ines enters frame.',
        aiTags: ['fog', 'sodium', 'dock'],
        mood: 'Foggy sodium docklight',
        confirmedCastIds: ['char-cole', 'char-ines'],
        locationId: 'loc-pier-7',
        propIds: [],
        scriptStartLine: 4,
        scriptEndLine: 11,
        beats: [
          {
            id: 'beat-hf-1-1',
            sceneId: 'scene-hf-1',
            order: 1,
            title: 'Manifest Discrepancy',
            objective: 'Cole notices 13 logged containers vs 12 manifest lines.',
            emotionalTransition: 'Routine -> suspicion',
            scriptPassage: 'COLE checks a rusted manifest clipboard.',
            sourceKind: 'script_fact',
            needsDirectorReview: false,
          },
          {
            id: 'beat-hf-1-2',
            sceneId: 'scene-hf-1',
            order: 2,
            title: 'Inspector Arrival',
            objective: 'Ines takes command of the seal log.',
            emotionalTransition: 'Suspicion -> scrutiny',
            scriptPassage: 'INES steps out of the orange cone of light.',
            sourceKind: 'script_fact',
            needsDirectorReview: false,
          },
        ],
        continuityWarnings: [],
        status: 'in_review',
      },
      {
        id: 'scene-hf-2',
        projectId: pid,
        sceneNumber: '2',
        slugline: 'INT. HARBOR MASTER BOOTH — NIGHT',
        interiorExterior: 'INT',
        locationName: 'Harbor Master Booth',
        timeOfDay: 'NIGHT',
        summary: 'Radar confirms an unregistered barge drifting inside the outer buoy.',
        aiSummary: 'Claustrophobic glass booth contrast between CRT phosphor green and harbor fog.',
        aiTags: ['radar', 'booth'],
        mood: 'Phosphor green & wet glass',
        confirmedCastIds: ['char-cole', 'char-ines'],
        locationId: 'loc-pier-7',
        propIds: [],
        scriptStartLine: 12,
        scriptEndLine: 16,
        beats: [
          {
            id: 'beat-hf-2-1',
            sceneId: 'scene-hf-2',
            order: 1,
            title: 'Ghost Echo',
            objective: 'Identify drifting barge without AIS transponder.',
            emotionalTransition: 'Scrutiny -> alarm',
            scriptPassage: 'Cole and Ines lean over the glowing green radar sweep.',
            sourceKind: 'script_fact',
            needsDirectorReview: false,
          },
        ],
        continuityWarnings: [],
        status: 'in_review',
      },
    ],
    shots,
    characters: [
      {
        id: 'char-cole',
        projectId: pid,
        name: 'Cole',
        roleInStory: 'Night Dock Foreman',
        identitySummary: '30s, knit watch cap, stubble, rain-soaked industrial parka.',
        heightScale: '5ft 10in / 178cm',
        physicalTraits: ['Knit watch cap', 'Short stubble'],
        pinnedContinuityNotes: ['Clipboard hangs from wrist lanyard'],
        wardrobeBreakdown: [{ item: 'Slate Dock Parka', material: 'Ripstop nylon', note: 'Reflective trim' }],
        textureNotes: ['Wet nylon'],
        references: [
          { id: 'cref-cole-hero', characterId: 'char-cole', angle: 'hero_portrait', label: 'Hero Portrait', assetId: 'asset-cole-hero', notes: 'Primary dock lighting look.', approved: true },
        ],
        appearances: [],
        approvalStatus: 'in_review',
        updatedAt: '2026-12-11T16:00:00.000Z',
      },
      {
        id: 'char-ines',
        projectId: pid,
        name: 'Ines',
        roleInStory: 'Port Inspector',
        identitySummary: '30s, waterproof yellow slicker hood, sharp analytical demeanor.',
        heightScale: '5ft 7in / 170cm',
        physicalTraits: ['Dark braids tucked under hood'],
        pinnedContinuityNotes: ['Keep rain hood raised in Ext Pier 7'],
        wardrobeBreakdown: [{ item: 'Ochre Storm Slicker', material: 'PVC coated', note: 'Muted amber highlight' }],
        textureNotes: ['Beaded rain sheen'],
        references: [
          { id: 'cref-ines-hero', characterId: 'char-ines', angle: 'hero_portrait', label: 'Hero Portrait', assetId: 'asset-ines-hero', notes: 'Crane spill portrait.', approved: true },
        ],
        appearances: [],
        approvalStatus: 'in_review',
        updatedAt: '2026-12-11T16:10:00.000Z',
      },
    ],
    locations: [
      {
        id: 'loc-pier-7',
        projectId: pid,
        name: 'Pier 7 Container Apron',
        description: 'Wet asphalt container berth beneath fogged gantry cranes.',
        architectureNotes: 'Stacked steel TEUs, steel dispatch booth.',
        lightingMotifs: 'Overhead sodium spill + booth green CRT.',
        assetIds: ['asset-loc-pier-7'],
        continuityNotes: ['Keep asphalt wet-down between takes'],
        approvalStatus: 'approved',
      },
    ],
    props: [],
    styleGuide: {
      id: `sg-${pid}`,
      projectId: pid,
      visualTone: 'Industrial fog noir.',
      lightingLanguage: 'Sodium vapor and cool wet reflections.',
      lensLanguage: '35mm spherical.',
      colorGradeNotes: 'Neutral shadow floor.',
      palette: [
        { hex: '#E8A33D', label: 'Sodium Vapor' },
        { hex: '#59B36E', label: 'Radar Phosphor' },
        { hex: '#34343A', label: 'Steel Fog' },
      ],
      referenceAssetIds: [],
      approvalStatus: 'in_review',
    },
    sceneStates: [],
    animaticCuts: [
      {
        id: 'cut-hf-1',
        projectId: pid,
        name: 'Cut 01 — Pier Assembly',
        fps: 24,
        updatedAt: '2026-12-11T18:15:00.000Z',
        markers: [{ id: 'mk-hf-1', timeSec: 0, label: 'Sc 1 Pier', color: '#E8A33D' }],
        tracks: [
          {
            id: 'track-hf-v1',
            cutId: 'cut-hf-1',
            kind: 'video',
            label: 'V1 · Board',
            muted: false,
            solo: false,
            volume: 1,
            clips: vClips,
          },
          {
            id: 'track-hf-a1',
            cutId: 'cut-hf-1',
            kind: 'ambience',
            label: 'A1 · Foghorn & Surf',
            muted: false,
            solo: false,
            volume: 0.7,
            clips: [{ id: 'clip-hf-a1', trackId: 'track-hf-a1', label: 'Distant Foghorn', startSec: 0, durationSec: c }],
          },
        ],
      },
    ],
    comments: [
      {
        id: 'cmt-hf-1',
        projectId: pid,
        targetType: 'shot',
        targetId: 'shot-hf-2-1',
        authorId: 'member-samira-patel',
        body: '@mayalin Green radar spill looks strong on glass reflection.',
        mentions: ['member-maya-lin'],
        timestampSec: 12.0,
        resolved: false,
        createdAt: '2026-12-11T18:20:00.000Z',
      },
    ],
    approvals: [],
    jobs: [],
    assets,
    activities: [
      { id: 'act-hf-1', projectId: pid, actorId: 'member-alex-rivera', action: 'submitted for review', targetLabel: 'Cut 01 — Pier Assembly', createdAt: '2026-12-11T18:15:00.000Z' },
    ],
    shareLinks: [],
    exports: [],
    versionHistory: [
      {
        id: 'pv-hf-1',
        projectId: pid,
        versionNumber: 4,
        label: 'Review Cut v4',
        authorId: 'member-alex-rivera',
        createdAt: '2026-12-11T18:15:00.000Z',
        summary: '5 shots boarded for Pier 7 & Booth.',
        diffItems: ['Added 2/1 and 2/2 booth angles'],
        approvedOnly: false,
      },
    ],
  };
}

function buildNightDispatchProject(): Project {
  const pid = 'proj-night-dispatch';
  const rawScript = `Title: NIGHT DISPATCH
Author: Elena Brooks

INT. RAIL DISPATCH TOWER - 01:14 AM

Relays click behind frosted glass. NORA (30s) watches an empty board blink amber on Track 4.

NORA
Control, confirm freight four-zero-two cleared Junction Nine.

STATIC crackles across the brass speaker.

EXT. SIGNAL YARD CROSSING - 01:28 AM

No headlight on the mainline. Yet the crossing gate arm drops slowly into fog.`;

  return {
    id: pid,
    workspaceId: 'ws-demo-studio',
    title: 'Night Dispatch',
    logline: 'A lone regional rail dispatcher intercepts an unscheduled freight line after midnight.',
    genre: 'Chamber Thriller',
    aspectRatio: '1.85:1',
    lifecycleState: 'script_imported',
    boardRevision: 1,
    createdAt: '2026-12-09T14:20:00.000Z',
    updatedAt: '2026-12-09T14:20:00.000Z',
    script: {
      id: 'script-nd',
      projectId: pid,
      title: 'Night Dispatch',
      format: 'fountain',
      currentVersionId: 'sv-nd-1',
      rawText: rawScript,
      confirmed: false,
      elements: parseFountainElements(rawScript, [
        { heading: 'INT. RAIL DISPATCH TOWER', sceneId: 'scene-nd-1' },
        { heading: 'EXT. SIGNAL YARD', sceneId: 'scene-nd-2' },
      ]),
      versions: [
        {
          id: 'sv-nd-1',
          scriptId: 'script-nd',
          versionNumber: 1,
          label: 'Raw Fountain Import',
          authorId: 'member-elena-brooks',
          createdAt: '2026-12-09T14:20:00.000Z',
          rawText: rawScript,
          summary: 'Imported two-scene script awaiting breakdown.',
          diffHighlights: ['Initial script import'],
        },
      ],
      detectedCast: ['NORA'],
      detectedLocations: ['RAIL DISPATCH TOWER', 'SIGNAL YARD CROSSING'],
      detectedProps: ['TRACK RELAY BOARD', 'BRASS SPEAKER'],
      pageCount: 2,
    },
    scenes: [
      {
        id: 'scene-nd-1',
        projectId: pid,
        sceneNumber: '1',
        slugline: 'INT. RAIL DISPATCH TOWER — 01:14 AM',
        interiorExterior: 'INT',
        locationName: 'Rail Dispatch Tower',
        timeOfDay: 'NIGHT',
        summary: 'Nora spots an unscheduled amber relay on Track 4.',
        aiTags: ['chamber', 'midnight'],
        mood: 'Claustrophobic amber indicator glow',
        confirmedCastIds: [],
        propIds: [],
        scriptStartLine: 4,
        scriptEndLine: 13,
        beats: [],
        continuityWarnings: [],
        status: 'draft',
      },
      {
        id: 'scene-nd-2',
        projectId: pid,
        sceneNumber: '2',
        slugline: 'EXT. SIGNAL YARD CROSSING — 01:28 AM',
        interiorExterior: 'EXT',
        locationName: 'Signal Yard Crossing',
        timeOfDay: 'NIGHT',
        summary: 'The crossing arm drops over an empty dark mainline.',
        aiTags: ['fog', 'mystery'],
        mood: 'Cold steel & fog',
        confirmedCastIds: [],
        propIds: [],
        scriptStartLine: 14,
        scriptEndLine: 18,
        beats: [],
        continuityWarnings: [],
        status: 'draft',
      },
    ],
    shots: [],
    characters: [],
    locations: [],
    props: [],
    styleGuide: {
      id: `sg-${pid}`,
      projectId: pid,
      visualTone: 'Pending development breakdown.',
      lightingLanguage: 'TBD from script confirmation.',
      lensLanguage: 'TBD.',
      colorGradeNotes: 'TBD.',
      palette: [{ hex: '#E8A33D', label: 'Relay Amber' }],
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
      { id: 'act-nd-1', projectId: pid, actorId: 'member-elena-brooks', action: 'imported Fountain script', targetLabel: 'Night Dispatch (v1)', createdAt: '2026-12-09T14:20:00.000Z' },
    ],
    shareLinks: [],
    exports: [],
    versionHistory: [
      {
        id: 'pv-nd-1',
        projectId: pid,
        versionNumber: 1,
        label: 'Script Imported',
        authorId: 'member-elena-brooks',
        createdAt: '2026-12-09T14:20:00.000Z',
        summary: 'Script imported only; scenes & shots awaiting development.',
        diffItems: ['Imported 2 scenes'],
        approvedOnly: false,
      },
    ],
  };
}

export function createA15DemoDatabase(): StudioDatabase {
  const now = '2026-12-12T10:00:00.000Z';

  const usageLedger: UsageLedgerEntry[] = [
    { id: 'ul-1', projectId: 'proj-the-lighthouse', label: 'Scene 1–3 Beat Extraction', kind: 'analyze_scene', credits: 60, actorId: 'member-alex-rivera', createdAt: '2026-12-02T11:00:00.000Z' },
    { id: 'ul-2', projectId: 'proj-the-lighthouse', label: 'Vera & Marcus Turnaround Sheets', kind: 'build_reference_sheet', credits: 90, actorId: 'member-maya-lin', createdAt: '2026-12-05T14:30:00.000Z' },
    { id: 'ul-3', projectId: 'proj-the-lighthouse', label: 'The Lighthouse 16 Shot Slates', kind: 'plan_shots', credits: 260, actorId: 'member-alex-rivera', createdAt: '2026-12-10T16:00:00.000Z' },
    { id: 'ul-4', projectId: 'proj-the-lighthouse', label: 'Alternate Lens Pass (1/1, 1/3, 1/4, 2/1, 3/2)', kind: 'regenerate_frame', credits: 100, actorId: 'member-maya-lin', createdAt: '2026-12-11T11:20:00.000Z' },
    { id: 'ul-5', projectId: 'proj-the-lighthouse', label: 'Shot 2/3 Render Attempt (Failed)', kind: 'generate_frame', credits: 20, actorId: 'member-alex-rivera', createdAt: '2026-12-12T08:41:00.000Z' },
    { id: 'ul-6', projectId: 'proj-harbor-fog', label: 'Harbor Fog Pier 7 Slates (5 shots)', kind: 'generate_frame', credits: 50, actorId: 'member-alex-rivera', createdAt: '2026-12-11T17:40:00.000Z' },
  ];

  const initialAuditLog: AuditLogEntry[] = [
    {
      id: 'aud-seed-1',
      sequence: 1,
      projectId: 'proj-the-lighthouse',
      actorId: 'member-alex-rivera',
      actorName: 'Alex Rivera',
      actorRole: 'Director',
      category: 'approval',
      action: 'locked Shot 1/1',
      entityType: 'shot',
      entityId: 'shot-lh-1-1',
      entityLabel: 'Shot 1/1 (WIDE)',
      beforeSummary: 'approved',
      afterSummary: 'locked · Threshold composition locked for camera prep',
      createdAt: '2026-12-10T18:00:00.000Z',
    },
    {
      id: 'aud-seed-2',
      sequence: 2,
      projectId: 'proj-the-lighthouse',
      actorId: 'member-jordan-hale',
      actorName: 'Jordan Hale',
      actorRole: 'Producer',
      category: 'approval',
      action: 'locked Prop Matchbook',
      entityType: 'prop',
      entityId: 'prop-matchbook',
      entityLabel: 'Harbour View Matchbook',
      beforeSummary: 'approved',
      afterSummary: 'locked · Art dept matchbook artwork signed off',
      createdAt: '2026-12-11T09:15:00.000Z',
    },
    {
      id: 'aud-seed-3',
      sequence: 3,
      projectId: 'proj-the-lighthouse',
      actorId: 'member-maya-lin',
      actorName: 'Maya Lin',
      actorRole: 'Cinematographer',
      category: 'comment',
      action: 'posted review comment',
      entityType: 'shot',
      entityId: 'shot-lh-1-4',
      entityLabel: 'Shot 1/4',
      beforeSummary: 'None',
      afterSummary: '@alexrivera Practical bounce 200K too warm [+pin annotation]',
      createdAt: '2026-12-11T15:10:00.000Z',
    },
    {
      id: 'aud-seed-4',
      sequence: 4,
      projectId: 'proj-the-lighthouse',
      actorId: 'member-alex-rivera',
      actorName: 'Alex Rivera',
      actorRole: 'Director',
      category: 'job',
      action: 'AI job failed (generate_frame)',
      entityType: 'job',
      entityId: 'job-lh-2-3-fail',
      entityLabel: 'Shot 2/3 CU 50mm',
      beforeSummary: 'running',
      afterSummary: 'failed: Volumetric rain pass timed out',
      createdAt: '2026-12-12T08:41:00.000Z',
    },
    {
      id: 'aud-seed-5',
      sequence: 5,
      projectId: 'proj-the-lighthouse',
      actorId: 'member-maya-lin',
      actorName: 'Maya Lin',
      actorRole: 'Cinematographer',
      category: 'export',
      action: 'exported Shot List Workbook (XLSX)',
      entityType: 'export',
      entityId: 'exp-lh-2',
      entityLabel: 'The_Lighthouse_Camera_ShotList_Rev11.xlsx',
      beforeSummary: 'Board Rev 11',
      afterSummary: '16 shots exported',
      createdAt: '2026-12-12T09:00:00.000Z',
    },
    {
      id: 'aud-seed-6',
      sequence: 6,
      projectId: 'proj-the-lighthouse',
      actorId: 'member-alex-rivera',
      actorName: 'Alex Rivera',
      actorRole: 'Director',
      category: 'share_link',
      action: 'created simulated share link',
      entityType: 'share_link',
      entityId: 'sl-lh-1',
      entityLabel: 'DP & Art Dept Review — Rev 11',
      beforeSummary: 'None',
      afterSummary: 'Scope: project, Role: comment, Passcode: Hashed, Exp: 2026-12-26',
      createdAt: '2026-12-12T09:35:00.000Z',
    },
  ];

  return {
    schemaVersion: 3,
    lastSavedAt: now,
    layoutPreferences: {
      board: { ...DEFAULT_BOARD_LAYOUT },
    },
    workspace: {
      id: 'ws-demo-studio',
      name: 'Demo Studio',
      demoMode: true,
      creditBalance: 1420,
      creditLimit: 2000,
      members: MEMBERS,
      createdAt: '2026-11-01T09:00:00.000Z',
    },
    projects: [
      buildLighthouseProject(),
      buildHarborFogProject(),
      buildNightDispatchProject(),
    ],
    notifications: [
      {
        id: 'notif-lh-2-3',
        projectId: 'proj-the-lighthouse',
        category: 'failed_job',
        title: 'Shot 2/3 generation failed',
        detail: 'Volumetric rain pass timed out on CU 50mm.',
        read: false,
        createdAt: '2026-12-12T08:41:00.000Z',
        routeHash: '#/projects/proj-the-lighthouse/board',
      },
      {
        id: 'notif-lh-mention-1',
        projectId: 'proj-the-lighthouse',
        category: 'mention',
        recipientMemberId: 'member-alex-rivera',
        title: 'Maya Lin mentioned @alexrivera',
        detail: 'Cool down practical bounce by 200K on Shot 1/4.',
        read: false,
        createdAt: '2026-12-11T15:10:00.000Z',
        routeHash: '#/projects/proj-the-lighthouse/review?shot=shot-lh-1-4',
      },
      {
        id: 'notif-lh-stale-export',
        projectId: 'proj-the-lighthouse',
        category: 'stale_export',
        title: 'Stale export: The_Lighthouse_Storyboard_Rev10.pdf',
        detail: 'Board advanced to Rev 11 since Storyboard PDF was generated.',
        read: false,
        createdAt: '2026-12-12T08:55:00.000Z',
        routeHash: '#/projects/proj-the-lighthouse/handoff',
      },
      {
        id: 'notif-lh-cw-1',
        projectId: 'proj-the-lighthouse',
        category: 'approval_request',
        title: 'Continuity warning flagged',
        detail: 'Vera coat collar buttoned in 1/3 vs unbuttoned in 1/6.',
        read: false,
        createdAt: '2026-12-11T17:05:00.000Z',
        routeHash: '#/projects/proj-the-lighthouse/develop/characters',
      },
      {
        id: 'notif-hf-review',
        projectId: 'proj-harbor-fog',
        category: 'approval_request',
        title: 'Harbor Fog awaiting review',
        detail: '5 shots and Cut 01 posted by Alex Rivera.',
        read: true,
        createdAt: '2026-12-11T18:15:00.000Z',
        routeHash: '#/projects/proj-harbor-fog/board',
      },
    ],
    notificationPreferences: {},
    auditLog: initialAuditLog,
    usageLedger,
  };
}
