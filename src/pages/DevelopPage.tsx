import React, { useState } from 'react';
import {
  Users,
  MapPin,
  Box,
  Palette,
  Sun,
  CheckCircle2,
  Lock,
  ArrowUpRight,
  Plus,
  Sparkles,
  RefreshCw,
  Trash2,
  AlertTriangle,
  ShieldCheck,
  Info,
  Award,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { useBoardController } from '../state/useBoardController';
import { canApprove, canEditDevelop, canLock, canRunAIJobs } from '../lib/permissions';
import { syncDevelopEntitiesFromScript, markShotsAffectedByEntity } from '../lib/develop/syncEntities';
import { CinemaFrame } from '../components/ui/CinemaFrame';
import { CustomSelect, CustomTextArea, CustomTextInput } from '../components/ui/NleControls';
import { ReferenceUploadZone } from '../components/develop/ReferenceUploadZone';
import type {
  ActivityEvent,
  Approval,
  ApprovalStatus,
  Asset,
  Character,
  DevelopSection,
  Location,
  Prop,
  SceneState,
  Shot,
} from '../types/studio';

const DEVELOP_TABS: Array<{ id: DevelopSection; label: string; icon: React.FC<{ size?: number }> }> = [
  { id: 'characters', label: 'Characters', icon: Users },
  { id: 'locations', label: 'Locations', icon: MapPin },
  { id: 'props', label: 'Props', icon: Box },
  { id: 'style-guide', label: 'Style Guide', icon: Palette },
  { id: 'scene-state', label: 'Scene State', icon: Sun },
];

export const DevelopPage: React.FC = () => {
  const {
    activeProject,
    currentUser,
    route,
    navigate,
    updateDb,
    enqueueJob,
    retryJob,
    cancelJob,
    setJobsDrawerOpen,
  } = useStudio();
  const { selectShot, setActiveSceneFilter } = useBoardController();

  const activeSection: DevelopSection =
    route.name === 'project' && route.developSection
      ? route.developSection
      : 'characters';

  const [selectedCharId, setSelectedCharId] = useState<string>(
    () => activeProject?.characters[0]?.id ?? ''
  );
  const [charSubTab, setCharSubTab] = useState<'identity' | 'appearances'>('identity');
  const [selectedLocationId, setSelectedLocationId] = useState<string>(
    () => activeProject?.locations[0]?.id ?? ''
  );
  const [selectedPropId, setSelectedPropId] = useState<string>(
    () => activeProject?.props[0]?.id ?? ''
  );

  const [newNoteText, setNewNoteText] = useState('');
  const [newTraitText, setNewTraitText] = useState('');
  const [newWardrobeItem, setNewWardrobeItem] = useState('');
  const [newWardrobeMaterial, setNewWardrobeMaterial] = useState('');
  const [newWardrobeNote, setNewWardrobeNote] = useState('');
  const [newLocNote, setNewLocNote] = useState('');
  const [newPropNote, setNewPropNote] = useState('');
  const [newSwatchHex, setNewSwatchHex] = useState('#E8A33D');
  const [newSwatchLabel, setNewSwatchLabel] = useState('');
  const [extractedPalette, setExtractedPalette] = useState<Array<{ hex: string; label: string }> | null>(
    null
  );
  const [showContinuityPanel, setShowContinuityPanel] = useState(false);

  if (!activeProject) return null;

  const canEdit = canEditDevelop(currentUser.role);
  const canApp = canApprove(currentUser.role);
  const canLk = canLock(currentUser.role);
  const canRun = canRunAIJobs(currentUser.role);

  const selectedChar =
    activeProject.characters.find((c) => c.id === selectedCharId) ??
    activeProject.characters[0] ??
    null;
  const selectedLocation =
    activeProject.locations.find((l) => l.id === selectedLocationId) ??
    activeProject.locations[0] ??
    null;
  const selectedProp =
    activeProject.props.find((p) => p.id === selectedPropId) ??
    activeProject.props[0] ??
    null;

  const sheetJobs = activeProject.jobs.filter((j) => j.kind === 'build_reference_sheet');
  const activeSheetJob = sheetJobs.find((j) => j.status === 'running' || j.status === 'queued');
  const failedSheetJob = sheetJobs.find((j) => j.status === 'failed');

  const triggerSheetJob = (
    entityType: 'character' | 'location' | 'prop',
    entityId: string,
    entityName: string
  ) => {
    if (!canRun) return;
    const activeSame = activeProject.jobs.find(
      (j) =>
        j.kind === 'build_reference_sheet' &&
        j.targetId === entityId &&
        (j.status === 'queued' || j.status === 'running')
    );
    const doneCount = activeProject.jobs.filter(
      (j) =>
        j.kind === 'build_reference_sheet' &&
        j.targetId === entityId &&
        j.status === 'succeeded'
    ).length;
    enqueueJob({
      projectId: activeProject.id,
      kind: 'build_reference_sheet',
      targetId: entityId,
      label: `Generate Sheet · ${entityName}`,
      idempotencyKey: activeSame
        ? activeSame.idempotencyKey
        : `${activeProject.id}:build_reference_sheet:${entityId}:run-${doneCount + 1}`,
      payload: { entityType },
    });
  };

  const triggerShotRegen = (shot: Shot) => {
    if (!canRun || shot.status === 'locked') return;
    const doneCount = activeProject.jobs.filter(
      (j) => j.targetId === shot.id && j.status === 'succeeded'
    ).length;
    enqueueJob({
      projectId: activeProject.id,
      kind: 'regenerate_frame',
      targetId: shot.id,
      label: `Regenerate Frame · ${shot.shotCode} ${shot.type}`,
      idempotencyKey: `${activeProject.id}:regenerate_frame:${shot.id}:dev-${shot.frame.versions.length + doneCount + 1}`,
      payload: { shotId: shot.id, note: 'Updated from Develop reference change' },
    });
  };

  const handleSyncFromScript = () => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id ? syncDevelopEntitiesFromScript(p, nowIso) : p
      ),
    }));
  };

  const allContinuityWarnings = activeProject.scenes.flatMap((sc) =>
    sc.continuityWarnings.map((w) => ({ ...w, sceneNumber: sc.sceneNumber, sceneId: sc.id }))
  );
  const unresolvedContinuityCount = allContinuityWarnings.filter((w) => !w.resolved).length;

  const runDevelopContinuityCheck = () => {
    if (!canRun || activeProject.scenes.length === 0) return;
    activeProject.scenes.forEach((sc) => {
      const doneCount = activeProject.jobs.filter(
        (j) => j.kind === 'check_continuity' && j.targetId === sc.id && j.status === 'succeeded'
      ).length;
      enqueueJob({
        projectId: activeProject.id,
        kind: 'check_continuity',
        targetId: sc.id,
        label: `Continuity Check · Sc ${sc.sceneNumber}`,
        idempotencyKey: `${activeProject.id}:check_continuity:${sc.id}:dev-${doneCount + 1}`,
        payload: { sceneId: sc.id },
      });
    });
    setShowContinuityPanel(true);
  };

  const toggleContinuityResolved = (sceneId: string, warningId: string) => {
    if (!canEdit && !canApp) return;
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              scenes: p.scenes.map((sc) =>
                sc.id === sceneId
                  ? {
                      ...sc,
                      continuityWarnings: sc.continuityWarnings.map((w) =>
                        w.id === warningId ? { ...w, resolved: !w.resolved } : w
                      ),
                    }
                  : sc
              ),
            }
          : p
      ),
    }));
  };

  const applyExtractedPaletteToStyleGuide = (palette: Array<{ hex: string; label: string }>) => {
    if (!canEdit || activeProject.styleGuide.approvalStatus === 'locked' || palette.length === 0) {
      return;
    }
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              updatedAt: nowIso,
              styleGuide: { ...p.styleGuide, palette },
              shots: markShotsAffectedByEntity(p.shots, 'style_guide', p.styleGuide.id),
            }
          : p
      ),
    }));
  };

  const handleUploadCharacterRef = (
    charId: string,
    payload: { asset: Asset; extractedPalette: Array<{ hex: string; label: string }> }
  ) => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        const target = p.characters.find((c) => c.id === charId);
        if (!target || target.approvalStatus === 'locked') return p;
        return {
          ...p,
          updatedAt: nowIso,
          assets: [...p.assets, payload.asset],
          characters: p.characters.map((c) =>
            c.id === charId
              ? {
                  ...c,
                  updatedAt: nowIso,
                  references: [
                    ...c.references,
                    {
                      id: `ref-up-${Date.now().toString(36)}`,
                      characterId: charId,
                      angle: 'three_quarter_front',
                      label: 'Uploaded Ref',
                      assetId: payload.asset.id,
                      approved: false,
                      notes: `${payload.asset.width}×${payload.asset.height}px local reference`,
                    },
                  ],
                }
              : c
          ),
          shots: markShotsAffectedByEntity(p.shots, 'character', charId),
        };
      }),
    }));
    if (payload.extractedPalette.length > 0) {
      setExtractedPalette(payload.extractedPalette);
    }
  };

  const handleUploadLocationRef = (
    locId: string,
    payload: { asset: Asset; extractedPalette: Array<{ hex: string; label: string }> }
  ) => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        const target = p.locations.find((l) => l.id === locId);
        if (!target || target.approvalStatus === 'locked') return p;
        return {
          ...p,
          updatedAt: nowIso,
          assets: [...p.assets, payload.asset],
          locations: p.locations.map((l) =>
            l.id === locId ? { ...l, assetIds: [...l.assetIds, payload.asset.id] } : l
          ),
          shots: markShotsAffectedByEntity(p.shots, 'location', locId),
        };
      }),
    }));
    if (payload.extractedPalette.length > 0) {
      setExtractedPalette(payload.extractedPalette);
    }
  };

  const handleUploadPropRef = (
    propId: string,
    payload: { asset: Asset; extractedPalette: Array<{ hex: string; label: string }> }
  ) => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        const target = p.props.find((pr) => pr.id === propId);
        if (!target || target.approvalStatus === 'locked' || target.approvalStatus === 'approved') {
          return p;
        }
        return {
          ...p,
          updatedAt: nowIso,
          assets: [...p.assets, payload.asset],
          props: p.props.map((pr) =>
            pr.id === propId ? { ...pr, assetId: payload.asset.id } : pr
          ),
          shots: markShotsAffectedByEntity(p.shots, 'prop', propId),
        };
      }),
    }));
    if (payload.extractedPalette.length > 0) {
      setExtractedPalette(payload.extractedPalette);
    }
  };

  const handleUploadStyleGuideRef = (payload: {
    asset: Asset;
    extractedPalette: Array<{ hex: string; label: string }>;
  }) => {
    if (!canEdit || activeProject.styleGuide.approvalStatus === 'locked') return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        return {
          ...p,
          updatedAt: nowIso,
          assets: [...p.assets, payload.asset],
          styleGuide: {
            ...p.styleGuide,
            referenceAssetIds: [...p.styleGuide.referenceAssetIds, payload.asset.id],
            palette:
              payload.extractedPalette.length > 0
                ? payload.extractedPalette
                : p.styleGuide.palette,
          },
          shots: markShotsAffectedByEntity(p.shots, 'style_guide', p.styleGuide.id),
        };
      }),
    }));
    if (payload.extractedPalette.length > 0) {
      setExtractedPalette(payload.extractedPalette);
    }
  };

  const addNewCharacter = () => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    const id = `char-${activeProject.id}-${Date.now().toString(36)}`;
    const newChar: Character = {
      id,
      projectId: activeProject.id,
      name: `New Character ${activeProject.characters.length + 1}`,
      roleInStory: 'Supporting Cast',
      identitySummary: 'Describe age, silhouette, and visual anchors.',
      heightScale: '5\'9"',
      physicalTraits: [],
      pinnedContinuityNotes: [],
      wardrobeBreakdown: [],
      textureNotes: [],
      references: [],
      appearances: [],
      approvalStatus: 'draft',
      updatedAt: nowIso,
    };
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? { ...p, characters: [...p.characters, newChar], updatedAt: nowIso }
          : p
      ),
    }));
    setSelectedCharId(id);
  };

  const addNewLocation = () => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    const id = `loc-${activeProject.id}-${Date.now().toString(36)}`;
    const newLoc: Location = {
      id,
      projectId: activeProject.id,
      name: `New Location ${activeProject.locations.length + 1}`,
      description: 'Describe architectural layout and camera sightlines.',
      architectureNotes: 'Key structural details.',
      lightingMotifs: 'Motivated practicals & atmosphere.',
      assetIds: [],
      continuityNotes: [],
      approvalStatus: 'draft',
    };
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? { ...p, locations: [...p.locations, newLoc], updatedAt: nowIso }
          : p
      ),
    }));
    setSelectedLocationId(id);
  };

  const addNewProp = () => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    const id = `prop-${activeProject.id}-${Date.now().toString(36)}`;
    const newProp: Prop = {
      id,
      projectId: activeProject.id,
      name: `New Prop ${activeProject.props.length + 1}`,
      description: 'Describe prop scale, condition, and story beat use.',
      materialNotes: 'Primary materials and surface wear.',
      continuityNotes: [],
      approvalStatus: 'draft',
    };
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === activeProject.id
          ? { ...p, props: [...p.props, newProp], updatedAt: nowIso }
          : p
      ),
    }));
    setSelectedPropId(id);
  };

  const openShotOnBoard = (shot: Shot) => {
    setActiveSceneFilter('all');
    selectShot(shot.id, true);
    navigate({ name: 'project', projectId: activeProject.id, stage: 'board' });
  };

  const setEntityStatus = (
    kind: 'character' | 'location' | 'prop' | 'style_guide',
    id: string,
    targetLabel: string,
    status: ApprovalStatus
  ) => {
    if (status === 'locked' && !canLk) return;
    if (status !== 'locked' && !canApp && !canEdit) return;
    const nowIso = new Date().toISOString();
    const approvalEntry: Approval = {
      id: `app-${kind}-${id}-${Date.now().toString(36)}`,
      projectId: activeProject.id,
      targetType: kind,
      targetId: id,
      status,
      actorId: currentUser.id,
      note: `${status.toUpperCase()} in Develop Bible`,
      createdAt: nowIso,
    };
    const activity: ActivityEvent = {
      id: `act-${kind}-${id}-${Date.now().toString(36)}`,
      projectId: activeProject.id,
      actorId: currentUser.id,
      action: `${status === 'locked' ? 'locked' : 'approved'} ${kind.replace('_', ' ')}`,
      targetLabel,
      createdAt: nowIso,
    };

    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        const base = {
          ...p,
          updatedAt: nowIso,
          approvals: [approvalEntry, ...p.approvals],
          activities: [activity, ...p.activities],
        };
        if (kind === 'character') {
          return {
            ...base,
            characters: p.characters.map((c) =>
              c.id === id ? { ...c, approvalStatus: status, updatedAt: nowIso } : c
            ),
          };
        }
        if (kind === 'location') {
          return {
            ...base,
            locations: p.locations.map((l) =>
              l.id === id ? { ...l, approvalStatus: status } : l
            ),
          };
        }
        if (kind === 'prop') {
          return {
            ...base,
            props: p.props.map((pr) =>
              pr.id === id ? { ...pr, approvalStatus: status } : pr
            ),
          };
        }
        return {
          ...base,
          styleGuide: { ...p.styleGuide, approvalStatus: status },
        };
      }),
    }));
  };

  const updateCharacter = (
    charId: string,
    updater: (ch: Character) => Character,
    markAffected = true
  ) => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        const target = p.characters.find((c) => c.id === charId);
        if (!target || target.approvalStatus === 'locked') return p;
        return {
          ...p,
          updatedAt: nowIso,
          characters: p.characters.map((c) =>
            c.id === charId ? { ...updater(c), updatedAt: nowIso } : c
          ),
          shots: markAffected
            ? markShotsAffectedByEntity(p.shots, 'character', charId)
            : p.shots,
        };
      }),
    }));
  };

  const toggleCharacterRefApproved = (charId: string, refId: string) => {
    if (!canApp && !canEdit) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        const target = p.characters.find((c) => c.id === charId);
        if (!target || target.approvalStatus === 'locked') return p;
        return {
          ...p,
          updatedAt: nowIso,
          characters: p.characters.map((c) =>
            c.id === charId
              ? {
                  ...c,
                  updatedAt: nowIso,
                  references: c.references.map((r) =>
                    r.id === refId ? { ...r, approved: !r.approved } : r
                  ),
                }
              : c
          ),
        };
      }),
    }));
  };

  const updateLocation = (
    locId: string,
    updater: (loc: Location) => Location,
    markAffected = true
  ) => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        const target = p.locations.find((l) => l.id === locId);
        if (!target || target.approvalStatus === 'locked') return p;
        return {
          ...p,
          updatedAt: nowIso,
          locations: p.locations.map((l) => (l.id === locId ? updater(l) : l)),
          shots: markAffected
            ? markShotsAffectedByEntity(p.shots, 'location', locId)
            : p.shots,
        };
      }),
    }));
  };

  const updateProp = (propId: string, updater: (pr: Prop) => Prop, markAffected = true) => {
    if (!canEdit) return;
    const nowIso = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== activeProject.id) return p;
        const target = p.props.find((pr) => pr.id === propId);
        if (!target || target.approvalStatus === 'locked') return p;
        return {
          ...p,
          updatedAt: nowIso,
          props: p.props.map((pr) => (pr.id === propId ? updater(pr) : pr)),
          shots: markAffected ? markShotsAffectedByEntity(p.shots, 'prop', propId) : p.shots,
        };
      }),
    }));
  };

  const addCharacterNote = () => {
    const clean = newNoteText.trim();
    if (!clean || !selectedChar || !canEdit || selectedChar.approvalStatus === 'locked') return;
    updateCharacter(selectedChar.id, (c) => ({
      ...c,
      pinnedContinuityNotes: [...c.pinnedContinuityNotes, clean],
    }));
    setNewNoteText('');
  };

  const addTrait = () => {
    const clean = newTraitText.trim();
    if (!clean || !selectedChar || !canEdit || selectedChar.approvalStatus === 'locked') return;
    updateCharacter(selectedChar.id, (c) => ({
      ...c,
      physicalTraits: [...c.physicalTraits, clean],
    }));
    setNewTraitText('');
  };

  const addWardrobeItem = () => {
    const item = newWardrobeItem.trim();
    const material = newWardrobeMaterial.trim();
    const note = newWardrobeNote.trim();
    if (!item || !selectedChar || !canEdit || selectedChar.approvalStatus === 'locked') return;
    updateCharacter(selectedChar.id, (c) => ({
      ...c,
      wardrobeBreakdown: [
        ...c.wardrobeBreakdown,
        {
          item,
          material: material || 'Standard finish',
          note: note || 'Continuity wardrobe item',
        },
      ],
    }));
    setNewWardrobeItem('');
    setNewWardrobeMaterial('');
    setNewWardrobeNote('');
  };

  const addCharacterAppearance = (sceneId: string) => {
    if (!selectedChar || !canEdit || selectedChar.approvalStatus === 'locked') return;
    const sc = activeProject.scenes.find((s) => s.id === sceneId);
    if (!sc || selectedChar.appearances.some((a) => a.sceneId === sceneId)) return;
    updateCharacter(
      selectedChar.id,
      (c) => ({
        ...c,
        appearances: [
          ...c.appearances,
          {
            id: `app-${c.id}-${sc.id}-${Date.now().toString(36)}`,
            characterId: c.id,
            sceneId: sc.id,
            wardrobe: c.wardrobeBreakdown[0]?.item ?? 'Primary wardrobe',
            condition: sc.timeOfDay,
            propsCarried: [],
            continuityNotes: `Scene ${sc.sceneNumber} continuity entry.`,
          },
        ],
      }),
      false
    );
  };

  const affectedCharShots = selectedChar
    ? activeProject.shots.filter((sh) => sh.characterIds.includes(selectedChar.id))
    : [];
  const affectedLocationShots = selectedLocation
    ? activeProject.shots.filter((sh) => sh.locationId === selectedLocation.id)
    : [];
  const affectedPropShots = selectedProp
    ? activeProject.shots.filter((sh) => sh.propIds.includes(selectedProp.id))
    : [];

  const renderConceptStamp = (status: ApprovalStatus) => {
    if (status === 'approved') {
      return (
        <span
          aria-label="Concept approved stamp"
          className="px-2 py-0.5 rounded-[2px] border-2 border-[rgba(89,179,110,0.75)] bg-[var(--status-approved-dim)] text-[var(--status-approved)] font-mono-tech text-[10px] font-bold tracking-widest uppercase inline-flex items-center gap-1 shrink-0"
        >
          <Award size={11} />
          <span>Concept Approved</span>
        </span>
      );
    }
    if (status === 'locked') {
      return (
        <span
          aria-label="Concept locked stamp"
          className="px-2 py-0.5 rounded-[2px] border-2 border-[rgba(123,163,204,0.75)] bg-[var(--status-locked-dim)] text-[var(--status-locked)] font-mono-tech text-[10px] font-bold tracking-widest uppercase inline-flex items-center gap-1 shrink-0"
        >
          <Lock size={11} />
          <span>Concept Locked</span>
        </span>
      );
    }
    return null;
  };

  const renderApprovalButtons = (
    kind: 'character' | 'location' | 'prop' | 'style_guide',
    id: string,
    label: string,
    status: ApprovalStatus
  ) => (
    <div className="flex items-center gap-1.5 shrink-0">
      {renderConceptStamp(status)}
      <button
        type="button"
        disabled={(!canApp && !canEdit) || status === 'locked'}
        onClick={() => setEntityStatus(kind, id, label, 'approved')}
        className={`h-[24px] px-2.5 rounded-[var(--radius-sm)] border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          status === 'approved'
            ? 'bg-[var(--status-approved-dim)] border-[rgba(89,179,110,0.55)] text-[var(--status-approved)]'
            : 'bg-[var(--surface-well)] border-[var(--divider-light)] text-[var(--text-primary)] hover:border-[var(--status-approved)]'
        }`}
      >
        <CheckCircle2 size={12} />
        <span>{status === 'approved' ? 'Approved' : 'Approve'}</span>
      </button>
      <button
        type="button"
        disabled={!canLk}
        onClick={() =>
          setEntityStatus(kind, id, label, status === 'locked' ? 'approved' : 'locked')
        }
        className={`h-[24px] px-2.5 rounded-[var(--radius-sm)] border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          status === 'locked'
            ? 'bg-[var(--status-locked-dim)] border-[rgba(123,163,204,0.55)] text-[var(--status-locked)]'
            : 'bg-[var(--surface-well)] border-[var(--divider-light)] text-[var(--text-primary)] hover:border-[var(--status-locked)]'
        }`}
      >
        <Lock size={12} />
        <span>{status === 'locked' ? 'Locked' : 'Lock'}</span>
      </button>
    </div>
  );

  const renderAffectedShots = (list: Shot[]) => {
    const outOfSyncCount = list.filter((s) => s.affectedByReferenceChange).length;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
            Affected Shots ({list.length})
          </span>
          {outOfSyncCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[9px] text-[var(--accent-amber-strong)]">
              {outOfSyncCount} OUT OF SYNC
            </span>
          )}
        </div>
        {list.length === 0 ? (
          <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-muted)]">
            No shots currently reference this entity.
          </div>
        ) : (
          <div className="space-y-1">
            {list.map((sh) => (
              <div
                key={sh.id}
                className={`p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border flex items-center justify-between gap-2 ${
                  sh.affectedByReferenceChange
                    ? 'border-[var(--accent-amber-border)]'
                    : 'border-[var(--divider-dark)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openShotOnBoard(sh)}
                  className="min-w-0 flex-1 text-left cursor-pointer hover:opacity-90"
                >
                  <div className="flex items-center gap-1.5 font-mono-tech text-[11px] font-semibold text-[var(--accent-amber)]">
                    <span>
                      {sh.shotCode} · {sh.type} · {sh.lens}
                    </span>
                    {sh.affectedByReferenceChange && (
                      <span className="px-1 py-0.2 rounded-[2px] bg-[var(--accent-amber-dim)] text-[9px] text-[var(--accent-amber-strong)]">
                        REF CHANGED
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--text-label)] truncate">
                    {sh.scriptPassage}
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  {sh.affectedByReferenceChange && (
                    <button
                      type="button"
                      disabled={!canRun || sh.status === 'locked'}
                      onClick={() => triggerShotRegen(sh)}
                      title="Regenerate shot frame to match updated reference"
                      className="h-[22px] px-1.5 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <RefreshCw size={10} />
                      <span>Regen</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openShotOnBoard(sh)}
                    aria-label={`Open ${sh.shotCode} on Board`}
                    className="h-[22px] w-[22px] flex items-center justify-center rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <ArrowUpRight size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Section Tabs Sub-Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-1 h-full">
          {DEVELOP_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            const count =
              id === 'characters'
                ? activeProject.characters.length
                : id === 'locations'
                  ? activeProject.locations.length
                  : id === 'props'
                    ? activeProject.props.length
                    : id === 'scene-state'
                      ? activeProject.sceneStates.length
                      : undefined;
            return (
              <button
                key={id}
                type="button"
                onClick={() =>
                  navigate({
                    name: 'project',
                    projectId: activeProject.id,
                    stage: 'develop',
                    developSection: id,
                  })
                }
                className={`h-[26px] px-2.5 rounded-[var(--radius-sm)] flex items-center gap-1.5 text-[11px] font-medium cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                    : 'text-[var(--text-label)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Icon size={13} />
                <span>{label}</span>
                {count !== undefined && (
                  <span className="font-mono-tech text-[10px] opacity-80">({count})</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canRun || activeProject.scenes.length === 0}
            onClick={runDevelopContinuityCheck}
            title="Run checkContinuity across scenes against Develop Bible entries"
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <ShieldCheck size={11} className="text-[var(--accent-amber)]" />
            <span>Check Continuity</span>
            {unresolvedContinuityCount > 0 && (
              <span className="font-mono-tech text-[9px] px-1 rounded-[2px] bg-[var(--accent-amber-dim)] text-[var(--accent-amber-strong)]">
                {unresolvedContinuityCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowContinuityPanel((v) => !v)}
            className={`h-[24px] px-2 rounded-[var(--radius-sm)] border font-mono-tech text-[10px] inline-flex items-center gap-1 cursor-pointer ${
              showContinuityPanel
                ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                : 'bg-[var(--surface-well)] border-[var(--divider-light)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
            }`}
          >
            <AlertTriangle size={11} />
            <span>Warnings ({allContinuityWarnings.length})</span>
          </button>

          <button
            type="button"
            disabled={!canEdit}
            onClick={handleSyncFromScript}
            title="Sync missing Characters, Locations, Props & Scene States from parsed script"
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <RefreshCw size={11} className="text-[var(--accent-amber)]" />
            <span>Sync from Script</span>
          </button>

          <button
            type="button"
            onClick={() => setJobsDrawerOpen(true)}
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-label)] hover:text-[var(--accent-amber)] hidden md:inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles size={11} className="text-[var(--accent-amber)]" />
            <span>Jobs Queue</span>
          </button>
        </div>
      </div>

      {/* Plain-language Consistency Notice */}
      <div className="shrink-0 px-3 py-1 bg-[var(--surface-panel)] border-b border-[var(--divider-dark)] flex items-center justify-between gap-3 text-[11px] text-[var(--text-label)]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Info size={12} className="text-[var(--accent-amber)] shrink-0" />
          <span className="truncate">
            Reference images improve consistency, but do not guarantee identity; director review is required.
          </span>
        </div>
        {extractedPalette && extractedPalette.length > 0 && canEdit && (
          <button
            type="button"
            onClick={() => applyExtractedPaletteToStyleGuide(extractedPalette)}
            className="h-[20px] px-2 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[9px] text-[var(--accent-amber-strong)] shrink-0 cursor-pointer hover:bg-[var(--accent-amber)] hover:text-[#111113]"
          >
            Apply Last Extracted Palette ({extractedPalette.length}) to Style Guide
          </button>
        )}
      </div>

      {/* Continuity Warnings Panel */}
      {showContinuityPanel && (
        <div className="shrink-0 max-h-[168px] overflow-y-auto px-3 py-2 bg-[var(--bg-raised)] border-b border-[var(--divider-dark)] space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono-tech uppercase text-[var(--text-muted)]">
            <span>Bible Continuity Warnings ({unresolvedContinuityCount} unresolved)</span>
            <button
              type="button"
              onClick={() => setShowContinuityPanel(false)}
              className="text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Hide
            </button>
          </div>
          {allContinuityWarnings.length === 0 ? (
            <div className="text-[11px] text-[var(--text-muted)] py-1">
              No continuity mismatches detected. Run &ldquo;Check Continuity&rdquo; after updating wardrobe, props, or locations.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
              {allContinuityWarnings.map((w) => (
                <div
                  key={w.id}
                  className={`p-2 rounded-[var(--radius-sm)] border text-[11px] flex items-start justify-between gap-2 ${
                    w.resolved
                      ? 'bg-[var(--surface-well)] border-[var(--divider-dark)] opacity-60'
                      : 'bg-[var(--surface-panel)] border-[var(--accent-amber-border)]'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 font-mono-tech text-[10px]">
                      <span className="text-[var(--accent-amber)]">SC {w.sceneNumber}</span>
                      <span className="uppercase text-[var(--text-muted)]">{w.severity}</span>
                    </div>
                    <div className="text-[var(--text-primary)] leading-snug">{w.message}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {w.affectedShotIds[0] && (
                      <button
                        type="button"
                        onClick={() => {
                          const shot = activeProject.shots.find((s) => s.id === w.affectedShotIds[0]);
                          if (shot) openShotOnBoard(shot);
                        }}
                        className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[9px] text-[var(--text-primary)] cursor-pointer"
                      >
                        Shot
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!canEdit && !canApp}
                      onClick={() => toggleContinuityResolved(w.sceneId, w.id)}
                      className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[9px] text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                    >
                      {w.resolved ? 'Reopen' : 'Resolve'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Sheet Job Strip */}
      {(activeSheetJob || failedSheetJob) && (
        <div className="shrink-0 px-3 py-1.5 bg-[var(--bg-raised)] border-b border-[var(--divider-dark)] flex items-center justify-between gap-3 text-[11px]">
          {activeSheetJob ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="font-mono-tech text-[10px] text-[var(--accent-amber)] font-semibold shrink-0">
                  SYNTHESIZING {activeSheetJob.progress}%
                </span>
                <span className="text-[var(--text-primary)] truncate">
                  {activeSheetJob.label ?? activeSheetJob.targetId}
                </span>
                <div className="w-36 h-[5px] rounded-full bg-[var(--bg-app)] overflow-hidden shrink-0">
                  <div
                    className="h-full bg-[var(--accent-amber)] transition-all duration-150"
                    style={{ width: `${Math.max(8, activeSheetJob.progress)}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => cancelJob(activeSheetJob.id)}
                className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
            </>
          ) : failedSheetJob ? (
            <>
              <div className="flex items-center gap-2 min-w-0 flex-1 text-[var(--status-failed)]">
                <AlertTriangle size={13} className="shrink-0" />
                <span className="font-semibold shrink-0">
                  {failedSheetJob.label ?? failedSheetJob.targetId}:
                </span>
                <span className="truncate">{failedSheetJob.errorMessage}</span>
              </div>
              <button
                type="button"
                disabled={!canRun}
                onClick={() => retryJob(failedSheetJob.id)}
                className="h-[22px] px-2.5 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              >
                <RefreshCw size={11} />
                <span>Retry</span>
              </button>
            </>
          ) : null}
        </div>
      )}

      {/* CHARACTERS BIBLE */}
      {activeSection === 'characters' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Character List */}
          <aside className="w-[235px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col min-h-0">
            <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Cast ({activeProject.characters.length})
              </span>
              <button
                type="button"
                disabled={!canEdit}
                onClick={addNewCharacter}
                className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Plus size={11} />
                <span>Add</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {activeProject.characters.length === 0 ? (
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-muted)] space-y-2">
                  <p>No characters built for {activeProject.title} yet.</p>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={handleSyncFromScript}
                      className="w-full h-[24px] rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] cursor-pointer"
                    >
                      Sync Cast from Script
                    </button>
                  )}
                </div>
              ) : (
                activeProject.characters.map((ch) => {
                  const active = ch.id === selectedChar?.id;
                  const heroRef =
                    ch.references.find((r) => r.angle === 'hero_portrait') ?? ch.references[0];
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedCharId(ch.id)}
                      className={`w-full p-2 rounded-[var(--radius-sm)] border text-left flex items-center gap-2.5 cursor-pointer ${
                        active
                          ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                          : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                      }`}
                    >
                      <div className="w-[46px] shrink-0">
                        <CinemaFrame
                          asset={activeProject.assets.find((a) => a.id === heroRef?.assetId)}
                          assetId={heroRef?.assetId}
                          shotType="CU"
                          tiny
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                          {ch.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-label)] truncate">
                          {ch.roleInStory}
                        </div>
                        <div className="font-mono-tech text-[10px] text-[var(--accent-amber)] uppercase mt-0.5">
                          {ch.approvalStatus.replace('_', ' ')} · {ch.references.length} REFS
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Center Character Sheet Bible */}
          {selectedChar ? (
            <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-4 space-y-4">
              {selectedChar.approvalStatus === 'locked' && (
                <div className="px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--status-locked-dim)] border border-[rgba(123,163,204,0.45)] flex items-center gap-2 text-[11px] text-[var(--status-locked)]">
                  <Lock size={12} />
                  <span>
                    {selectedChar.name} is LOCKED. Unlock to edit traits, wardrobe, or regenerate reference sheets.
                  </span>
                </div>
              )}

              <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                    <div className="w-[180px]">
                      <CustomTextInput
                        ariaLabel="Character Name"
                        disabled={!canEdit || selectedChar.approvalStatus === 'locked'}
                        value={selectedChar.name}
                        onChange={(name) =>
                          updateCharacter(selectedChar.id, (c) => ({ ...c, name }))
                        }
                      />
                    </div>
                    <div className="w-[170px]">
                      <CustomTextInput
                        ariaLabel="Character Role"
                        disabled={!canEdit || selectedChar.approvalStatus === 'locked'}
                        value={selectedChar.roleInStory}
                        onChange={(roleInStory) =>
                          updateCharacter(selectedChar.id, (c) => ({ ...c, roleInStory }), false)
                        }
                      />
                    </div>
                    <div className="w-[90px]">
                      <CustomTextInput
                        ariaLabel="Character Height Scale"
                        disabled={!canEdit || selectedChar.approvalStatus === 'locked'}
                        value={selectedChar.heightScale}
                        onChange={(heightScale) =>
                          updateCharacter(selectedChar.id, (c) => ({ ...c, heightScale }))
                        }
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center bg-[var(--surface-well)] border border-[var(--divider-dark)] rounded-[var(--radius-sm)] p-0.5">
                      <button
                        type="button"
                        onClick={() => setCharSubTab('identity')}
                        className={`h-[22px] px-2.5 rounded-[2px] text-[11px] cursor-pointer ${
                          charSubTab === 'identity'
                            ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                            : 'text-[var(--text-label)]'
                        }`}
                      >
                        Identity &amp; Turnaround
                      </button>
                      <button
                        type="button"
                        onClick={() => setCharSubTab('appearances')}
                        className={`h-[22px] px-2.5 rounded-[2px] text-[11px] cursor-pointer ${
                          charSubTab === 'appearances'
                            ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                            : 'text-[var(--text-label)]'
                        }`}
                      >
                        Per-Scene Appearances ({selectedChar.appearances.length})
                      </button>
                    </div>
                    {renderApprovalButtons(
                      'character',
                      selectedChar.id,
                      selectedChar.name,
                      selectedChar.approvalStatus
                    )}
                  </div>
                </div>

                <CustomTextArea
                  ariaLabel="Character Identity Summary"
                  rows={2}
                  disabled={!canEdit || selectedChar.approvalStatus === 'locked'}
                  value={selectedChar.identitySummary}
                  onChange={(identitySummary) =>
                    updateCharacter(selectedChar.id, (c) => ({ ...c, identitySummary }))
                  }
                />
              </div>

              {charSubTab === 'identity' ? (
                <>
                  {/* Turnaround & Height Scale */}
                  <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
                        Costume &amp; Anatomy Turnaround ({selectedChar.heightScale})
                      </span>
                      <button
                        type="button"
                        disabled={
                          !canRun ||
                          selectedChar.approvalStatus === 'locked' ||
                          activeProject.jobs.some(
                            (j) =>
                              j.kind === 'build_reference_sheet' &&
                              j.targetId === selectedChar.id &&
                              (j.status === 'queued' || j.status === 'running')
                          )
                        }
                        onClick={() =>
                          triggerSheetJob('character', selectedChar.id, selectedChar.name)
                        }
                        className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Sparkles size={12} />
                        <span>
                          {selectedChar.references.length === 0 ? 'Generate Sheet' : 'Regenerate Sheet'}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-[52px_1fr] gap-2 items-stretch">
                      <div className="rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] p-1.5 flex flex-col justify-between font-mono-tech text-[9px] text-[var(--text-muted)]">
                        <span>6ft</span>
                        <span>5ft</span>
                        <span>4ft</span>
                        <span>3ft</span>
                        <span>2ft</span>
                        <span>1ft</span>
                        <span>0ft</span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                        {selectedChar.references
                          .filter(
                            (r) =>
                              r.angle !== 'expression' && r.angle !== 'hero_portrait'
                          )
                          .map((ref) => (
                            <div
                              key={ref.id}
                              className={`p-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border space-y-1 ${
                                ref.approved
                                  ? 'border-[rgba(89,179,110,0.5)]'
                                  : 'border-[var(--divider-dark)]'
                              }`}
                            >
                              <CinemaFrame
                                asset={activeProject.assets.find((a) => a.id === ref.assetId)}
                                assetId={ref.assetId}
                                shotCode={ref.label}
                                shotType="MS"
                                aspectRatio="4:5"
                                compact
                              />
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono-tech text-[10px] text-[var(--text-primary)] truncate">
                                  {ref.label}
                                </span>
                                <button
                                  type="button"
                                  disabled={(!canApp && !canEdit) || selectedChar.approvalStatus === 'locked'}
                                  onClick={() => toggleCharacterRefApproved(selectedChar.id, ref.id)}
                                  title={ref.approved ? 'Reference Approved (Protected)' : 'Approve Reference'}
                                  className={`px-1 py-0.5 rounded-[2px] font-mono-tech text-[9px] cursor-pointer disabled:opacity-40 ${
                                    ref.approved
                                      ? 'bg-[var(--status-approved-dim)] text-[var(--status-approved)]'
                                      : 'bg-[var(--surface-panel)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {ref.approved ? 'LOCKED' : 'APPROVE'}
                                </button>
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] truncate">
                                {ref.notes}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>

                    <ReferenceUploadZone
                      projectId={activeProject.id}
                      assetKind="character_ref"
                      labelPrefix={selectedChar.name}
                      disabled={!canEdit || selectedChar.approvalStatus === 'locked'}
                      onUploaded={(payload) => handleUploadCharacterRef(selectedChar.id, payload)}
                    />
                  </div>

                  {/* Hero Portrait + Expression Set + Wardrobe Breakdown */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                        Hero Portrait &amp; Expression Studies
                      </span>
                      {selectedChar.references.filter(
                        (r) => r.angle === 'hero_portrait' || r.angle === 'expression'
                      ).length === 0 ? (
                        <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-muted)]">
                          No hero portrait or expression pass yet. Click &ldquo;Generate Sheet&rdquo; above.
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          {selectedChar.references
                            .filter((r) => r.angle === 'hero_portrait' || r.angle === 'expression')
                            .map((ref) => (
                              <div
                                key={ref.id}
                                className={`p-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border space-y-1 ${
                                  ref.approved
                                    ? 'border-[rgba(89,179,110,0.5)]'
                                    : 'border-[var(--divider-dark)]'
                                }`}
                              >
                                <CinemaFrame
                                  asset={activeProject.assets.find((a) => a.id === ref.assetId)}
                                  assetId={ref.assetId}
                                  shotCode={ref.label}
                                  shotType="CU"
                                  compact
                                />
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono-tech text-[10px] text-[var(--text-primary)] truncate">
                                    {ref.label}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={(!canApp && !canEdit) || selectedChar.approvalStatus === 'locked'}
                                    onClick={() => toggleCharacterRefApproved(selectedChar.id, ref.id)}
                                    className={`px-1 py-0.5 rounded-[2px] font-mono-tech text-[9px] cursor-pointer disabled:opacity-40 ${
                                      ref.approved
                                        ? 'bg-[var(--status-approved-dim)] text-[var(--status-approved)]'
                                        : 'bg-[var(--surface-panel)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {ref.approved ? 'OK' : 'APP'}
                                  </button>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>

                    <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                        Wardrobe, Physical Traits &amp; Texture Callouts
                      </span>
                      <div className="space-y-1.5">
                        {selectedChar.wardrobeBreakdown.map((w, idx) => (
                          <div
                            key={`${w.item}-${idx}`}
                            className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {w.item}
                                </span>
                                <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                                  {w.material}
                                </span>
                              </div>
                              <div className="text-[var(--text-label)] mt-0.5">{w.note}</div>
                            </div>
                            {canEdit && selectedChar.approvalStatus !== 'locked' && (
                              <button
                                type="button"
                                aria-label={`Remove ${w.item}`}
                                onClick={() =>
                                  updateCharacter(selectedChar.id, (c) => ({
                                    ...c,
                                    wardrobeBreakdown: c.wardrobeBreakdown.filter((_, i) => i !== idx),
                                  }))
                                }
                                className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer shrink-0"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        ))}

                        {canEdit && selectedChar.approvalStatus !== 'locked' && (
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_1fr_28px] gap-1 pt-1">
                            <CustomTextInput
                              ariaLabel="Wardrobe item"
                              placeholder="Wardrobe item…"
                              value={newWardrobeItem}
                              onChange={setNewWardrobeItem}
                            />
                            <CustomTextInput
                              ariaLabel="Wardrobe material"
                              placeholder="Material…"
                              value={newWardrobeMaterial}
                              onChange={setNewWardrobeMaterial}
                            />
                            <CustomTextInput
                              ariaLabel="Wardrobe note"
                              placeholder="Condition/note…"
                              value={newWardrobeNote}
                              onChange={setNewWardrobeNote}
                            />
                            <button
                              type="button"
                              aria-label="Add Wardrobe Item"
                              onClick={addWardrobeItem}
                              className="h-[26px] rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[var(--divider-dark)] space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                            TRAITS:
                          </span>
                          {selectedChar.physicalTraits.map((tr, idx) => (
                            <span
                              key={`${tr}-${idx}`}
                              className="px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[10px] text-[var(--text-primary)] inline-flex items-center gap-1"
                            >
                              <span>{tr}</span>
                              {canEdit && selectedChar.approvalStatus !== 'locked' && (
                                <button
                                  type="button"
                                  aria-label={`Remove trait ${tr}`}
                                  onClick={() =>
                                    updateCharacter(selectedChar.id, (c) => ({
                                      ...c,
                                      physicalTraits: c.physicalTraits.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                        {canEdit && selectedChar.approvalStatus !== 'locked' && (
                          <div className="flex gap-1.5">
                            <CustomTextInput
                              ariaLabel="Add physical trait"
                              placeholder="Add physical trait…"
                              value={newTraitText}
                              onChange={setNewTraitText}
                            />
                            <button
                              type="button"
                              aria-label="Add Physical Trait"
                              onClick={addTrait}
                              className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-primary)] cursor-pointer"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  {canEdit &&
                    selectedChar.approvalStatus !== 'locked' &&
                    activeProject.scenes.some(
                      (sc) => !selectedChar.appearances.some((a) => a.sceneId === sc.id)
                    ) && (
                      <div className="p-2.5 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-label)]">
                          Add per-scene continuity appearance:
                        </span>
                        <div className="w-[260px]">
                          <CustomSelect<string>
                            ariaLabel="Add Appearance for Scene"
                            compact
                            value=""
                            options={[
                              { value: '', label: 'Select scene to add…', disabled: true },
                              ...activeProject.scenes
                                .filter(
                                  (sc) => !selectedChar.appearances.some((a) => a.sceneId === sc.id)
                                )
                                .map((sc) => ({
                                  value: sc.id,
                                  label: `Sc ${sc.sceneNumber} · ${sc.slugline}`,
                                })),
                            ]}
                            onChange={(scId) => {
                              if (scId) addCharacterAppearance(scId);
                            }}
                          />
                        </div>
                      </div>
                    )}

                  {selectedChar.appearances.map((app) => {
                    const scene = activeProject.scenes.find((sc) => sc.id === app.sceneId);
                    const editable = canEdit && selectedChar.approvalStatus !== 'locked';
                    return (
                      <div
                        key={app.id}
                        className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2 text-[12px]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono-tech text-[11px] font-semibold text-[var(--accent-amber)]">
                            SC {scene?.sceneNumber ?? '?'} · {scene?.slugline ?? app.sceneId}
                          </span>
                          <span className="font-mono-tech text-[10px] text-[var(--text-label)]">
                            PROPS: {app.propsCarried.join(', ') || 'None'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                          <div className="space-y-1">
                            <span className="text-[var(--text-muted)] block">Wardrobe</span>
                            <CustomTextInput
                              ariaLabel={`Appearance wardrobe Sc ${scene?.sceneNumber ?? ''}`}
                              disabled={!editable}
                              value={app.wardrobe}
                              onChange={(wardrobe) =>
                                updateCharacter(selectedChar.id, (c) => ({
                                  ...c,
                                  appearances: c.appearances.map((a) =>
                                    a.id === app.id ? { ...a, wardrobe } : a
                                  ),
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="text-[var(--text-muted)] block">Condition</span>
                            <CustomTextInput
                              ariaLabel={`Appearance condition Sc ${scene?.sceneNumber ?? ''}`}
                              disabled={!editable}
                              value={app.condition}
                              onChange={(condition) =>
                                updateCharacter(selectedChar.id, (c) => ({
                                  ...c,
                                  appearances: c.appearances.map((a) =>
                                    a.id === app.id ? { ...a, condition } : a
                                  ),
                                }))
                              }
                            />
                          </div>
                        </div>
                        <div className="space-y-1 text-[11px]">
                          <span className="text-[var(--text-muted)] block">Continuity Notes</span>
                          <CustomTextInput
                            ariaLabel={`Appearance continuity Sc ${scene?.sceneNumber ?? ''}`}
                            disabled={!editable}
                            value={app.continuityNotes}
                            onChange={(continuityNotes) =>
                              updateCharacter(
                                selectedChar.id,
                                (c) => ({
                                  ...c,
                                  appearances: c.appearances.map((a) =>
                                    a.id === app.id ? { ...a, continuityNotes } : a
                                  ),
                                }),
                                false
                              )
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </main>
          ) : (
            <main className="flex-1 flex items-center justify-center bg-[var(--surface-well)] text-[12px] text-[var(--text-muted)]">
              Select or build a character to inspect their Bible.
            </main>
          )}

          {/* Right Continuity & Affected Shots Rail */}
          {selectedChar && (
            <aside className="w-[300px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] p-3 space-y-4 overflow-y-auto">
              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                  Pinned Continuity Notes
                </span>
                {selectedChar.pinnedContinuityNotes.map((note, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-primary)] flex items-start justify-between gap-2"
                  >
                    <span className="leading-snug">{note}</span>
                    {canEdit && selectedChar.approvalStatus !== 'locked' && (
                      <button
                        type="button"
                        aria-label={`Remove note ${idx + 1}`}
                        onClick={() =>
                          updateCharacter(selectedChar.id, (c) => ({
                            ...c,
                            pinnedContinuityNotes: c.pinnedContinuityNotes.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer shrink-0"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
                {canEdit && selectedChar.approvalStatus !== 'locked' && (
                  <div className="flex gap-1.5">
                    <CustomTextInput
                      ariaLabel="Add continuity note"
                      value={newNoteText}
                      placeholder="Pin continuity rule…"
                      onChange={setNewNoteText}
                    />
                    <button
                      type="button"
                      onClick={addCharacterNote}
                      aria-label="Pin Continuity Note"
                      className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--divider-dark)]">
                {renderAffectedShots(affectedCharShots)}
              </div>
            </aside>
          )}
        </div>
      )}

      {/* LOCATIONS BIBLE */}
      {activeSection === 'locations' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside className="w-[235px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col min-h-0">
            <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Locations ({activeProject.locations.length})
              </span>
              <button
                type="button"
                disabled={!canEdit}
                onClick={addNewLocation}
                className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Plus size={11} />
                <span>Add</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {activeProject.locations.length === 0 ? (
                <div className="p-3 text-[11px] text-[var(--text-muted)]">
                  No locations defined yet. Click &ldquo;Sync from Script&rdquo; or &ldquo;Add&rdquo;.
                </div>
              ) : (
                activeProject.locations.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => setSelectedLocationId(loc.id)}
                    className={`w-full p-2 rounded-[var(--radius-sm)] border text-left space-y-1 cursor-pointer ${
                      loc.id === selectedLocation?.id
                        ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                        : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                    }`}
                  >
                    <CinemaFrame
                      asset={activeProject.assets.find((a) => a.id === loc.assetIds[0])}
                      assetId={loc.assetIds[0]}
                      shotType="WIDE"
                      tiny
                    />
                    <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                      {loc.name}
                    </div>
                    <div className="font-mono-tech text-[10px] text-[var(--accent-amber)] uppercase">
                      {loc.approvalStatus}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          {selectedLocation ? (
            <main className="flex-1 min-w-0 overflow-y-auto bg-[var(--surface-well)] p-4 space-y-4">
              <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <CustomTextInput
                      ariaLabel="Location Name"
                      disabled={!canEdit || selectedLocation.approvalStatus === 'locked'}
                      value={selectedLocation.name}
                      onChange={(name) =>
                        updateLocation(selectedLocation.id, (l) => ({ ...l, name }))
                      }
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        !canRun ||
                        selectedLocation.approvalStatus === 'locked' ||
                        selectedLocation.approvalStatus === 'approved'
                      }
                      onClick={() =>
                        triggerSheetJob('location', selectedLocation.id, selectedLocation.name)
                      }
                      className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Sparkles size={12} />
                      <span>Generate Sheet</span>
                    </button>
                    {renderApprovalButtons(
                      'location',
                      selectedLocation.id,
                      selectedLocation.name,
                      selectedLocation.approvalStatus
                    )}
                  </div>
                </div>
                <CustomTextArea
                  ariaLabel="Location Description"
                  rows={2}
                  disabled={!canEdit || selectedLocation.approvalStatus === 'locked'}
                  value={selectedLocation.description}
                  onChange={(description) =>
                    updateLocation(selectedLocation.id, (l) => ({ ...l, description }))
                  }
                />
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {selectedLocation.assetIds.length === 0 ? (
                    <div className="md:col-span-3 p-4 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-muted)] text-center">
                      No location plates generated yet. Click &ldquo;Generate Sheet&rdquo; above or upload a local plate below.
                    </div>
                  ) : (
                    selectedLocation.assetIds.map((aid) => (
                      <div
                        key={aid}
                        className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-1.5"
                      >
                        <CinemaFrame
                          asset={activeProject.assets.find((a) => a.id === aid)}
                          assetId={aid}
                          shotType="WIDE"
                          compact
                        />
                        <div className="font-mono-tech text-[10px] text-[var(--text-label)] truncate">
                          {activeProject.assets.find((a) => a.id === aid)?.label ?? aid}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <ReferenceUploadZone
                  projectId={activeProject.id}
                  assetKind="location_ref"
                  labelPrefix={selectedLocation.name}
                  disabled={!canEdit || selectedLocation.approvalStatus === 'locked'}
                  onUploaded={(payload) => handleUploadLocationRef(selectedLocation.id, payload)}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5 text-[12px]">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)] block">
                    Architecture, Lighting Motifs &amp; Continuity
                  </span>
                  <CustomTextArea
                    ariaLabel="Architecture Notes"
                    rows={2}
                    disabled={!canEdit || selectedLocation.approvalStatus === 'locked'}
                    value={selectedLocation.architectureNotes}
                    onChange={(architectureNotes) =>
                      updateLocation(selectedLocation.id, (l) => ({ ...l, architectureNotes }))
                    }
                  />
                  <CustomTextArea
                    ariaLabel="Lighting Motifs"
                    rows={2}
                    disabled={!canEdit || selectedLocation.approvalStatus === 'locked'}
                    value={selectedLocation.lightingMotifs}
                    onChange={(lightingMotifs) =>
                      updateLocation(selectedLocation.id, (l) => ({ ...l, lightingMotifs }))
                    }
                  />
                  <div className="space-y-1 pt-1">
                    {selectedLocation.continuityNotes.map((cn, idx) => (
                      <div
                        key={idx}
                        className="p-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] flex items-center justify-between gap-2"
                      >
                        <span>{cn}</span>
                        {canEdit && selectedLocation.approvalStatus !== 'locked' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateLocation(selectedLocation.id, (l) => ({
                                ...l,
                                continuityNotes: l.continuityNotes.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    ))}
                    {canEdit && selectedLocation.approvalStatus !== 'locked' && (
                      <div className="flex gap-1.5">
                        <CustomTextInput
                          ariaLabel="Add location continuity note"
                          placeholder="Add location continuity note…"
                          value={newLocNote}
                          onChange={setNewLocNote}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const clean = newLocNote.trim();
                            if (!clean) return;
                            updateLocation(selectedLocation.id, (l) => ({
                              ...l,
                              continuityNotes: [...l.continuityNotes, clean],
                            }));
                            setNewLocNote('');
                          }}
                          className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-primary)] cursor-pointer"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-1.5">
                  {renderAffectedShots(affectedLocationShots)}
                </div>
              </div>
            </main>
          ) : (
            <main className="flex-1 flex items-center justify-center bg-[var(--surface-well)] text-[12px] text-[var(--text-muted)]">
              No locations defined for this project.
            </main>
          )}
        </div>
      )}

      {/* PROPS BIBLE */}
      {activeSection === 'props' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside className="w-[235px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col min-h-0">
            <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Hero Props ({activeProject.props.length})
              </span>
              <button
                type="button"
                disabled={!canEdit}
                onClick={addNewProp}
                className="h-[20px] px-1.5 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[10px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Plus size={11} />
                <span>Add</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {activeProject.props.length === 0 ? (
                <div className="p-3 text-[11px] text-[var(--text-muted)]">
                  No props catalogued yet. Click &ldquo;Sync from Script&rdquo; or &ldquo;Add&rdquo;.
                </div>
              ) : (
                activeProject.props.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setSelectedPropId(pr.id)}
                    className={`w-full p-2 rounded-[var(--radius-sm)] border text-left space-y-1 cursor-pointer ${
                      pr.id === selectedProp?.id
                        ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                        : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                    }`}
                  >
                    <CinemaFrame
                      asset={activeProject.assets.find((a) => a.id === pr.assetId)}
                      assetId={pr.assetId}
                      shotType="INSERT"
                      tiny
                    />
                    <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                      {pr.name}
                    </div>
                    <div className="font-mono-tech text-[10px] text-[var(--accent-amber)] uppercase">
                      {pr.approvalStatus}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          {selectedProp ? (
            <main className="flex-1 min-w-0 overflow-y-auto bg-[var(--surface-well)] p-4 space-y-4">
              <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <CustomTextInput
                      ariaLabel="Prop Name"
                      disabled={!canEdit || selectedProp.approvalStatus === 'locked'}
                      value={selectedProp.name}
                      onChange={(name) => updateProp(selectedProp.id, (pr) => ({ ...pr, name }))}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        !canRun ||
                        selectedProp.approvalStatus === 'locked' ||
                        selectedProp.approvalStatus === 'approved'
                      }
                      onClick={() => triggerSheetJob('prop', selectedProp.id, selectedProp.name)}
                      className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 hover:bg-[var(--accent-amber-strong)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Sparkles size={12} />
                      <span>Generate Sheet</span>
                    </button>
                    {renderApprovalButtons(
                      'prop',
                      selectedProp.id,
                      selectedProp.name,
                      selectedProp.approvalStatus
                    )}
                  </div>
                </div>
                <CustomTextArea
                  ariaLabel="Prop Description"
                  rows={2}
                  disabled={!canEdit || selectedProp.approvalStatus === 'locked'}
                  value={selectedProp.description}
                  onChange={(description) =>
                    updateProp(selectedProp.id, (pr) => ({ ...pr, description }))
                  }
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
                  <CinemaFrame
                    asset={activeProject.assets.find((a) => a.id === selectedProp.assetId)}
                    assetId={selectedProp.assetId}
                    shotType="INSERT"
                    compact
                  />
                  <ReferenceUploadZone
                    projectId={activeProject.id}
                    assetKind="prop_ref"
                    labelPrefix={selectedProp.name}
                    disabled={
                      !canEdit ||
                      selectedProp.approvalStatus === 'locked' ||
                      selectedProp.approvalStatus === 'approved'
                    }
                    onUploaded={(payload) => handleUploadPropRef(selectedProp.id, payload)}
                  />
                  <div className="space-y-1">
                    <span className="font-mono-tech text-[10px] text-[var(--text-muted)] block">
                      MATERIAL &amp; FINISH NOTES
                    </span>
                    <CustomTextInput
                      ariaLabel="Prop Material Notes"
                      disabled={!canEdit || selectedProp.approvalStatus === 'locked'}
                      value={selectedProp.materialNotes}
                      onChange={(materialNotes) =>
                        updateProp(selectedProp.id, (pr) => ({ ...pr, materialNotes }))
                      }
                    />
                  </div>
                  {selectedProp.continuityNotes.map((cn, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] text-[var(--text-label)] flex items-center justify-between gap-2"
                    >
                      <span>{cn}</span>
                      {canEdit && selectedProp.approvalStatus !== 'locked' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateProp(selectedProp.id, (pr) => ({
                              ...pr,
                              continuityNotes: pr.continuityNotes.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                  {canEdit && selectedProp.approvalStatus !== 'locked' && (
                    <div className="flex gap-1.5">
                      <CustomTextInput
                        ariaLabel="Add prop continuity note"
                        placeholder="Add prop continuity rule…"
                        value={newPropNote}
                        onChange={setNewPropNote}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = newPropNote.trim();
                          if (!clean) return;
                          updateProp(selectedProp.id, (pr) => ({
                            ...pr,
                            continuityNotes: [...pr.continuityNotes, clean],
                          }));
                          setNewPropNote('');
                        }}
                        className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-primary)] cursor-pointer"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  )}
                </div>
                <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)]">
                  {renderAffectedShots(affectedPropShots)}
                </div>
              </div>
            </main>
          ) : (
            <main className="flex-1 flex items-center justify-center bg-[var(--surface-well)] text-[12px] text-[var(--text-muted)]">
              No hero props selected.
            </main>
          )}
        </div>
      )}

      {/* STYLE GUIDE */}
      {activeSection === 'style-guide' && (
        <main className="flex-1 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-4 space-y-4">
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Cinematography &amp; Color Style Guide — {activeProject.title}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() =>
                    updateDb((prev) => ({
                      ...prev,
                      projects: prev.projects.map((p) =>
                        p.id === activeProject.id
                          ? {
                              ...p,
                              shots: markShotsAffectedByEntity(
                                p.shots,
                                'style_guide',
                                p.styleGuide.id
                              ),
                            }
                          : p
                      ),
                    }))
                  }
                  className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <ShieldCheck size={12} className="text-[var(--accent-amber)]" />
                  <span>Flag Shots on Palette Update</span>
                </button>
                {renderApprovalButtons(
                  'style_guide',
                  activeProject.styleGuide.id,
                  'Style Guide',
                  activeProject.styleGuide.approvalStatus
                )}
              </div>
            </div>
            <CustomTextArea
              ariaLabel="Visual Tone"
              rows={2}
              disabled={!canEdit || activeProject.styleGuide.approvalStatus === 'locked'}
              value={activeProject.styleGuide.visualTone}
              onChange={(visualTone) =>
                updateDb((prev) => ({
                  ...prev,
                  projects: prev.projects.map((p) =>
                    p.id === activeProject.id
                      ? { ...p, styleGuide: { ...p.styleGuide, visualTone } }
                      : p
                  ),
                }))
              }
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-1.5">
              <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                LIGHTING LANGUAGE
              </span>
              <CustomTextArea
                ariaLabel="Lighting Language"
                rows={3}
                disabled={!canEdit || activeProject.styleGuide.approvalStatus === 'locked'}
                value={activeProject.styleGuide.lightingLanguage}
                onChange={(lightingLanguage) =>
                  updateDb((prev) => ({
                    ...prev,
                    projects: prev.projects.map((p) =>
                      p.id === activeProject.id
                        ? { ...p, styleGuide: { ...p.styleGuide, lightingLanguage } }
                        : p
                    ),
                  }))
                }
              />
            </div>
            <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-1.5">
              <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                LENS LANGUAGE
              </span>
              <CustomTextArea
                ariaLabel="Lens Language"
                rows={3}
                disabled={!canEdit || activeProject.styleGuide.approvalStatus === 'locked'}
                value={activeProject.styleGuide.lensLanguage}
                onChange={(lensLanguage) =>
                  updateDb((prev) => ({
                    ...prev,
                    projects: prev.projects.map((p) =>
                      p.id === activeProject.id
                        ? { ...p, styleGuide: { ...p.styleGuide, lensLanguage } }
                        : p
                    ),
                  }))
                }
              />
            </div>
            <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-1.5">
              <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                COLOR GRADE
              </span>
              <CustomTextArea
                ariaLabel="Color Grade Notes"
                rows={3}
                disabled={!canEdit || activeProject.styleGuide.approvalStatus === 'locked'}
                value={activeProject.styleGuide.colorGradeNotes}
                onChange={(colorGradeNotes) =>
                  updateDb((prev) => ({
                    ...prev,
                    projects: prev.projects.map((p) =>
                      p.id === activeProject.id
                        ? { ...p, styleGuide: { ...p.styleGuide, colorGradeNotes } }
                        : p
                    ),
                  }))
                }
              />
            </div>
          </div>

          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
                Show LUT Palette Swatches ({activeProject.styleGuide.palette.length})
              </span>
              {canEdit && activeProject.styleGuide.approvalStatus !== 'locked' && (
                <div className="flex items-center gap-1.5">
                  <div className="w-[88px]">
                    <CustomTextInput
                      ariaLabel="Swatch Hex"
                      value={newSwatchHex}
                      onChange={setNewSwatchHex}
                    />
                  </div>
                  <div className="w-[140px]">
                    <CustomTextInput
                      ariaLabel="Swatch Label"
                      placeholder="Swatch name…"
                      value={newSwatchLabel}
                      onChange={setNewSwatchLabel}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const hex = newSwatchHex.trim();
                      const label = newSwatchLabel.trim();
                      if (!/^#[0-9a-fA-F]{3,8}$/.test(hex) || !label) return;
                      updateDb((prev) => ({
                        ...prev,
                        projects: prev.projects.map((p) =>
                          p.id === activeProject.id
                            ? {
                                ...p,
                                styleGuide: {
                                  ...p.styleGuide,
                                  palette: [...p.styleGuide.palette, { hex, label }],
                                },
                              }
                            : p
                        ),
                      }));
                      setNewSwatchLabel('');
                    }}
                    className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Add Swatch</span>
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {activeProject.styleGuide.palette.map((sw, idx) => (
                <div
                  key={`${sw.hex}-${idx}`}
                  className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-1.5"
                >
                  <div
                    className="h-10 w-full rounded-[2px] border border-[var(--divider-light)]"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                      {sw.label}
                    </span>
                    {canEdit &&
                      activeProject.styleGuide.approvalStatus !== 'locked' &&
                      activeProject.styleGuide.palette.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove swatch ${sw.label}`}
                          onClick={() =>
                            updateDb((prev) => ({
                              ...prev,
                              projects: prev.projects.map((p) =>
                                p.id === activeProject.id
                                  ? {
                                      ...p,
                                      styleGuide: {
                                        ...p.styleGuide,
                                        palette: p.styleGuide.palette.filter((_, i) => i !== idx),
                                      },
                                    }
                                  : p
                              ),
                            }))
                          }
                          className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                  </div>
                  <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    {sw.hex}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <ReferenceUploadZone
              projectId={activeProject.id}
              assetKind="mood_ref"
              labelPrefix="Style LUT Ref"
              disabled={!canEdit || activeProject.styleGuide.approvalStatus === 'locked'}
              onUploaded={handleUploadStyleGuideRef}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {activeProject.styleGuide.referenceAssetIds.map((aid) => (
                <div
                  key={aid}
                  className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-1"
                >
                  <CinemaFrame
                    asset={activeProject.assets.find((a) => a.id === aid)}
                    assetId={aid}
                    shotType="WIDE"
                    compact
                  />
                  <div className="font-mono-tech text-[10px] text-[var(--text-label)] truncate">
                    {activeProject.assets.find((a) => a.id === aid)?.label ?? aid}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
      )}

      {/* SCENE STATE */}
      {activeSection === 'scene-state' && (
        <main className="flex-1 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-4 space-y-3">
          {activeProject.sceneStates.length === 0 ? (
            <div className="p-6 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] text-center space-y-2.5">
              <p className="text-[12px] text-[var(--text-muted)]">
                No scene states recorded yet for {activeProject.title}.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleSyncFromScript}
                  className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={12} />
                  <span>Initialize Scene States from Script</span>
                </button>
              )}
            </div>
          ) : (
            activeProject.sceneStates.map((ss) => {
              const sc = activeProject.scenes.find((s) => s.id === ss.sceneId);
              const updateSceneState = (patch: Partial<SceneState>) => {
                if (!canEdit) return;
                updateDb((prev) => ({
                  ...prev,
                  projects: prev.projects.map((p) =>
                    p.id === activeProject.id
                      ? {
                          ...p,
                          sceneStates: p.sceneStates.map((item) =>
                            item.id === ss.id ? { ...item, ...patch } : item
                          ),
                        }
                      : p
                  ),
                }));
              };
              return (
                <div
                  key={ss.id}
                  className="p-3 rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[12px] font-semibold text-[var(--accent-amber)]">
                      SC {sc?.sceneNumber} · {sc?.slugline}
                    </span>
                    <span className="font-mono-tech text-[11px] text-[var(--text-label)]">
                      {ss.timeOfDay}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
                    <div className="space-y-1">
                      <span className="font-mono-tech text-[10px] text-[var(--text-muted)] block">
                        WEATHER
                      </span>
                      <CustomTextInput
                        ariaLabel={`Sc ${sc?.sceneNumber} Weather`}
                        disabled={!canEdit}
                        value={ss.weather}
                        onChange={(weather) => updateSceneState({ weather })}
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="font-mono-tech text-[10px] text-[var(--text-muted)] block">
                        LIGHTING
                      </span>
                      <CustomTextInput
                        ariaLabel={`Sc ${sc?.sceneNumber} Lighting`}
                        disabled={!canEdit}
                        value={ss.lightingCondition}
                        onChange={(lightingCondition) => updateSceneState({ lightingCondition })}
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="font-mono-tech text-[10px] text-[var(--text-muted)] block">
                        BLOCKING
                      </span>
                      <CustomTextInput
                        ariaLabel={`Sc ${sc?.sceneNumber} Blocking`}
                        disabled={!canEdit}
                        value={ss.blockingNotes}
                        onChange={(blockingNotes) => updateSceneState({ blockingNotes })}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </main>
      )}
    </div>
  );
};
