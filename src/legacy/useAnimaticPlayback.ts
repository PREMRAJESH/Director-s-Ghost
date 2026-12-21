import { useState, useEffect, useRef, useCallback } from 'react';
import type { Shot } from '../data/mockScene';

interface UseAnimaticPlaybackOptions {
  shots: Shot[];
  activeIndex: number;
  onShotChange: (index: number) => void;
}

interface AnimaticState {
  isPlaying: boolean;
  progress: number; // 0–1 within current shot
  globalProgress: number; // 0–1 across entire scene
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seekToShot: (index: number) => void;
  seekToProgress: (globalPct: number) => void;
  totalDuration: number;
  elapsedTime: number;
}

export function useAnimaticPlayback({
  shots,
  activeIndex,
  onShotChange,
}: UseAnimaticPlaybackOptions): AnimaticState {
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const rafRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);
  const isPlayingRef = useRef(false);

  const totalDuration = shots.reduce((acc, s) => acc + s.duration, 0);

  // Map elapsed time → shot index
  const shotIndexAtTime = useCallback((time: number) => {
    let acc = 0;
    for (let i = 0; i < shots.length; i++) {
      acc += shots[i].duration;
      if (time < acc) return i;
    }
    return shots.length - 1;
  }, [shots]);

  // Map shot index → start time
  const shotStartTime = useCallback((index: number) => {
    return shots.slice(0, index).reduce((acc, s) => acc + s.duration, 0);
  }, [shots]);

  const progressWithinShot = useCallback((time: number) => {
    const idx = shotIndexAtTime(time);
    const start = shotStartTime(idx);
    return (time - start) / shots[idx].duration;
  }, [shots, shotIndexAtTime, shotStartTime]);

  // Animation loop
  const tick = useCallback((timestamp: number) => {
    if (!isPlayingRef.current) return;

    if (lastTimestampRef.current === null) {
      lastTimestampRef.current = timestamp;
    }

    const delta = (timestamp - lastTimestampRef.current) / 1000;
    lastTimestampRef.current = timestamp;

    setElapsedTime(prev => {
      const next = prev + delta;
      if (next >= totalDuration) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        return totalDuration;
      }

      const newIdx = shotIndexAtTime(next);
      if (newIdx !== shotIndexAtTime(prev)) {
        onShotChange(newIdx);
      }

      return next;
    });

    if (isPlayingRef.current) {
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [totalDuration, shotIndexAtTime, onShotChange]);

  const play = useCallback(() => {
    if (elapsedTime >= totalDuration) {
      setElapsedTime(0);
      lastTimestampRef.current = null;
    }
    isPlayingRef.current = true;
    setIsPlaying(true);
    lastTimestampRef.current = null;
    rafRef.current = requestAnimationFrame(tick);
  }, [tick, elapsedTime, totalDuration]);

  const pause = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    lastTimestampRef.current = null;
  }, []);

  const toggle = useCallback(() => {
    if (isPlayingRef.current) pause();
    else play();
  }, [play, pause]);

  const seekToShot = useCallback((index: number) => {
    const time = shotStartTime(index);
    setElapsedTime(time);
    lastTimestampRef.current = null;
    onShotChange(index);
  }, [shotStartTime, onShotChange]);

  const seekToProgress = useCallback((pct: number) => {
    const time = pct * totalDuration;
    setElapsedTime(time);
    lastTimestampRef.current = null;
    const idx = shotIndexAtTime(time);
    onShotChange(idx);
  }, [totalDuration, shotIndexAtTime, onShotChange]);

  // Sync elapsed time when activeIndex changes externally
  useEffect(() => {
    if (!isPlayingRef.current) {
      setElapsedTime(shotStartTime(activeIndex));
    }
  }, [activeIndex, shotStartTime]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const progress = progressWithinShot(elapsedTime);
  const globalProgress = totalDuration > 0 ? elapsedTime / totalDuration : 0;

  return {
    isPlaying,
    progress,
    globalProgress,
    play,
    pause,
    toggle,
    seekToShot,
    seekToProgress,
    totalDuration,
    elapsedTime,
  };
}
