import { describe, expect, it } from 'vitest';

import {
  advance,
  createPlay,
  fellTree,
  MVP_STAGE,
  plantTree,
  storedQuantity,
  totalQuantity,
} from 'game-core';
import type { GameState, StageDefinition } from '../packages/game-core/src/time/types';
import type { WorldDefinition } from '../packages/game-core/src/world/types';

function ground(): WorldDefinition {
  return {
    width: 10,
    height: 10,
    cellSize: 1,
    terrain: Array.from({ length: 100 }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);
  if (!stepped.ok) throw new Error(stepped.reason);
  return stepped.state;
}

describe('fruit remaining on fell', () => {
  it('removes ready fruit with the felled tree and does not turn that fruit into stock', () => {
    const stage: StageDefinition = {
      ...MVP_STAGE,
      workStartMinute: 0,
      workEndMinute: 1_439,
      sleepStartMinute: 0,
      sleepEndMinute: 0,
      stageId: 'cursor-fruit-fell',
      initialMinuteOfDay: 8 * 60,
      world: ground(),
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
      ],
      initialStorage: [],
      residents: [{ id: 'resident-1', x: 2, y: 3 }],
      resourceCatalog: [
        { id: 'food', unitVolume: 1 },
        { id: 'wood', unitVolume: 1 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 8,
          allowedResourceIds: ['food', 'wood'],
        },
      ],
      treeCatalog: [
        {
          speciesId: 'fruit',
          growthGameMinutes: 1,
          woodResourceId: 'wood',
          woodQuantity: 1,
          fruitResourceId: 'food',
          fruitQuantity: 1,
          fruitRegenGameMinutes: 60,
        },
      ],
    };

    const planted = plantTree(createPlay(stage, { playId: 'fruit-fell' }), {
      x: 2,
      y: 2,
      speciesId: 'fruit',
    });
    if (!planted.ok) throw new Error(planted.reason);
    let current = tick(planted.state, 1);
    current = tick(current, 42);
    const tree = current.forestry.trees[0];
    expect(tree?.phase).toBe('mature');
    expect(tree?.fruitReadyAt).not.toBeNull();

    const reserved = fellTree(current, tree?.id ?? '');
    if (!reserved.ok) throw new Error(reserved.reason);
    current = reserved.state;
    for (let step = 0; step < 80 && current.forestry.trees.length > 0; step += 1) {
      current = tick(current, 1000);
    }

    expect(current.forestry.trees).toEqual([]);
    expect(current.forestry.yields.every((item) => item.resourceId !== 'food')).toBe(true);
    expect(current.forestry.carries.every((item) => item.resourceId !== 'food')).toBe(true);
    expect(storedQuantity(current, 'food')).toBe(0);
    expect(totalQuantity(current, 'food')).toBe(0);
    expect(
      current.forestry.yields.some((item) => item.resourceId === 'wood') ||
        current.forestry.carries.some((item) => item.resourceId === 'wood') ||
        storedQuantity(current, 'wood') === 1,
    ).toBe(true);
  });
});
