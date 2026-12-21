export type ShotType = 'WIDE' | 'MS' | 'CU' | 'ECU' | 'OTS' | 'POV' | 'INSERT' | 'TWO-SHOT';
export type Movement = 'STATIC' | 'PAN' | 'TILT' | 'DOLLY' | 'HANDHELD' | 'CRANE' | 'TRACK';

export interface Shot {
  id: string;
  number: number;
  type: ShotType;
  lens: string;
  movement: Movement;
  duration: number; // seconds
  imageUrl: string;
  cameraNote: string;
  dialogue: string;
  aiGenerated: {
    cameraNote: boolean;
    dialogue: boolean;
    type: boolean;
  };
  pacingScore: number; // 0–1, 0=slow/lingering, 1=rushed/dense
  colorPalette: string[]; // hex codes extracted from mood
  moodTags: string[];
}

export interface Scene {
  title: string;
  totalDuration: number;
  location: string;
  timeOfDay: string;
  logline: string;
  shots: Shot[];
  moodBoard: {
    palette: { hex: string; label: string }[];
    references: { id: string; url: string; caption: string }[];
    tone: string;
    lightingRef: string;
  };
}

// This mock data mirrors exactly what a real LLM JSON response would return.
// To wire in the real API, replace this export with a fetch() call that returns Scene.
export const mockScene: Scene = {
  title: "INT. ABANDONED LIGHTHOUSE — DUSK",
  totalDuration: 47,
  location: "Coastal Lighthouse, Northern California",
  timeOfDay: "Golden Hour / Dusk",
  logline: "A detective confronts the informant she thought she'd buried — figuratively and literally.",
  shots: [
    {
      id: "shot-001",
      number: 1,
      type: "WIDE",
      lens: "35mm T2.8",
      movement: "STATIC",
      duration: 7,
      imageUrl: "",
      cameraNote: "Establish the lighthouse interior. Hero stands silhouetted in the doorway — backlit by dying amber light. Hold for 3 beats before she steps inside.",
      dialogue: "",
      aiGenerated: { cameraNote: true, dialogue: false, type: true },
      pacingScore: 0.15,
      colorPalette: ["#C4732A", "#1A1410", "#6B4A2C", "#E8A33D", "#2C1F14"],
      moodTags: ["isolation", "dread", "golden-hour"],
    },
    {
      id: "shot-002",
      number: 2,
      type: "MS",
      lens: "50mm T1.4",
      movement: "DOLLY",
      duration: 5,
      imageUrl: "",
      cameraNote: "Slow push-in as VERA scans the room. Hand on holster. Eyes adjusting. Dolly in 4ft over 5 seconds — barely perceptible but felt.",
      dialogue: "VERA (V.O.): I told myself I'd burned every bridge to this place. I lied.",
      aiGenerated: { cameraNote: true, dialogue: true, type: true },
      pacingScore: 0.3,
      colorPalette: ["#3D2B1A", "#8B6040", "#C4A882", "#1C1208", "#5A3D22"],
      moodTags: ["tension", "memory", "interiority"],
    },
    {
      id: "shot-003",
      number: 3,
      type: "CU",
      lens: "85mm T1.4",
      movement: "STATIC",
      duration: 4,
      imageUrl: "",
      cameraNote: "Insert: Vera's hand finds a matchbook on the shelf. Recognizes it. Fingers tighten. Rack focus from shelf to her eyes in background.",
      dialogue: "",
      aiGenerated: { cameraNote: true, dialogue: false, type: false },
      pacingScore: 0.55,
      colorPalette: ["#2A1F14", "#8C7B68", "#D4C4B0", "#4A3728", "#6B5A48"],
      moodTags: ["recognition", "evidence", "tactile"],
    },
    {
      id: "shot-004",
      number: 4,
      type: "OTS",
      lens: "35mm T2.8",
      movement: "HANDHELD",
      duration: 8,
      imageUrl: "",
      cameraNote: "Over Vera's shoulder — MARCUS steps from the shadows. Handheld, subtle sway. Give him room to breathe. He looks older. Worse.",
      dialogue: "MARCUS: You got my message.\nVERA: You said you were dead.\nMARCUS: I am. You're just the only one who knows it.",
      aiGenerated: { cameraNote: true, dialogue: true, type: true },
      pacingScore: 0.72,
      colorPalette: ["#1A1614", "#4A3C32", "#8B7A6A", "#C4AA90", "#2C2420"],
      moodTags: ["confrontation", "dialogue-heavy", "dramatic"],
    },
    {
      id: "shot-005",
      number: 5,
      type: "ECU",
      lens: "100mm T2.0",
      movement: "STATIC",
      duration: 3,
      imageUrl: "",
      cameraNote: "ECU — Vera's eyes. A flicker of something she didn't expect: relief. Hold 3 seconds. This is the turn.",
      dialogue: "",
      aiGenerated: { cameraNote: true, dialogue: false, type: true },
      pacingScore: 0.45,
      colorPalette: ["#1C1820", "#4A4060", "#8B7FA0", "#C4B8D0", "#2C2838"],
      moodTags: ["revelation", "emotion", "pivot"],
    },
    {
      id: "shot-006",
      number: 6,
      type: "TWO-SHOT",
      lens: "35mm T2.8",
      movement: "STATIC",
      duration: 10,
      imageUrl: "",
      cameraNote: "Two-shot at the window. Both characters facing out to sea. Equal frame. The light dies. Let it go dark slowly — don't cut early.",
      dialogue: "VERA: So what now?\nMARCUS: (long beat) Now you have to decide what kind of detective you are.",
      aiGenerated: { cameraNote: true, dialogue: true, type: false },
      pacingScore: 0.2,
      colorPalette: ["#0A0A0C", "#1A1A20", "#2A2830", "#4A4858", "#8B8A98"],
      moodTags: ["resolution", "ambiguity", "dusk", "quiet"],
    },
    {
      id: "shot-007",
      number: 7,
      type: "INSERT",
      lens: "100mm T2.0",
      movement: "STATIC",
      duration: 4,
      imageUrl: "",
      cameraNote: "Insert: the matchbook, now open. A phone number written in her own handwriting. She put it there — and forgot. Or repressed.",
      dialogue: "",
      aiGenerated: { cameraNote: true, dialogue: false, type: true },
      pacingScore: 0.6,
      colorPalette: ["#2A2018", "#6B5A40", "#C4A870", "#1A1408", "#8B7A58"],
      moodTags: ["twist", "mystery", "callback"],
    },
    {
      id: "shot-008",
      number: 8,
      type: "WIDE",
      lens: "21mm T2.8",
      movement: "CRANE",
      duration: 6,
      imageUrl: "",
      cameraNote: "Final wide — crane pull-back through the lighthouse window. The two figures shrink. The sea swallows everything. End on black.",
      dialogue: "",
      aiGenerated: { cameraNote: true, dialogue: false, type: true },
      pacingScore: 0.1,
      colorPalette: ["#0A0A0C", "#0E1018", "#1A1C24", "#242830", "#303440"],
      moodTags: ["closing", "scale", "finality", "silence"],
    }
  ],
  moodBoard: {
    palette: [
      { hex: "#E8A33D", label: "Director's Gold" },
      { hex: "#1A1410", label: "Lighthouse Shadow" },
      { hex: "#8B6040", label: "Salt-Worn Timber" },
      { hex: "#C4A882", label: "Faded Blueprint" },
      { hex: "#4A4860", label: "Dusk Violet" },
      { hex: "#2C1F14", label: "Charred Black" },
    ],
    references: [
      { id: "ref-001", url: "", caption: "Coastal noir — overexposed horizon" },
      { id: "ref-002", url: "", caption: "Hard shadow geometry, Venetian blinds" },
      { id: "ref-003", url: "", caption: "Amber practical lamp, underexposed fill" },
      { id: "ref-004", url: "", caption: "Water light reflection — ceiling movement" },
      { id: "ref-005", url: "", caption: "Close detail — weathered hands, texture" },
      { id: "ref-006", url: "", caption: "Pacific dusk, silhouette composition" },
      { id: "ref-007", url: "", caption: "Cramped interior, natural decay" },
    ],
    tone: "Neo-noir / Psychological Thriller — muted palette punctuated by dying natural light. Influenced by Fincher's 'Zodiac', Villeneuve's 'Prisoners', and the coastal melancholy of 'The Lighthouse'.",
    lightingRef: "Key: dying golden hour through salt-frosted glass. Fill: none — embrace the shadows. Practical: single warm tungsten lantern as the only motivated source post-sunset.",
  }
};
