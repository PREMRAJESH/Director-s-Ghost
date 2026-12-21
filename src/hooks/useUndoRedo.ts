import { useRef, useState, useCallback } from 'react';
import { UndoRedoStack } from '../repositories/studioRepository';

export function useUndoRedo<T>(maxEntries = 40) {
  const stackRef = useRef(new UndoRedoStack<T>(maxEntries));
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });

  const syncCounts = useCallback(() => {
    setCounts({
      undo: stackRef.current.undoCount,
      redo: stackRef.current.redoCount,
    });
  }, []);

  const recordBeforeChange = useCallback(
    (previousState: T) => {
      stackRef.current.pushPrevious(previousState);
      syncCounts();
    },
    [syncCounts]
  );

  const undo = useCallback(
    (currentState: T): T | null => {
      const result = stackRef.current.undo(currentState);
      syncCounts();
      return result;
    },
    [syncCounts]
  );

  const redo = useCallback(
    (currentState: T): T | null => {
      const result = stackRef.current.redo(currentState);
      syncCounts();
      return result;
    },
    [syncCounts]
  );

  const clear = useCallback(() => {
    stackRef.current.clear();
    syncCounts();
  }, [syncCounts]);

  return {
    canUndo: counts.undo > 0,
    canRedo: counts.redo > 0,
    undoCount: counts.undo,
    redoCount: counts.redo,
    recordBeforeChange,
    undo,
    redo,
    clear,
  };
}
