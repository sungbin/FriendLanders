import {preparedLoad} from '../forestry/prepared-load.fixture';
import { describe, expect, it } from 'vitest';

import { consumeStored } from '../economy/commands';
import { storedQuantity, totalQuantity } from '../economy/query';
import { checkLogisticsInvariants } from './invariants';
import { edibleSupply } from '../food/sources';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import type { TreeInstance } from '../forestry/types';
import { fellTree, plantTree } from '../forestry/commands';
import { queryTrees } from '../forestry/query';

const PINE = {
  speciesId: 'pine',
  growthGameMinutes: 1,
  woodResourceId: 'wood',
  woodQuantity: 1,
  fruitResourceId: null,
  fruitQuantity: 0,
  fruitRegenGameMinutes: 0,
};

const FRUIT = {
  speciesId: 'fruit',
  growthGameMinutes: 1,
  woodResourceId: 'wood',
  woodQuantity: 1,
  fruitResourceId: 'food',
  fruitQuantity: 1,
  fruitRegenGameMinutes: 1_440,
};

function ground(): WorldDefinition {
  return {
    width: 16,
    height: 12,
    cellSize: 1,
    terrain: Array.from({ length: 16 * 12 }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function stage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    // These fixtures stay on duty. The shift itself is covered in labor/schedule.test.ts.
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'logistics-compliance',
    world: ground(),
    facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
    initialFacilities: [{ id: 'storage-1', kind: 'storage', anchor: { x: 11, y: 3 }, rotation: 0 }],
    residents: [
      { id: 'resident-1', x: 2, y: 3 },
      { id: 'hero-1', x: 2, y: 5 },
    ],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 1,
        allowedResourceIds: ['wood', 'food', 'stone'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'stone', quantity: 1 },
    ],
    laborCatalog: [],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    initialFood: [
      { residentId: 'resident-1', hungryAt: 100_000, lastMealAt: 8 * 60 },
      { residentId: 'hero-1', hungryAt: 100_000, lastMealAt: 8 * 60 },
    ],
    initialDay: 1,
    initialMinuteOfDay: 8 * 60,
    cropCatalog: [],
    treeCatalog: [PINE, FRUIT],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'compliance' });
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

function seed(state: GameState, trees: readonly TreeInstance[]): GameState {
  return { ...state, forestry: { ...state.forestry, trees } };
}

const PINE_TREE: TreeInstance = {
  id: 'tree-pine',
  x: 4,
  y: 2,
  speciesId: 'pine',
  plantedAt: 0,
  phase: 'mature',
  fruitReadyAt: null,
};

const FRUIT_TREE: TreeInstance = {
  id: 'tree-fruit',
  x: 4,
  y: 4,
  speciesId: 'fruit',
  plantedAt: 0,
  phase: 'mature',
  fruitReadyAt: 0,
};

const FRUIT_TREE_B: TreeInstance = {
  id: 'tree-fruit-b',
  x: 6,
  y: 4,
  speciesId: 'fruit',
  plantedAt: 0,
  phase: 'mature',
  fruitReadyAt: 0,
};

function untilWaits(state: GameState, count: number): GameState {
  let current = state;

  for (let step = 0; step < 16 && current.economy.inboundWaits.length < count; step += 1) {
    current = tick(current, 20_000);
  }

  return current;
}

describe('logistics architecture compliance', () => {
  it('LIVE-LOG-001 lets planting finish while fell and pick wait without a worker', () => {
    const started = seed(play(), [PINE_TREE, FRUIT_TREE]);
    const ordered = accepted(
      plantTree(accepted(preparedLoad(accepted(fellTree(started, PINE_TREE.id)), FRUIT_TREE.id)), {
        x: 4,
        y: 8,
        speciesId: 'pine',
      }),
    );
    let current = ordered;
    const samples: { tasks: string[]; cells: string[] }[] = [];

    for (
      let step = 0;
      step < 1600 && !queryTrees(current).some((tree) => tree.x === 4 && tree.y === 8);
      step += 1
    ) {
      current = tick(current, 100);
      samples.push({
        tasks: current.forestry.tasks.map((task) => `${task.purpose}:${task.residentId ?? 'none'}`),
        cells: current.residents.map(
          (resident) => `${resident.id}@${resident.cell.x},${resident.cell.y}`,
        ),
      });
    }

    const planted = queryTrees(current).find((tree) => tree.x === 4 && tree.y === 8);
    const waiting = current.forestry.tasks.filter((task) => task.purpose !== 'plant');

    expect(planted?.speciesId).toBe('pine');
    expect(current.forestry.tasks.some((task) => task.purpose === 'plant')).toBe(false);
    expect(waiting.map((task) => task.purpose).sort()).toEqual(['fell', 'pick']);
    expect(waiting.every((task) => task.residentId === null)).toBe(true);
    expect(current.forestry.carries).toEqual([]);
    expect(current.economy.inboundReservations).toEqual([]);
    expect(current.economy.inboundWaits.map((wait) => wait.resourceId).sort()).toEqual([
      'food',
      'wood',
    ]);
    expect(samples.some((sample) => sample.tasks.some((task) => task.startsWith('plant:')))).toBe(
      true,
    );
    expect(
      samples.some((sample) =>
        sample.cells.some((cell) => cell !== 'resident-1@2,3' && cell !== 'hero-1@2,5'),
      ),
    ).toBe(true);

    const settled = tick(tick(current, 5_000), 5_000);
    expect(settled.forestry.tasks.every((task) => task.residentId === null)).toBe(true);
    expect(settled.economy.inboundWaits.map((wait) => wait.waitingSequence)).toEqual(
      current.economy.inboundWaits.map((wait) => wait.waitingSequence),
    );
    const resumedIds = settled.economy.inboundWaits.map((wait) => wait.haulTaskId);
    const opened = accepted(
      consumeStored(settled, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'stone',
        quantity: 1,
      }),
    );
    const granted = tick(opened, 1);
    expect(resumedIds).toContain(granted.economy.inboundReservations[0]?.haulTaskId);
  });

  it('LIVE-LOG-002 reevaluates the earliest compatible wait after a real withdrawal', () => {
    const definition = stage({
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 1 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['wood', 'food'],
        },
      ],
    });
    let current = seed(play(definition), [PINE_TREE, FRUIT_TREE]);
    current = accepted(preparedLoad(current, FRUIT_TREE.id));
    current = untilWaits(current, 1);
    const foodWait = current.economy.inboundWaits.find((wait) => wait.resourceId === 'food');
    current = accepted(fellTree(current, PINE_TREE.id));
    current = untilWaits(current, 2);
    const before = {
      food: storedQuantity(current, 'food'),
      total: totalQuantity(current, 'food'),
      cells: current.residents.map((resident) => `${resident.cell.x},${resident.cell.y}`),
    };
    expect(foodWait).toBeDefined();
    expect(current.economy.inboundReservations).toEqual([]);
    expect(current.forestry.carries).toEqual([]);

    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );

    const trace: { reservation: string | null; carry: number; stored: number; moving: boolean }[] =
      [];

    for (let step = 0; step < 2400 && storedQuantity(current, 'food') === 0; step += 1) {
      current = tick(current, 100);
      trace.push({
        reservation: current.economy.inboundReservations[0]?.haulTaskId ?? null,
        carry: current.forestry.carries.reduce((sum, carry) => sum + carry.quantity, 0),
        stored: storedQuantity(current, 'food'),
        moving: current.residents.some(
          (resident) => resident.status !== 'idle' || resident.path.length > 0,
        ),
      });
    }

    expect(trace.some((sample) => sample.reservation === foodWait?.haulTaskId)).toBe(true);
    expect(trace.some((sample) => sample.carry > 0)).toBe(true);
    expect(trace.some((sample) => sample.moving)).toBe(true);
    expect(storedQuantity(current, 'food')).toBe(1);
    expect(totalQuantity(current, 'food')).toBe(before.total + 1);
    expect(current.economy.inboundReservations).toEqual([]);
    expect(current.forestry.carries).toEqual([]);
    expect(
      current.economy.inboundWaits.some((wait) => wait.haulTaskId === foodWait?.haulTaskId),
    ).toBe(false);
    expect(
      current.residents.map((resident) => `${resident.cell.x},${resident.cell.y}`),
    ).not.toEqual(before.cells);
    expect(before.food).toBe(0);
  });

  it('LIVE-LOG-004 lets a later wood wait pass an incompatible food wait', () => {
    const definition = stage({
      residents: [{ id: 'resident-1', x: 2, y: 3 }],
      initialFood: [{ residentId: 'resident-1', hungryAt: 100_000, lastMealAt: 8 * 60 }],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 2,
          allowedResourceIds: ['wood', 'food'],
        },
      ],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 2 },
      ],
    });
    let current = seed(play(definition), [PINE_TREE, FRUIT_TREE, FRUIT_TREE_B]);
    current = accepted(preparedLoad(current, FRUIT_TREE.id));
    current = untilWaits(current, 1);
    current = accepted(fellTree(current, PINE_TREE.id));
    current = untilWaits(current, 2);
    current = accepted(preparedLoad(current, FRUIT_TREE_B.id));
    current = untilWaits(current, 3);
    const ordered = [...current.economy.inboundWaits].sort(
      (left, right) => left.waitingSequence - right.waitingSequence,
    );

    expect(ordered.map((wait) => wait.resourceId)).toEqual(['food', 'wood', 'food']);
    const foodHead = ordered[0]?.haulTaskId ?? '';
    const woodWait = ordered[1]?.haulTaskId ?? '';

    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );

    let reservedWood = false;

    for (let step = 0; step < 1600 && !reservedWood; step += 1) {
      current = tick(current, 100);
      reservedWood = current.economy.inboundReservations.some(
        (reservation) => reservation.haulTaskId === woodWait,
      );
    }

    expect(
      current.economy.inboundReservations.map((reservation) => reservation.haulTaskId),
    ).toEqual([woodWait]);
    expect(current.economy.inboundWaits.some((wait) => wait.haulTaskId === foodHead)).toBe(true);
    expect(
      current.forestry.tasks.find((task) => task.id === foodHead)?.residentId ?? null,
    ).toBeNull();
    expect(current.forestry.tasks.find((task) => task.id === woodWait)?.residentId).toBe(
      'resident-1',
    );
  });

  it('gives a newly opened general slot to the earlier food wait', () => {
    const definition = stage({
      residents: [{ id: 'resident-1', x: 2, y: 3 }],
      initialFood: [{ residentId: 'resident-1', hungryAt: 100_000, lastMealAt: 8 * 60 }],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 1 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['wood', 'food'],
        },
      ],
    });
    let current = seed(play(definition), [PINE_TREE, FRUIT_TREE]);
    current = accepted(preparedLoad(current, FRUIT_TREE.id));
    current = untilWaits(current, 1);
    current = accepted(fellTree(current, PINE_TREE.id));
    current = untilWaits(current, 2);
    const ordered = [...current.economy.inboundWaits].sort(
      (left, right) => left.waitingSequence - right.waitingSequence,
    );
    const foodHead = ordered[0]?.haulTaskId ?? '';
    const woodWait = ordered[1]?.haulTaskId ?? '';

    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    current = untilReserved(current);

    expect(
      current.economy.inboundReservations.map((reservation) => reservation.haulTaskId),
    ).toEqual([foodHead]);
    expect(current.economy.inboundWaits.some((wait) => wait.haulTaskId === woodWait)).toBe(true);
    expect(current.forestry.tasks.find((task) => task.id === foodHead)?.residentId).toBe(
      'resident-1',
    );
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });

  it('lets a later wood wait reserve a second empty slot', () => {
    const definition = stage({
      residents: [
        { id: 'resident-1', x: 2, y: 3 },
        { id: 'resident-2', x: 2, y: 5 },
      ],
      initialLaborEligibility: [
        { residentId: 'resident-1', eligible: true },
        { residentId: 'resident-2', eligible: true },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 2,
          slotCapacityVolume: 1,
          allowedResourceIds: ['wood', 'food'],
        },
      ],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 1 },
        { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'wood', quantity: 1 },
      ],
      initialFood: [
        { residentId: 'resident-1', hungryAt: 100_000, lastMealAt: 8 * 60 },
        { residentId: 'resident-2', hungryAt: 100_000, lastMealAt: 8 * 60 },
      ],
    });
    let current = seed(play(definition), [PINE_TREE, FRUIT_TREE]);
    current = accepted(preparedLoad(current, FRUIT_TREE.id));
    current = untilWaits(current, 1);
    current = accepted(fellTree(current, PINE_TREE.id));
    current = untilWaits(current, 2);
    const ordered = [...current.economy.inboundWaits].sort(
      (left, right) => left.waitingSequence - right.waitingSequence,
    );
    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-2',
        resourceId: 'wood',
        quantity: 1,
      }),
    );

    for (let step = 0; step < 1600 && current.economy.inboundReservations.length < 2; step += 1) {
      current = tick(current, 100);
    }

    expect(current.economy.inboundReservations.map((item) => item.haulTaskId).sort()).toEqual(
      [ordered[0]?.haulTaskId, ordered[1]?.haulTaskId].sort(),
    );
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });

  it('LIVE-LOG-003 hauls recovery goods into storage', () => {
    const started = play(
      stage({
        initialStorage: [],
        residents: [
          { id: 'resident-1', x: 3, y: 3 },
          { id: 'resident-2', x: 3, y: 5 },
        ],
        initialDay: 4,
        initialMinuteOfDay: 7 * 60,
        initialFood: [
          { residentId: 'resident-1', hungryAt: 0, lastMealAt: 0 },
          { residentId: 'resident-2', hungryAt: 100_000, lastMealAt: 4_500 },
        ],
      }),
    );
    const carrying: GameState = {
      ...started,
      forestry: {
        ...started.forestry,
        carries: [
          { residentId: 'resident-1', resourceId: 'food', quantity: 1, yieldId: 'yield-1' },
        ],
      },
    };
    const dead = tick(carrying, 2_500);
    let current = dead;

    for (let step = 0; step < 16 && storedQuantity(current, 'food') === 0; step += 1) {
      current = tick(current, 20_000);
    }

    expect(dead.economy.recoveries).toHaveLength(1);
    expect(dead.residents.some((resident) => resident.id === 'resident-2')).toBe(true);
    expect(storedQuantity(current, 'food')).toBe(1);
    expect(current.economy.recoveries).toEqual([]);
    expect(current.logistics.carries).toEqual([]);
    expect(current.economy.inboundReservations).toEqual([]);
    expect(current.economy.inboundWaits).toEqual([]);
    expect(edibleSupply(current)).toBe(1);
    expect(totalQuantity(current, 'food')).toBe(1);
    expect(current.residents.find((resident) => resident.id === 'resident-2')?.cell).not.toEqual({
      x: 3,
      y: 5,
    });
  });
});

function untilReserved(state: GameState): GameState {
  let current = state;

  for (let step = 0; step < 1600 && current.economy.inboundReservations.length === 0; step += 1) {
    current = tick(current, 100);
  }

  return current;
}
