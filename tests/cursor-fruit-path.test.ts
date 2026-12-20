import { describe, expect, it } from 'vitest';

import {
  advance,
  createPlay,
  eatFruit,
  fruitCount,
  MVP_STAGE,
  pickFruit,
  queryFoodResident,
  queryTrees,
  storedQuantity,
  totalQuantity,
} from 'game-core';
import type { GameState, StageDefinition } from '../packages/game-core/src/time/types';
import type { WorldDefinition } from '../packages/game-core/src/world/types';

function ground(blocked: readonly { x: number; y: number }[] = []): WorldDefinition {
  const walls = new Set(blocked.map((cell) => cell.x + ',' + cell.y));
  return {
    width: 10,
    height: 10,
    cellSize: 1,
    terrain: Array.from({ length: 100 }, (_, index) => {
      const x = index % 10;
      const y = Math.floor(index / 10);
      const wall = walls.has(x + ',' + y);
      return { kind: wall ? 'water' : 'ground', buildable: !wall, walkable: !wall };
    }),
    naturalElements: [],
  };
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);
  if (!stepped.ok) throw new Error(stepped.reason);
  return stepped.state;
}

function until(state: GameState, reached: (current: GameState) => boolean, limit = 400): GameState {
  let current = state;
  for (let step = 0; step < limit; step += 1) {
    if (reached(current)) return current;
    current = tick(current, 50);
  }
  throw new Error('Transition not reached at minute ' + current.time.minuteOfDay);
}

function orchardStage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    initialMinuteOfDay: 480,
    stageId: 'cursor-fruit-path',
    world: ground(),
    facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
    initialFacilities: [{ id: 'storage-1', kind: 'storage', anchor: { x: 1, y: 1 }, rotation: 0 }],
    residents: [{ id: 'resident-1', x: 5, y: 5 }],
    resourceCatalog: [
      { id: 'food', unitVolume: 1 },
      { id: 'berry', unitVolume: 1 },
      { id: 'wood', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 4,
        allowedResourceIds: ['food'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 1 },
    ],
    foodCatalog: [
      { resourceId: 'food', satietyGameMinutes: 30 },
      { resourceId: 'berry', satietyGameMinutes: 30 },
    ],
    mealQuantity: 1,
    initialFood: [{ residentId: 'resident-1', hungryAt: 480, lastMealAt: 450 }],
    treeCatalog: [
      {
        speciesId: 'orchard',
        growthGameMinutes: 1,
        woodResourceId: 'wood',
        woodQuantity: 1,
        fruitResourceId: 'berry',
        fruitQuantity: 1,
        fruitRegenGameMinutes: 30,
      },
    ],
    ...overrides,
  };
}

function withTree(state: GameState, x: number, y: number, fruitReadyAt = 480): GameState {
  return {
    ...state,
    forestry: {
      ...state.forestry,
      trees: [
        {
          id: 'apple',
          speciesId: 'orchard',
          x,
          y,
          plantedAt: 0,
          phase: 'mature',
          fruitReadyAt,
        },
      ],
    },
  };
}

describe('fruit meal paths', () => {
  it('walks to the nearer fruit tree instead of farther stored food', () => {
    const started = withTree(createPlay(orchardStage(), { playId: 'near-tree' }), 6, 5);
    const seeking = until(started, (state) => state.food.tasks.length === 1);
    expect(seeking.food.tasks[0]).toMatchObject({ source: 'tree', facilityId: 'apple' });
    const eaten = until(seeking, (state) => (queryFoodResident(state, 'resident-1')?.lastMealAt ?? 0) > 450);
    expect(storedQuantity(eaten, 'food')).toBe(1);
    expect(eaten.food.tasks.every((task) => task.source !== 'storage')).toBe(true);
    expect(storedQuantity(eaten, 'berry')).toBe(0);
    expect(eaten.forestry.carries).toEqual([]);
    expect(pickFruit(eaten, 'apple').ok).toBe(false);
  });

  it('uses stored food when the fruit tree cannot be reached', () => {
    const blocked = orchardStage({
      world: ground([
        { x: 7, y: 5 },
        { x: 8, y: 4 },
        { x: 8, y: 5 },
        { x: 8, y: 6 },
        { x: 9, y: 5 },
      ]),
    });
    const started = withTree(createPlay(blocked, { playId: 'blocked-tree' }), 8, 5);
    const eaten = until(
      started,
      (state) => (queryFoodResident(state, 'resident-1')?.lastMealAt ?? 0) > 450,
    );
    expect(storedQuantity(eaten, 'food')).toBe(0);
    expect(queryTrees(eaten)[0]?.fruitCount).toBeGreaterThan(0);
    expect(eaten.food.tasks.every((task) => task.source !== 'tree')).toBe(true);
  });

  it('releases a fruit walk when the fruit is gone before arrival', () => {
    const started = withTree(createPlay(orchardStage(), { playId: 'gone-fruit' }), 8, 8);
    const seeking = until(started, (state) => state.food.tasks[0]?.source === 'tree');
    const emptied = eatFruit(seeking, 'apple', 'berry', 1, 480);
    if (emptied === null) throw new Error('fruit missing');
    const after = until(
      emptied,
      (state) =>
        (queryFoodResident(state, 'resident-1')?.lastMealAt ?? 0) > 450 ||
        queryFoodResident(state, 'resident-1')?.status === 'no-supply' ||
        storedQuantity(state, 'food') === 0,
    );
    expect(queryTrees(after)[0]?.fruitCount ?? 0).toBe(0);
    expect(storedQuantity(after, 'berry')).toBe(0);
    expect(after.forestry.carries).toEqual([]);
    expect(totalQuantity(after, 'berry')).toBe(0);
  });

  it('does not bank extra fruit past the species maximum', () => {
    const started = withTree(createPlay(orchardStage(), { playId: 'fruit-cap' }), 6, 5, 400);
    const later = tick(
      {
        ...started,
        food: {
          ...started.food,
          residents: started.food.residents.map((resident) => ({ ...resident, hungryAt: 10_000 })),
        },
      },
      5_000,
    );
    expect(queryTrees(later)[0]?.fruitCount).toBe(1);
  });
});
