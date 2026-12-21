import type {
  AnimaticCut,
  AnimaticMarker,
  AnimaticTrack,
  Project,
  Shot,
  TimelineClip,
} from '../../types/studio';
import { secondsToTimecode } from '../timecode';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getCutDuration(cut: AnimaticCut | null | undefined): number {
  if (!cut) return 0;
  let maxEnd = 0;
  for (const track of cut.tracks) {
    for (const clip of track.clips) {
      maxEnd = Math.max(maxEnd, clip.startSec + clip.durationSec);
    }
  }
  return Number(maxEnd.toFixed(2));
}

export function buildVideoAndDialogueFromShots(
  shots: Shot[],
  videoTrackId: string,
  dialogueTrackId: string
): { videoClips: TimelineClip[]; dialogueClips: TimelineClip[]; markers: AnimaticMarker[] } {
  const ordered = [...shots].sort((a, b) => a.order - b.order);
  const videoClips: TimelineClip[] = [];
  const dialogueClips: TimelineClip[] = [];
  const markers: AnimaticMarker[] = [];

  let cursor = 0;
  let lastSceneId = '';
  for (const shot of ordered) {
    const dur = Math.max(0.5, Number(shot.duration.toFixed(2)));
    if (shot.sceneId !== lastSceneId) {
      lastSceneId = shot.sceneId;
      markers.push({
        id: uid('mk'),
        timeSec: Number(cursor.toFixed(2)),
        label: `Sc ${shot.shotCode.split('/')[0] ?? '?'}`,
        color: '#E8A33D',
      });
    }

    videoClips.push({
      id: uid('vclip'),
      trackId: videoTrackId,
      shotId: shot.id,
      label: `${shot.shotCode} ${shot.type}`,
      startSec: Number(cursor.toFixed(2)),
      durationSec: dur,
    });

    if (shot.dialogue.trim()) {
      const dlgDur = Math.max(1.0, Math.min(dur, Number((dur * 0.9).toFixed(2))));
      dialogueClips.push({
        id: uid('dclip'),
        trackId: dialogueTrackId,
        shotId: shot.id,
        label: shot.dialogue.slice(0, 42),
        startSec: Number((cursor + 0.15).toFixed(2)),
        durationSec: dlgDur,
      });
    }

    cursor += dur;
  }

  return { videoClips, dialogueClips, markers };
}

export function createCutFromBoard(project: Project, name: string): AnimaticCut {
  const cutId = uid('cut');
  const v1Id = `${cutId}-v1`;
  const a1Id = `${cutId}-a1`;
  const a2Id = `${cutId}-a2`;
  const a3Id = `${cutId}-a3`;
  const a4Id = `${cutId}-a4`;

  const { videoClips, dialogueClips, markers } = buildVideoAndDialogueFromShots(
    project.shots,
    v1Id,
    a1Id
  );

  const totalSec = videoClips.reduce((sum, c) => sum + c.durationSec, 0);

  const tracks: AnimaticTrack[] = [
    {
      id: v1Id,
      cutId,
      kind: 'video',
      label: 'V1 · Board',
      muted: false,
      solo: false,
      volume: 1,
      clips: videoClips,
    },
    {
      id: a1Id,
      cutId,
      kind: 'dialogue',
      label: 'A1 · Dialogue',
      muted: false,
      solo: false,
      volume: 0.92,
      clips: dialogueClips,
    },
    {
      id: a2Id,
      cutId,
      kind: 'sfx',
      label: 'A2 · Foley',
      muted: false,
      solo: false,
      volume: 0.78,
      clips: [],
    },
    {
      id: a3Id,
      cutId,
      kind: 'ambience',
      label: 'A3 · Ambience',
      muted: false,
      solo: false,
      volume: 0.65,
      clips:
        totalSec > 0
          ? [
              {
                id: uid('amb'),
                trackId: a3Id,
                label: 'Room Tone & Exterior Bed',
                startSec: 0,
                durationSec: Number(totalSec.toFixed(2)),
              },
            ]
          : [],
    },
    {
      id: a4Id,
      cutId,
      kind: 'music',
      label: 'A4 · Temp Score',
      muted: false,
      solo: false,
      volume: 0.55,
      clips: [],
    },
  ];

  return {
    id: cutId,
    projectId: project.id,
    name: name.trim() || `Cut ${String(project.animaticCuts.length + 1).padStart(2, '0')}`,
    fps: 24,
    tracks,
    markers,
    updatedAt: new Date().toISOString(),
  };
}

export function duplicateAnimaticCut(cut: AnimaticCut, newName?: string): AnimaticCut {
  const newCutId = uid('cut');
  const tracks: AnimaticTrack[] = cut.tracks.map((tr, tIdx) => {
    const newTrackId = `${newCutId}-t${tIdx + 1}`;
    return {
      ...tr,
      id: newTrackId,
      cutId: newCutId,
      clips: tr.clips.map((c) => ({
        ...c,
        id: uid('clip'),
        trackId: newTrackId,
      })),
    };
  });

  return {
    ...cut,
    id: newCutId,
    name: newName?.trim() || `${cut.name} (Copy)`,
    tracks,
    markers: cut.markers.map((mk) => ({ ...mk, id: uid('mk') })),
    updatedAt: new Date().toISOString(),
  };
}

export function syncCutVideoFromBoard(cut: AnimaticCut, project: Project): AnimaticCut {
  const vTrack = cut.tracks.find((t) => t.kind === 'video');
  const dTrack = cut.tracks.find((t) => t.kind === 'dialogue');
  if (!vTrack) return cut;

  const { videoClips, dialogueClips } = buildVideoAndDialogueFromShots(
    project.shots,
    vTrack.id,
    dTrack?.id ?? `${cut.id}-a1`
  );

  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    tracks: cut.tracks.map((tr) => {
      if (tr.id === vTrack.id) {
        return { ...tr, clips: videoClips };
      }
      if (dTrack && tr.id === dTrack.id) {
        return { ...tr, clips: dialogueClips };
      }
      return tr;
    }),
  };
}

function rippleNormalizeClips(clips: TimelineClip[]): TimelineClip[] {
  let cursor = 0;
  return clips.map((clip) => {
    const dur = Math.max(0.5, Number(clip.durationSec.toFixed(2)));
    const next: TimelineClip = {
      ...clip,
      startSec: Number(cursor.toFixed(2)),
      durationSec: dur,
    };
    cursor += dur;
    return next;
  });
}

export function rippleUpdateVideoClipDuration(
  cut: AnimaticCut,
  clipId: string,
  nextDurationSec: number
): AnimaticCut {
  const clamped = Math.max(0.5, Math.min(30, Number(nextDurationSec.toFixed(2))));
  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    tracks: cut.tracks.map((tr) => {
      if (tr.kind !== 'video') return tr;
      const updated = tr.clips.map((c) =>
        c.id === clipId ? { ...c, durationSec: clamped } : c
      );
      return {
        ...tr,
        clips: rippleNormalizeClips(updated),
      };
    }),
  };
}

export function reorderVideoClip(
  cut: AnimaticCut,
  clipId: string,
  delta: -1 | 1
): AnimaticCut {
  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    tracks: cut.tracks.map((tr) => {
      if (tr.kind !== 'video') return tr;
      const idx = tr.clips.findIndex((c) => c.id === clipId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= tr.clips.length) return tr;
      const copy = [...tr.clips];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item!);
      return {
        ...tr,
        clips: rippleNormalizeClips(copy),
      };
    }),
  };
}

export function insertShotClipIntoCut(
  cut: AnimaticCut,
  shot: Shot,
  afterClipId?: string
): AnimaticCut {
  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    tracks: cut.tracks.map((tr) => {
      if (tr.kind !== 'video') return tr;
      const newClip: TimelineClip = {
        id: uid('vclip'),
        trackId: tr.id,
        shotId: shot.id,
        label: `${shot.shotCode} ${shot.type}`,
        startSec: 0,
        durationSec: Math.max(0.5, Number(shot.duration.toFixed(2))),
      };
      const copy = [...tr.clips];
      const idx = afterClipId ? copy.findIndex((c) => c.id === afterClipId) : -1;
      if (idx >= 0) {
        copy.splice(idx + 1, 0, newClip);
      } else {
        copy.push(newClip);
      }
      return {
        ...tr,
        clips: rippleNormalizeClips(copy),
      };
    }),
  };
}

export function deleteClipFromCut(
  cut: AnimaticCut,
  trackId: string,
  clipId: string
): AnimaticCut {
  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    tracks: cut.tracks.map((tr) => {
      if (tr.id !== trackId) return tr;
      const filtered = tr.clips.filter((c) => c.id !== clipId);
      return {
        ...tr,
        clips: tr.kind === 'video' ? rippleNormalizeClips(filtered) : filtered,
      };
    }),
  };
}

export function addAudioClipToTrack(
  cut: AnimaticCut,
  trackId: string,
  label: string,
  startSec: number,
  durationSec = 3.0
): AnimaticCut {
  const cleanLabel = label.trim() || 'Audio Cue';
  const start = Math.max(0, Number(startSec.toFixed(2)));
  const dur = Math.max(0.5, Math.min(120, Number(durationSec.toFixed(2))));

  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    tracks: cut.tracks.map((tr) => {
      if (tr.id !== trackId || tr.kind === 'video') return tr;
      const nextClip: TimelineClip = {
        id: uid('aclip'),
        trackId: tr.id,
        label: cleanLabel,
        startSec: start,
        durationSec: dur,
      };
      return {
        ...tr,
        clips: [...tr.clips, nextClip].sort((a, b) => a.startSec - b.startSec),
      };
    }),
  };
}

export function updateAudioClipTiming(
  cut: AnimaticCut,
  trackId: string,
  clipId: string,
  startSec: number,
  durationSec: number
): AnimaticCut {
  const start = Math.max(0, Number(startSec.toFixed(2)));
  const dur = Math.max(0.5, Math.min(180, Number(durationSec.toFixed(2))));

  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    tracks: cut.tracks.map((tr) => {
      if (tr.id !== trackId || tr.kind === 'video') return tr;
      return {
        ...tr,
        clips: tr.clips
          .map((c) => (c.id === clipId ? { ...c, startSec: start, durationSec: dur } : c))
          .sort((a, b) => a.startSec - b.startSec),
      };
    }),
  };
}

export function addMarkerToCut(
  cut: AnimaticCut,
  timeSec: number,
  label: string,
  color = '#E8A33D'
): AnimaticCut {
  const next: AnimaticMarker = {
    id: uid('mk'),
    timeSec: Math.max(0, Number(timeSec.toFixed(2))),
    label: label.trim() || `Marker @ ${secondsToTimecode(timeSec, cut.fps)}`,
    color,
  };
  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    markers: [...cut.markers, next].sort((a, b) => a.timeSec - b.timeSec),
  };
}

export function deleteMarkerFromCut(cut: AnimaticCut, markerId: string): AnimaticCut {
  return {
    ...cut,
    updatedAt: new Date().toISOString(),
    markers: cut.markers.filter((m) => m.id !== markerId),
  };
}

export function getVideoCutPoints(cut: AnimaticCut | null | undefined): number[] {
  if (!cut) return [0];
  const vTrack = cut.tracks.find((t) => t.kind === 'video');
  if (!vTrack || vTrack.clips.length === 0) return [0];
  const points = new Set<number>([0]);
  for (const clip of vTrack.clips) {
    points.add(Number(clip.startSec.toFixed(2)));
    points.add(Number((clip.startSec + clip.durationSec).toFixed(2)));
  }
  return Array.from(points).sort((a, b) => a - b);
}

export function generateCmx3600Edl(project: Project, cut: AnimaticCut): string {
  const vTrack = cut.tracks.find((t) => t.kind === 'video');
  const fps = cut.fps || 24;
  const lines: string[] = [
    `TITLE: ${project.title.toUpperCase()} - ${cut.name.toUpperCase()}`,
    `FCM: NON-DROP FRAME`,
    '',
  ];

  const clips = vTrack?.clips ?? [];
  clips.forEach((clip, idx) => {
    const eventNum = String(idx + 1).padStart(3, '0');
    const shot = clip.shotId ? project.shots.find((s) => s.id === clip.shotId) : undefined;
    const reel = (shot ? `SHOT_${shot.shotCode.replace('/', '_')}` : `CLIP_${idx + 1}`)
      .padEnd(8, ' ')
      .slice(0, 8);
    const srcIn = secondsToTimecode(0, fps);
    const srcOut = secondsToTimecode(clip.durationSec, fps);
    const recIn = secondsToTimecode(clip.startSec, fps);
    const recOut = secondsToTimecode(clip.startSec + clip.durationSec, fps);

    lines.push(`${eventNum}  ${reel} V     C        ${srcIn} ${srcOut} ${recIn} ${recOut}`);
    lines.push(
      `* FROM CLIP NAME: ${shot ? `${shot.shotCode} ${shot.type} (${shot.lens})` : clip.label}`
    );
    if (shot?.dialogue) {
      lines.push(`* DIALOGUE: ${shot.dialogue}`);
    }
    lines.push('');
  });

  if (cut.markers.length > 0) {
    lines.push('* SEQUENCE MARKERS');
    for (const mk of cut.markers) {
      lines.push(`* MARKER AT ${secondsToTimecode(mk.timeSec, fps)} : ${mk.label}`);
    }
  }

  return lines.join('\n');
}
