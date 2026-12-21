import { describe, it, expect } from 'vitest';
import { IndexedDBRepository, UndoRedoStack } from '../repositories/studioRepository';
import { createA1BootstrapDatabase } from '../data/a1BootstrapSeed';

describe('IndexedDBRepository (memory fallback in Node)', () => {
  it('seeds on initial load and persists saves across loads', async () => {
    const repo = new IndexedDBRepository('test-db');
    const initial = await repo.load(createA1BootstrapDatabase);
    expect(initial.workspace.name).toBe('Demo Studio');
    expect(repo.getStorageBackend()).toBe('memory');

    const updated = {
      ...initial,
      projects: initial.projects.map((p) => ({ ...p, title: 'Renamed Lighthouse' })),
    };
    await repo.save(updated);

    const reloaded = await repo.load(createA1BootstrapDatabase);
    expect(reloaded.projects[0]?.title).toBe('Renamed Lighthouse');
  });

  it('resets back to seed factory cleanly', async () => {
    const repo = new IndexedDBRepository('test-db-reset');
    const initial = await repo.load(createA1BootstrapDatabase);
    await repo.save({
      ...initial,
      projects: initial.projects.map((p) => ({ ...p, title: 'Mutated' })),
    });

    const reset = await repo.reset(createA1BootstrapDatabase);
    expect(reset.projects[0]?.title).toBe('The Lighthouse');
  });
});

describe('UndoRedoStack', () => {
  it('supports push, undo, redo, and clears redo branch on new edit', () => {
    const stack = new UndoRedoStack<number>(10);
    let current = 1;

    stack.pushPrevious(current);
    current = 2;
    stack.pushPrevious(current);
    current = 3;

    expect(stack.canUndo).toBe(true);
    expect(stack.canRedo).toBe(false);

    const u1 = stack.undo(current);
    expect(u1).toBe(2);
    current = u1!;
    expect(stack.canRedo).toBe(true);

    const r1 = stack.redo(current);
    expect(r1).toBe(3);
    current = r1!;

    const u2 = stack.undo(current);
    current = u2!;
    stack.pushPrevious(current);
    current = 99;
    expect(stack.canRedo).toBe(false);
  });
});
