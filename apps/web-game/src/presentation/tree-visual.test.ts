import { describe, expect, it } from 'vitest';

import { treeParts, trunkHeight } from './tree-visual';

describe('tree visual parts', () => {
  it('draws a short sapling at progress 0 and a full trunk when mature', () => {
    expect(trunkHeight(0, false)).toBeLessThan(trunkHeight(0.5, false));
    expect(trunkHeight(1, false)).toBeLessThan(trunkHeight(0, true));

    const sapling = treeParts({
      phase: 'growing',
      progress: 0,
      fruitReady: false,
      fruitResourceId: null,
    });
    expect(
      sapling.some((part) => part.kind === 'trunk' && part.height === trunkHeight(0, false)),
    ).toBe(true);
    expect(sapling.some((part) => part.kind === 'fruit')).toBe(false);
    expect(sapling).toContainEqual({ kind: 'canopy', mature: false, fruitSpecies: false });
  });

  it('draws fruit only while the query says it can be picked', () => {
    const growing = treeParts({
      phase: 'growing',
      progress: 0.2,
      fruitReady: false,
      fruitResourceId: 'food',
    });
    expect(growing).toContainEqual({ kind: 'canopy', mature: false, fruitSpecies: true });
    expect(growing.some((part) => part.kind === 'fruit')).toBe(false);

    const ready = treeParts({
      phase: 'mature',
      progress: 1,
      fruitReady: true,
      fruitResourceId: 'food',
    });
    expect(ready.filter((part) => part.kind === 'fruit')).toEqual([
      { kind: 'fruit', resourceId: 'food', index: 0 },
      { kind: 'fruit', resourceId: 'food', index: 1 },
      { kind: 'fruit', resourceId: 'food', index: 2 },
    ]);

    const waiting = treeParts({
      phase: 'mature',
      progress: 1,
      fruitReady: false,
      fruitResourceId: 'food',
    });
    expect(waiting.some((part) => part.kind === 'fruit')).toBe(false);
  });
});
