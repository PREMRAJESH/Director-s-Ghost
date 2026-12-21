import type {
  Appearance,
  Character,
  Location,
  Project,
  Prop,
  Scene,
  SceneState,
  Shot,
} from '../../types/studio';

function toTitleCase(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function slugifyId(prefix: string, name: string): string {
  const clean = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${prefix}-${clean || 'entity'}`;
}

function findSceneCharacterNames(project: Project, scene: Scene): string[] {
  const names = new Set<string>();
  for (const el of project.script.elements) {
    if (
      el.type === 'character' &&
      (el.sceneId === scene.id ||
        (el.lineNumber >= scene.scriptStartLine && el.lineNumber <= scene.scriptEndLine))
    ) {
      const cleaned = el.text.replace(/\([^)]*\)/g, '').trim();
      if (cleaned) names.add(cleaned.toUpperCase());
    }
  }
  return Array.from(names);
}

/**
 * Synchronizes Develop Bible entities (Characters, Locations, Props, SceneStates)
 * from the project's parsed script elements without overwriting existing approved/locked entities.
 */
export function syncDevelopEntitiesFromScript(project: Project, nowIso: string): Project {
  const nextCharacters: Character[] = [...project.characters];
  const nextLocations: Location[] = [...project.locations];
  const nextProps: Prop[] = [...project.props];
  const nextSceneStates: SceneState[] = [...project.sceneStates];

  // 1. Collect all cast names from detectedCast + scene character elements
  const castNames = new Set<string>();
  for (const name of project.script.detectedCast) {
    const clean = name.trim();
    if (clean) castNames.add(clean.toUpperCase());
  }
  for (const sc of project.scenes) {
    for (const name of findSceneCharacterNames(project, sc)) {
      castNames.add(name);
    }
  }

  for (const upperName of castNames) {
    const existing = nextCharacters.find(
      (c) => c.name.trim().toUpperCase() === upperName
    );
    const displayName = toTitleCase(upperName);
    const appearancesForCast = (charId: string): Appearance[] =>
      project.scenes
        .filter((sc) => {
          const names = findSceneCharacterNames(project, sc);
          return names.includes(upperName) || sc.confirmedCastIds.includes(charId);
        })
        .map((sc) => ({
          id: `app-${charId}-${sc.id}`,
          characterId: charId,
          sceneId: sc.id,
          wardrobe: `${displayName} — Scene ${sc.sceneNumber} primary wardrobe`,
          condition: sc.timeOfDay.toUpperCase().includes('NIGHT')
            ? 'Low-key night lighting continuity'
            : 'Standard scene continuity',
          propsCarried: [],
          continuityNotes: `Appears in ${sc.slugline}`,
        }));

    if (!existing) {
      const charId = slugifyId(`char-${project.id}`, upperName);
      const uniqueId = nextCharacters.some((c) => c.id === charId)
        ? `${charId}-${nextCharacters.length + 1}`
        : charId;
      nextCharacters.push({
        id: uniqueId,
        projectId: project.id,
        name: displayName,
        roleInStory: 'Script Cast Member',
        identitySummary: `Synced from ${project.title} script (${project.script.format.toUpperCase()}).`,
        heightScale: '5\'8"',
        physicalTraits: ['Synced from script'],
        pinnedContinuityNotes: [],
        wardrobeBreakdown: [],
        textureNotes: [],
        references: [],
        appearances: appearancesForCast(uniqueId),
        approvalStatus: 'draft',
        updatedAt: nowIso,
      });
    } else if (existing.approvalStatus !== 'locked' && existing.appearances.length === 0) {
      const idx = nextCharacters.findIndex((c) => c.id === existing.id);
      if (idx >= 0) {
        nextCharacters[idx] = {
          ...existing,
          appearances: appearancesForCast(existing.id),
          updatedAt: nowIso,
        };
      }
    }
  }

  // 2. Sync Locations from detectedLocations + scene locationNames
  const locNames = new Set<string>();
  for (const loc of project.script.detectedLocations) {
    if (loc.trim()) locNames.add(loc.trim().toUpperCase());
  }
  for (const sc of project.scenes) {
    if (sc.locationName.trim()) locNames.add(sc.locationName.trim().toUpperCase());
  }

  for (const upperLoc of locNames) {
    const exists = nextLocations.some((l) => l.name.trim().toUpperCase() === upperLoc);
    if (!exists) {
      const locId = slugifyId(`loc-${project.id}`, upperLoc);
      const uniqueId = nextLocations.some((l) => l.id === locId)
        ? `${locId}-${nextLocations.length + 1}`
        : locId;
      const matchingScene = project.scenes.find(
        (s) => s.locationName.trim().toUpperCase() === upperLoc
      );
      nextLocations.push({
        id: uniqueId,
        projectId: project.id,
        name: toTitleCase(upperLoc),
        description: matchingScene
          ? `${matchingScene.interiorExterior}. ${toTitleCase(upperLoc)} (${matchingScene.timeOfDay}).`
          : `Location synced from ${project.title} script.`,
        architectureNotes: 'Awaiting architectural reference pass.',
        lightingMotifs: matchingScene?.mood ?? 'Naturalistic scene lighting.',
        assetIds: [],
        continuityNotes: [],
        approvalStatus: 'draft',
      });
    }
  }

  // 3. Sync Props from detectedProps
  for (const rawProp of project.script.detectedProps) {
    const upperProp = rawProp.trim().toUpperCase();
    if (!upperProp) continue;
    const exists = nextProps.some(
      (p) =>
        p.name.trim().toUpperCase() === upperProp ||
        p.name.trim().toUpperCase().includes(upperProp) ||
        upperProp.includes(p.name.trim().toUpperCase())
    );
    if (!exists) {
      const propId = slugifyId(`prop-${project.id}`, upperProp);
      const uniqueId = nextProps.some((p) => p.id === propId)
        ? `${propId}-${nextProps.length + 1}`
        : propId;
      nextProps.push({
        id: uniqueId,
        projectId: project.id,
        name: toTitleCase(upperProp),
        description: `Hero prop extracted from ${project.title} script.`,
        materialNotes: 'Pending material & finish notes.',
        continuityNotes: [],
        approvalStatus: 'draft',
      });
    }
  }

  // 4. Link scenes' confirmedCastIds, locationId, propIds and ensure SceneState exists per scene
  const nextScenes: Scene[] = project.scenes.map((sc) => {
    const sceneCharNames = findSceneCharacterNames(project, sc);
    const resolvedCastIds = Array.from(
      new Set([
        ...sc.confirmedCastIds,
        ...sceneCharNames
          .map(
            (cname) =>
              nextCharacters.find((c) => c.name.trim().toUpperCase() === cname)?.id
          )
          .filter((id): id is string => Boolean(id)),
      ])
    );

    const matchedLoc = nextLocations.find(
      (l) => l.name.trim().toUpperCase() === sc.locationName.trim().toUpperCase()
    );

    const sceneTextUpper = project.script.elements
      .filter(
        (el) =>
          el.sceneId === sc.id ||
          (el.lineNumber >= sc.scriptStartLine && el.lineNumber <= sc.scriptEndLine)
      )
      .map((el) => el.text.toUpperCase())
      .join(' ');

    const matchedPropIds = Array.from(
      new Set([
        ...sc.propIds,
        ...nextProps
          .filter((pr) => sceneTextUpper.includes(pr.name.trim().toUpperCase()))
          .map((pr) => pr.id),
      ])
    );

    return {
      ...sc,
      confirmedCastIds: resolvedCastIds,
      locationId: sc.locationId ?? matchedLoc?.id,
      propIds: matchedPropIds,
    };
  });

  for (const sc of nextScenes) {
    if (!nextSceneStates.some((ss) => ss.sceneId === sc.id)) {
      nextSceneStates.push({
        id: `ss-${sc.id}`,
        sceneId: sc.id,
        timeOfDay: sc.timeOfDay,
        weather: sc.interiorExterior === 'INT' ? 'Interior controlled' : 'Overcast night mist',
        lightingCondition: sc.mood || `${sc.timeOfDay} motivated key`,
        blockingNotes: `Blocking derived from ${sc.slugline}.`,
        characterPositions: sc.confirmedCastIds.map((cid) => ({
          characterId: cid,
          position: 'Primary blocking mark',
        })),
      });
    }
  }

  // 5. Link unlocked shots whose locationId is missing
  const nextShots: Shot[] = project.shots.map((sh) => {
    if (sh.status === 'locked') return sh;
    const sc = nextScenes.find((s) => s.id === sh.sceneId);
    return {
      ...sh,
      locationId: sh.locationId ?? sc?.locationId,
    };
  });

  return {
    ...project,
    lifecycleState:
      project.lifecycleState === 'script_imported'
        ? 'in_development'
        : project.lifecycleState,
    updatedAt: nowIso,
    characters: nextCharacters,
    locations: nextLocations,
    props: nextProps,
    scenes: nextScenes,
    sceneStates: nextSceneStates,
    shots: nextShots,
  };
}

/**
 * Flags unlocked shots that reference a modified Character, Location, or Prop
 * so Directors & Cinematographers know which storyboard frames need a visual pass.
 */
export function markShotsAffectedByEntity(
  shots: Shot[],
  entityType: 'character' | 'location' | 'prop' | 'style_guide',
  entityId: string
): Shot[] {
  return shots.map((sh) => {
    if (sh.status === 'locked') return sh;
    const matches =
      entityType === 'style_guide' ||
      (entityType === 'character' && sh.characterIds.includes(entityId)) ||
      (entityType === 'location' && sh.locationId === entityId) ||
      (entityType === 'prop' && sh.propIds.includes(entityId));
    if (!matches || sh.affectedByReferenceChange) return sh;
    return {
      ...sh,
      affectedByReferenceChange: true,
    };
  });
}
