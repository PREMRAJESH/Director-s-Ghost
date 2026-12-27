import React, { useEffect } from 'react';
import { useStudio } from '../../state/useStudio';
import { useBoardController } from '../../state/useBoardController';
import { TopMenuBar } from './TopMenuBar';
import { BottomPageBar } from './BottomPageBar';
import { StatusBar } from './StatusBar';
import { DemoControlsDrawer } from './DemoControlsDrawer';
import { JobsDrawer } from './JobsDrawer';
import { ToastOverlay } from './ToastOverlay';
import { ProjectManagerDialog } from './ProjectManagerDialog';
import { CommandPalette } from './CommandPalette';
import { ShortcutsModal } from './ShortcutsModal';
import { DemoAuthDialog } from './DemoAuthDialog';
import { WalkthroughOverlay } from './WalkthroughOverlay';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    undo,
    redo,
    updateBoardLayout,
    setProjectManagerOpen,
    setCommandPaletteOpen,
    setShortcutsOpen,
  } = useStudio();

  const {
    togglePlay,
    shuttleReverse,
    shuttlePause,
    shuttleForward,
    markIn,
    markOut,
    stepShot,
    stepScene,
    jumpToEdge,
  } = useBoardController();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setProjectManagerOpen(true);
        return;
      }
      if (mod && e.key.toLowerCase() === 'z') {
        if (!isTypingTarget(e.target)) {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
        }
        return;
      }

      if (e.key === 'F11') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen().catch(() => {});
        } else {
          void document.exitFullscreen().catch(() => {});
        }
        return;
      }

      if (isTypingTarget(e.target)) return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'j':
        case 'J':
          e.preventDefault();
          shuttleReverse();
          break;
        case 'k':
        case 'K':
          e.preventDefault();
          shuttlePause();
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          shuttleForward();
          break;
        case 'i':
        case 'I':
          e.preventDefault();
          markIn();
          break;
        case 'o':
        case 'O':
          e.preventDefault();
          markOut();
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
          e.preventDefault();
          stepShot(-1);
          break;
        case 'ArrowRight':
        case 'ArrowDown':
          e.preventDefault();
          stepShot(1);
          break;
        case '[':
          e.preventDefault();
          stepScene(-1);
          break;
        case ']':
          e.preventDefault();
          stepScene(1);
          break;
        case 'Home':
          e.preventDefault();
          jumpToEdge('start');
          break;
        case 'End':
          e.preventDefault();
          jumpToEdge('end');
          break;
        case 'g':
        case 'G':
          e.preventDefault();
          updateBoardLayout({ centerMode: 'grid' });
          break;
        case 'v':
        case 'V':
          e.preventDefault();
          updateBoardLayout({ centerMode: 'viewer' });
          break;
        case '?':
          e.preventDefault();
          setShortcutsOpen(true);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    updateBoardLayout,
    setProjectManagerOpen,
    setCommandPaletteOpen,
    setShortcutsOpen,
    togglePlay,
    shuttleReverse,
    shuttlePause,
    shuttleForward,
    markIn,
    markOut,
    stepShot,
    stepScene,
    jumpToEdge,
  ]);

  return (
    <div className="w-screen h-screen flex flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      <TopMenuBar />
      <main className="flex-1 min-h-0 overflow-hidden flex flex-col">{children}</main>
      <BottomPageBar />
      <StatusBar />

      <DemoControlsDrawer />
      <JobsDrawer />
      <ToastOverlay />
      <ProjectManagerDialog />
      <CommandPalette />
      <ShortcutsModal />
      <DemoAuthDialog />
      <WalkthroughOverlay />
    </div>
  );
};
