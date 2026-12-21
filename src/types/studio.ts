export type Role =
  | 'Owner'
  | 'Director'
  | 'Cinematographer'
  | 'Producer'
  | 'Reviewer'
  | 'Viewer';

export type ApprovalStatus = 'draft' | 'in_review' | 'approved' | 'locked';

export type ShotType =
  | 'WIDE'
  | 'MS'
  | 'CU'
  | 'ECU'
  | 'OTS'
  | 'POV'
  | 'INSERT'
  | 'TWO-SHOT';

export type Movement =
  | 'STATIC'
  | 'PAN'
  | 'TILT'
  | 'DOLLY'
  | 'HANDHELD'
  | 'CRANE'
  | 'TRACK';

export type ProjectLifecycleState =
  | 'script_imported'
  | 'in_development'
  | 'in_review'
  | 'approved_handoff';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'offline';

export type JobSpeed = 'fast' | 'normal' | 'slow';

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export type JobKind =
  | 'analyze_scene'
  | 'plan_shots'
  | 'build_reference_sheet'
  | 'generate_frame'
  | 'regenerate_frame'
  | 'summarize_scene'
  | 'check_continuity';

export type DevelopSection =
  | 'characters'
  | 'locations'
  | 'props'
  | 'style-guide'
  | 'scene-state';

export type StudioStage =
  | 'overview'
  | 'script'
  | 'desk'
  | 'develop'
  | 'board'
  | 'animatic'
  | 'handoff'
  | 'review'
  | 'settings';

export interface WorkspaceMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  initials: string;
  avatarColor: string;
  department: string;
  joinedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  demoMode: boolean;
  creditBalance: number;
  creditLimit: number;
  members: WorkspaceMember[];
  createdAt: string;
}

export interface ScriptElement {
  id: string;
  type: 'scene_heading' | 'action' | 'character' | 'dialogue' | 'parenthetical' | 'transition' | 'note';
  text: string;
  sceneId?: string;
  lineNumber: number;
}

export interface ScriptVersion {
  id: string;
  scriptId: string;
  versionNumber: number;
  label: string;
  authorId: string;
  createdAt: string;
  rawText: string;
  summary: string;
  diffHighlights: string[];
}

export interface Script {
  id: string;
  projectId: string;
  title: string;
  format: 'fountain' | 'fdx' | 'txt' | 'pdf' | 'docx';
  currentVersionId: string;
  rawText: string;
  confirmed: boolean;
  elements: ScriptElement[];
  versions: ScriptVersion[];
  detectedCast: string[];
  detectedLocations: string[];
  detectedProps: string[];
  pageCount: number;
}

export interface ContinuityWarning {
  id: string;
  sceneId: string;
  severity: 'info' | 'warning';
  message: string;
  affectedShotIds: string[];
  resolved: boolean;
}

export interface SceneBeat {
  id: string;
  sceneId: string;
  order: number;
  title: string;
  objective: string;
  emotionalTransition: string;
  scriptPassage: string;
  sourceKind: 'script_fact' | 'ai_suggestion';
  needsDirectorReview: boolean;
  reviewReason?: string;
}

export interface Scene {
  id: string;
  projectId: string;
  sceneNumber: string;
  slugline: string;
  interiorExterior: 'INT' | 'EXT' | 'INT/EXT';
  locationName: string;
  timeOfDay: string;
  summary: string;
  aiSummary?: string;
  aiTags: string[];
  mood: string;
  confirmedCastIds: string[];
  locationId?: string;
  propIds: string[];
  scriptStartLine: number;
  scriptEndLine: number;
  beats: SceneBeat[];
  continuityWarnings: ContinuityWarning[];
  status: ApprovalStatus;
}

export interface CharacterReference {
  id: string;
  characterId: string;
  angle: 'front' | 'three_quarter_front' | 'side' | 'three_quarter_back' | 'back' | 'hero_portrait' | 'expression';
  label: string;
  assetId: string;
  notes: string;
  approved: boolean;
}

export interface Appearance {
  id: string;
  characterId: string;
  sceneId: string;
  wardrobe: string;
  condition: string;
  propsCarried: string[];
  continuityNotes: string;
}

export interface Character {
  id: string;
  projectId: string;
  name: string;
  roleInStory: string;
  identitySummary: string;
  heightScale: string;
  physicalTraits: string[];
  pinnedContinuityNotes: string[];
  wardrobeBreakdown: Array<{ item: string; material: string; note: string }>;
  textureNotes: string[];
  references: CharacterReference[];
  appearances: Appearance[];
  approvalStatus: ApprovalStatus;
  updatedAt: string;
}

export interface Location {
  id: string;
  projectId: string;
  name: string;
  description: string;
  architectureNotes: string;
  lightingMotifs: string;
  assetIds: string[];
  continuityNotes: string[];
  approvalStatus: ApprovalStatus;
}

export interface Prop {
  id: string;
  projectId: string;
  name: string;
  description: string;
  materialNotes: string;
  assetId?: string;
  continuityNotes: string[];
  approvalStatus: ApprovalStatus;
}

export interface StyleGuide {
  id: string;
  projectId: string;
  visualTone: string;
  lightingLanguage: string;
  lensLanguage: string;
  colorGradeNotes: string;
  palette: Array<{ hex: string; label: string }>;
  referenceAssetIds: string[];
  approvalStatus: ApprovalStatus;
}

export interface SceneState {
  id: string;
  sceneId: string;
  timeOfDay: string;
  weather: string;
  lightingCondition: string;
  blockingNotes: string;
  characterPositions: Array<{ characterId: string; position: string }>;
}

export interface FrameVersion {
  id: string;
  frameId: string;
  versionNumber: number;
  assetId: string;
  promptVersion: string;
  modelName: string;
  createdAt: string;
  createdBy: string;
  note: string;
}

export interface StoryboardFrame {
  id: string;
  shotId: string;
  activeVersionId: string;
  versions: FrameVersion[];
  generationState: 'ready' | 'generating' | 'failed';
  failureReason?: string;
}

export interface Shot {
  id: string;
  projectId: string;
  sceneId: string;
  shotCode: string; // e.g. "1/1", "2/3"
  order: number;
  type: ShotType;
  lens: string;
  aperture: string;
  movement: Movement;
  duration: number;
  beatId?: string;
  scriptPassage: string;
  cameraNote: string;
  compositionBlocking: string;
  lightingNote: string;
  performanceNote: string;
  dialogue: string;
  aiRationale: string;
  aiSuggested: boolean;
  needsDirectorReview: boolean;
  reviewReason?: string;
  affectedByReferenceChange?: boolean;
  approvalInvalidatedReason?: string;
  lastApprovedSignature?: string;
  pacingScore: number;
  characterIds: string[];
  propIds: string[];
  locationId?: string;
  status: ApprovalStatus;
  frame: StoryboardFrame;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  shotId?: string;
  label: string;
  startSec: number;
  durationSec: number;
  color?: string;
  gainDb?: number;
}

export interface AnimaticTrack {
  id: string;
  cutId: string;
  kind: 'video' | 'dialogue' | 'sfx' | 'ambience' | 'music';
  label: string;
  muted: boolean;
  solo: boolean;
  volume: number; // 0..1
  clips: TimelineClip[];
}

export interface AnimaticMarker {
  id: string;
  timeSec: number;
  label: string;
  color: string;
}

export interface AnimaticCut {
  id: string;
  projectId: string;
  name: string;
  fps: 24;
  tracks: AnimaticTrack[];
  markers: AnimaticMarker[];
  updatedAt: string;
}

export interface FrameAnnotation {
  id: string;
  kind: 'pin' | 'rect' | 'freehand' | 'arrow';
  x: number; // normalized 0..100
  y: number;
  width?: number;
  height?: number;
  endX?: number;
  endY?: number;
  points?: Array<{ x: number; y: number }>;
  shotId?: string;
  frameVersionId?: string;
  label: string;
}

export interface Comment {
  id: string;
  projectId: string;
  targetType: 'shot' | 'scene' | 'character' | 'animatic';
  targetId: string;
  authorId: string;
  body: string;
  mentions: string[];
  timestampSec?: number;
  annotation?: FrameAnnotation;
  parentId?: string;
  resolved: boolean;
  reactions?: Record<string, string[]>;
  readBy?: string[];
  editedAt?: string;
  createdAt: string;
}

export interface Approval {
  id: string;
  projectId: string;
  targetType: 'shot' | 'scene' | 'character' | 'location' | 'prop' | 'style_guide';
  targetId: string;
  status: ApprovalStatus;
  decision?: 'submit_review' | 'approve' | 'request_changes' | 'lock' | 'unlock' | 'invalidated';
  requiredRoles?: Role[];
  reason?: string;
  actorId: string;
  note: string;
  createdAt: string;
}

export interface GenerationJob {
  id: string;
  projectId: string;
  kind: JobKind;
  targetId: string;
  label?: string;
  status: JobStatus;
  progress: number; // 0..100
  idempotencyKey: string;
  attempt: number;
  maxAttempts: number;
  providerName?: string;
  modelVersion: string;
  promptVersion: string;
  creditCost: number;
  errorMessage?: string;
  validationErrors?: string[];
  partialSuccessMessage?: string;
  retryAt?: string;
  payload?: Record<string, string | number | boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface Asset {
  id: string;
  projectId: string;
  kind: 'shot_frame' | 'character_ref' | 'location_ref' | 'prop_ref' | 'mood_ref' | 'uploaded';
  label: string;
  publicPath?: string;
  dataUrl?: string;
  blobKey?: string;
  license: string;
  credit: string;
  width: number;
  height: number;
  isPlaceholder: boolean;
}

export interface ActivityEvent {
  id: string;
  projectId: string;
  actorId: string;
  action: string;
  targetLabel: string;
  createdAt: string;
}

export type NotificationCategory =
  | 'mention'
  | 'reply'
  | 'approval_request'
  | 'failed_job'
  | 'stale_export'
  | 'system';

export interface NotificationPreferences {
  mentions: boolean;
  replies: boolean;
  approvals: boolean;
  failedJobs: boolean;
  staleExports: boolean;
}

export interface NotificationItem {
  id: string;
  projectId: string;
  category?: NotificationCategory;
  recipientMemberId?: string;
  title: string;
  detail: string;
  read: boolean;
  createdAt: string;
  routeHash: string;
}

export type AuditCategory =
  | 'edit'
  | 'approval'
  | 'export'
  | 'role_change'
  | 'share_link'
  | 'job'
  | 'comment'
  | 'settings'
  | 'system';

export interface AuditLogEntry {
  id: string;
  sequence: number;
  projectId: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  category: AuditCategory;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  beforeSummary: string;
  afterSummary: string;
  createdAt: string;
}

export interface ShareLink {
  id: string;
  projectId: string;
  label: string;
  token: string;
  scope?: 'project' | 'scene' | 'selection';
  sceneId?: string;
  shotIds?: string[];
  role?: 'view' | 'comment';
  expiresAt: string;
  passwordProtected: boolean;
  passcodeHash?: string;
  revoked: boolean;
  usageCount?: number;
  lastOpenedAt?: string;
  createdBy: string;
  createdAt: string;
}

export type ExportScope = 'whole_project' | 'scene' | 'selection' | 'approved_only';

export interface ExportRecord {
  id: string;
  projectId: string;
  kind:
    | 'storyboard_pdf'
    | 'shotlist_pdf'
    | 'shotlist_csv'
    | 'shotlist_xlsx'
    | 'crew_onesheet'
    | 'approved_snapshot'
    | 'animatic_edl'
    | 'animatic_webm';
  fileName: string;
  createdBy: string;
  createdAt: string;
  shotCount: number;
  boardRevision: number;
  scope?: ExportScope;
  scopeLabel?: string;
  approvedOnly?: boolean;
  contentHash?: string;
  exportedShotIds?: string[];
  exportedShotSignatures?: Record<string, string>;
  snapshotPayload?: string;
  optionsSummary?: string;
}

export interface ImportedSnapshot {
  id: string;
  label: string;
  sourceProjectId: string;
  sourceTitle: string;
  boardRevision: number;
  scriptVersionLabel: string;
  contentHash: string;
  importedAt: string;
  exportedAt: string;
  shots: Shot[];
  scenes: Scene[];
  characters: Character[];
  locations: Location[];
  props: Prop[];
  approvals: Approval[];
}

export interface ProjectVersionSnapshot {
  id: string;
  projectId: string;
  versionNumber: number;
  label: string;
  authorId: string;
  createdAt: string;
  summary: string;
  diffItems: string[];
  approvedOnly: boolean;
}

export interface Project {
  id: string;
  workspaceId: string;
  title: string;
  logline: string;
  genre: string;
  aspectRatio: '16:9' | '2.39:1' | '1.85:1';
  fps?: 24 | 25 | 30;
  defaultShotDurationSec?: number;
  lifecycleState: ProjectLifecycleState;
  boardRevision: number;
  updatedAt: string;
  createdAt: string;
  script: Script;
  scenes: Scene[];
  shots: Shot[];
  characters: Character[];
  locations: Location[];
  props: Prop[];
  styleGuide: StyleGuide;
  sceneStates: SceneState[];
  animaticCuts: AnimaticCut[];
  comments: Comment[];
  approvals: Approval[];
  jobs: GenerationJob[];
  assets: Asset[];
  activities: ActivityEvent[];
  shareLinks: ShareLink[];
  exports: ExportRecord[];
  importedSnapshots?: ImportedSnapshot[];
  versionHistory: ProjectVersionSnapshot[];
}

export type BoardViewMode = 'grid' | 'viewer' | 'compare' | 'previz';
export type LayoutPreset = 'default' | 'viewer_focus' | 'grid_review';

export interface UsageLedgerEntry {
  id: string;
  projectId: string;
  label: string;
  kind: string;
  credits: number;
  actorId: string;
  createdAt: string;
}

export interface BoardLayoutState {
  mediaPoolWidth: number;
  inspectorWidth: number;
  timelineHeight: number;
  showMediaPool: boolean;
  showInspector: boolean;
  showTimeline: boolean;
  centerMode: BoardViewMode;
  viewerZoom: number;
  gridZoom?: number;
  showSafeGuides: boolean;
  letterboxRatio: 'auto' | '16:9' | '2.39:1' | '1.85:1';
}

export interface StudioLayoutPreferences {
  board: BoardLayoutState;
}

export interface StudioDatabase {
  schemaVersion: number;
  workspace: Workspace;
  projects: Project[];
  notifications: NotificationItem[];
  notificationPreferences?: Record<string, NotificationPreferences>;
  auditLog?: AuditLogEntry[];
  usageLedger?: UsageLedgerEntry[];
  layoutPreferences?: StudioLayoutPreferences;
  lastSavedAt: string;
}
