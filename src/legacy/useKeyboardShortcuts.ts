import { useEffect, useCallback } from 'react';

interface UseKeyboardShortcutsOptions {
  onPrev: () => void;
  onNext: () => void;
  onPlayPause: () => void;
  canPrev: boolean;
  canNext: boolean;
}

export function useKeyboardShortcuts({
  onPrev,
  onNext,
  onPlayPause,
  canPrev,
  canNext,
}: UseKeyboardShortcutsOptions) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Don't trigger shortcuts when user is typing in an input/textarea
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
      return;
    }

    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        if (canPrev) onPrev();
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (canNext) onNext();
        break;
      case ' ':
        e.preventDefault();
        onPlayPause();
        break;
      default:
        break;
    }
  }, [onPrev, onNext, onPlayPause, canPrev, canNext]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}
