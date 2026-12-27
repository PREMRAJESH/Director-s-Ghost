import type { AnimaticCut, AnimaticTrack, TimelineClip } from '../../types/studio';

function getBrowserAudioContext(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function computeEffectiveTrackLevels(
  tracks: AnimaticTrack[],
  playheadSec: number,
  isPlaying: boolean
): Map<string, { activeGain: number; meterPct: number; activeClip: TimelineClip | null }> {
  const audioTracks = tracks.filter((t) => t.kind !== 'video');
  const anySolo = audioTracks.some((t) => t.solo);
  const result = new Map<
    string,
    { activeGain: number; meterPct: number; activeClip: TimelineClip | null }
  >();

  audioTracks.forEach((tr, idx) => {
    const activeClip =
      tr.clips.find((c) => playheadSec >= c.startSec && playheadSec < c.startSec + c.durationSec) ??
      null;
    const suppressedBySolo = anySolo && !tr.solo;
    const isAudible = !tr.muted && !suppressedBySolo && tr.volume > 0;
    const activeGain = isAudible ? tr.volume : 0;

    let meterPct = 4;
    if (isAudible) {
      if (isPlaying && activeClip) {
        const pulse = Math.sin(playheadSec * (4.2 + idx * 1.1) + idx) * 14;
        meterPct = Math.max(8, Math.min(96, Math.round(tr.volume * (68 + pulse))));
      } else if (activeClip) {
        meterPct = Math.max(8, Math.round(tr.volume * 38));
      } else {
        meterPct = Math.max(6, Math.round(tr.volume * 16));
      }
    }

    result.set(tr.id, { activeGain, meterPct, activeClip });
  });

  return result;
}

/**
 * Deterministic client-side WebAudio synthesizer for Animatic tracks.
 * Produces zero network calls and safely degrades to a no-op in headless/test environments.
 */
export class AnimaticAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private bedNodes: Map<string, { gain: GainNode; stop: () => void }> = new Map();
  private triggeredClipKeys: Set<string> = new Set();
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.65 : 0, this.ctx.currentTime, 0.02);
    }
    if (!enabled) {
      this.silenceAll();
    }
  }

  public ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const Ctor = getBrowserAudioContext();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = this.enabled ? 0.65 : 0;
      master.connect(ctx.destination);

      let streamDest: MediaStreamAudioDestinationNode | null = null;
      if (typeof ctx.createMediaStreamDestination === 'function') {
        streamDest = ctx.createMediaStreamDestination();
        master.connect(streamDest);
      }

      this.ctx = ctx;
      this.masterGain = master;
      this.streamDest = streamDest;
      return ctx;
    } catch {
      return null;
    }
  }

  public getOutputMediaStream(): MediaStream | null {
    this.ensureContext();
    return this.streamDest?.stream ?? null;
  }

  public resetTriggers(): void {
    this.triggeredClipKeys.clear();
  }

  public silenceAll(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const entry of this.bedNodes.values()) {
      try {
        entry.gain.gain.setTargetAtTime(0, now, 0.03);
      } catch {
        // Ignore teardown races
      }
    }
  }

  public updatePlaybackFrame(cut: AnimaticCut, playheadSec: number, isPlaying: boolean): void {
    if (!isPlaying || !this.enabled) {
      this.silenceAll();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const levels = computeEffectiveTrackLevels(cut.tracks, playheadSec, isPlaying);

    for (const track of cut.tracks) {
      if (track.kind === 'video') continue;
      const state = levels.get(track.id);
      if (!state) continue;

      const { activeGain, activeClip } = state;

      // Continuous synth beds for ambience & music
      if (track.kind === 'ambience' || track.kind === 'music') {
        this.ensureBedTrack(track);
        const bed = this.bedNodes.get(track.id);
        if (bed) {
          const target = activeClip && activeGain > 0 ? activeGain * (track.kind === 'ambience' ? 0.14 : 0.16) : 0;
          bed.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        }
      }

      // One-shot transient triggers for dialogue cues and foley/SFX
      if ((track.kind === 'sfx' || track.kind === 'dialogue') && activeClip && activeGain > 0) {
        const offsetInClip = playheadSec - activeClip.startSec;
        const bucket = `${track.id}:${activeClip.id}`;
        if (offsetInClip >= 0 && offsetInClip < 0.16 && !this.triggeredClipKeys.has(bucket)) {
          this.triggeredClipKeys.add(bucket);
          if (track.kind === 'sfx') {
            this.triggerFoleyCue(activeClip.label, activeGain);
          } else {
            this.triggerDialogueTone(activeClip.label, activeGain);
          }
        }
      }
    }
  }

  private ensureBedTrack(track: AnimaticTrack): void {
    if (this.bedNodes.has(track.id) || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.masterGain);

    if (track.kind === 'ambience') {
      // Filtered coastal wind / room tone pink-noise loop
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;

      source.connect(filter);
      filter.connect(gain);
      source.start();

      this.bedNodes.set(track.id, {
        gain,
        stop: () => {
          try {
            source.stop();
            source.disconnect();
            filter.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup
          }
        },
      });
    } else {
      // Low warm cello / drone fifth
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.value = 73.42; // D2
      osc2.frequency.value = 110.0; // A2

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 280;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      osc1.start();
      osc2.start();

      this.bedNodes.set(track.id, {
        gain,
        stop: () => {
          try {
            osc1.stop();
            osc2.stop();
            osc1.disconnect();
            osc2.disconnect();
            filter.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup
          }
        },
      });
    }
  }

  private triggerFoleyCue(label: string, gainLevel: number): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const isMatch = /match|spark|click|switch/i.test(label);

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = isMatch ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isMatch ? 1280 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(isMatch ? 360 : 48, now + 0.14);

    g.gain.setValueAtTime(Math.min(0.28, gainLevel * 0.22), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.onended = () => {
      try {
        osc.disconnect();
        g.disconnect();
      } catch {
        // Ignore teardown races
      }
    };
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private triggerDialogueTone(label: string, gainLevel: number): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const baseFreq = /marcus/i.test(label) ? 148 : 228;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 0.94, now + 0.22);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(Math.min(0.14, gainLevel * 0.11), now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.onended = () => {
      try {
        osc.disconnect();
        g.disconnect();
      } catch {
        // Ignore teardown races
      }
    };
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public dispose(): void {
    this.silenceAll();
    for (const entry of this.bedNodes.values()) {
      entry.stop();
    }
    this.bedNodes.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.streamDest = null;
    }
  }
}
