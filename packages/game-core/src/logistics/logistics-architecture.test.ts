import {preparedLoad} from '../forestry/prepared-load.fixture';
import { describe, expect, it } from 'vitest';

import { consumeStored } from '../economy/commands';
import { storedQuantity } from '../economy/query';
import { fellTree } from '../forestry/commands';
import type { TreeInstance } from '../forestry/types';
import { setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { checkLogisticsInvariants } from './invariants';
import { ensureInboundWait } from './inbound-queue';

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

function world(blocked: readonly { x: number; y: number }[] = []): WorldDefinition {
  const width = 12;
  const height = 12;
  const terrain = Array.from({ length: width * height }, () => ({
    kind: 'ground',
    buildable: true,
    walkable: true,
  }));

  for (const cell of blocked) {
    terrain[cell.y * width + cell.x] = { kind: 'water', buildable: false, walkable: false };
  }

  return { width, height, cellSize: 1, terrain, naturalElements: [] };
}

function stage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    // These fixtures stay on duty. The shift itself is covered in labor/schedule.test.ts.
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'logistics-architecture',
    world: world(),
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 10, y: 3 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-1', x: 2, y: 3 },
      { id: 'resident-2', x: 2, y: 5 },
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
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-2', eligible: true },
    ],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [
      { id: 'timber-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 4 },
    ],
    constructionCatalog: [],
    productionCatalog: [],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    initialFood: [
      { residentId: 'resident-1', hungryAt: 100_000, lastMealAt: 8 * 60 },
      { residentId: 'resident-2', hungryAt: 100_000, lastMealAt: 8 * 60 },
    ],
    initialDay: 1,
    initialMinuteOfDay: 8 * 60,
    cropCatalog: [],
    treeCatalog: [PINE, FRUIT],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'architecture' });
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

function withTrees(state: GameState, trees: readonly TreeInstance[]): GameState {
  return { ...state, forestry: { ...state.forestry, trees } };
}

const FRUIT_TREE: TreeInstance = {
  id: 'tree-fruit',
  x: 4,
  y: 2,
  speciesId: 'fruit',
  plantedAt: 0,
  phase: 'mature',
  fruitReadyAt: 0,
};

const PINE_TREE: TreeInstance = {
  id: 'tree-pine',
  x: 6,
  y: 2,
  speciesId: 'pine',
  plantedAt: 0,
  phase: 'mature',
  fruitReadyAt: null,
};

function untilWait(state: GameState, count: number): GameState {
  let current = state;

  for (let step = 0; step < 12 && current.economy.inboundWaits.length < count; step += 1) {
    current = tick(current, 20_000);
  }

  return current;
}

function openSlot(state: GameState): GameState {
  return accepted(
    consumeStored(state, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'stone',
      quantity: 1,
    }),
  );
}

function waitFor(state: GameState, resourceId: string) {
  return state.economy.inboundWaits.find((wait) => wait.resourceId === resourceId);
}

describe('executable FIFO', () => {
  it('A gives the only slot to the earlier eligible food haul', () => {
    let current = withTrees(play(), [FRUIT_TREE, PINE_TREE]);
    current = accepted(preparedLoad(current, 'tree-fruit'));
    current = untilWait(current, 1);
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 2);
    const food = waitFor(current, 'food');
    const wood = waitFor(current, 'wood');
    expect(food?.waitingSequence).toBeLessThan(wood?.waitingSequence ?? 0);
    current = openSlot(current);
    current = tick(current, 1);
    expect(current.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([
      food?.haulTaskId,
    ]);
    expect(waitFor(current, 'wood')?.waitingSequence).toBe(wood?.waitingSequence);
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });

  it('B lets a later wood haul use a slot the earlier food haul cannot', () => {
    let current = withTrees(
      play(
        stage({
          storageCatalog: [
            {
              facilityKind: 'storage',
              slotCount: 1,
              slotCapacityVolume: 1,
              allowedResourceIds: ['wood'],
            },
          ],
          initialStorage: [],
        }),
      ),
      [FRUIT_TREE, PINE_TREE],
    );
    current = accepted(preparedLoad(current, 'tree-fruit'));
    current = untilWait(current, 1);
    current = accepted(fellTree(current, 'tree-pine'));

    for (let step = 0; step < 8 && storedQuantity(current, 'wood') === 0; step += 1) {
      current = tick(current, 20_000);
    }

    expect(storedQuantity(current, 'wood')).toBe(1);
    expect(waitFor(current, 'food')).toBeDefined();
    expect(current.economy.inboundReservations.some((item) => item.resourceId === 'food')).toBe(
      false,
    );
  });

  it('C lets a staffed later gather pass an earlier forestry wait with no worker', () => {
    let current = withTrees(play(), [FRUIT_TREE]);
    current = accepted(preparedLoad(current, 'tree-fruit'));
    current = untilWait(current, 1);
    const foodSequence = waitFor(current, 'food')?.waitingSequence;
    current = accepted(setWorkerTarget(current, 'gather-1', 2));
    current = untilWait(current, 2);
    const wood = waitFor(current, 'wood');
    expect(wood?.waitingSequence).toBeGreaterThan(foodSequence ?? 0);
    current = openSlot(current);
    current = tick(current, 1);
    expect(current.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([
      wood?.haulTaskId,
    ]);
    expect(waitFor(current, 'food')?.waitingSequence).toBe(foodSequence);
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });

  it('D does not let an unreachable earlier source block a reachable haul', () => {
    const island = [
      { x: 8, y: 7 },
      { x: 8, y: 8 },
      { x: 8, y: 9 },
      { x: 9, y: 7 },
      { x: 9, y: 9 },
      { x: 10, y: 7 },
      { x: 10, y: 8 },
      { x: 10, y: 9 },
    ];
    let current = withTrees(play(stage({ world: world(island) })), [
      { ...FRUIT_TREE, x: 9, y: 8 },
      PINE_TREE,
    ]);
    current = accepted(preparedLoad(current, 'tree-fruit'));
    const foodTask = current.forestry.tasks[0];
    expect(foodTask).toBeDefined();
    const witness = current.residents[0];

    if (foodTask === undefined || witness === undefined) {
      throw new Error('missing food task');
    }

    current = ensureInboundWait(current, {
      haulTaskId: foodTask.id,
      resourceId: 'food',
      quantity: 1,
      resident: witness,
    });
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 2);
    current = openSlot(current);

    for (
      let step = 0;
      step < 1600 &&
      !current.economy.inboundReservations.some((item) => item.resourceId === 'wood') &&
      storedQuantity(current, 'wood') === 0;
      step += 1
    ) {
      current = tick(current, 100);
    }

    expect(current.economy.inboundReservations.map((item) => item.resourceId)).toEqual(['wood']);
    expect(current.economy.inboundWaits.some((wait) => wait.haulTaskId === foodTask.id)).toBe(
      false,
    );
  });

  it('E drops a wait whose task is gone and does not block the next haul', () => {
    let current = withTrees(play(), [PINE_TREE]);
    const witness = current.residents[0];

    if (witness === undefined) {
      throw new Error('missing resident');
    }

    current = ensureInboundWait(current, {
      haulTaskId: 'haul-missing',
      resourceId: 'food',
      quantity: 1,
      resident: witness,
    });
    current = tick(current, 1);
    expect(current.economy.inboundWaits.some((wait) => wait.haulTaskId === 'haul-missing')).toBe(
      false,
    );
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 1);
    current = openSlot(current);
    current = tick(current, 1);
    expect(current.economy.inboundReservations).toHaveLength(1);
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });

  it('F keeps the original sequence while a haul is temporarily ineligible', () => {
    let current = withTrees(play(), [FRUIT_TREE, PINE_TREE]);
    current = accepted(preparedLoad(current, 'tree-fruit'));
    current = untilWait(current, 1);
    const foodSequence = waitFor(current, 'food')?.waitingSequence ?? 0;
    current = accepted(setWorkerTarget(current, 'gather-1', 2));
    current = untilWait(current, 2);
    expect(waitFor(current, 'food')?.waitingSequence).toBe(foodSequence);
    current = openSlot(current);
    current = tick(current, 20_000);
    expect(waitFor(current, 'food')?.waitingSequence).toBe(foodSequence);
    expect(
      storedQuantity(current, 'wood') + current.economy.inboundReservations.length,
    ).toBeGreaterThan(0);
  });

  it('G does not leave an eligible haul behind a virtual hold it cannot use', () => {
    let current = withTrees(play(), [FRUIT_TREE, PINE_TREE]);
    current = accepted(preparedLoad(current, 'tree-fruit'));
    current = untilWait(current, 1);
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 2);
    current = accepted(setWorkerTarget(current, 'gather-1', 2));
    current = openSlot(current);

    for (let step = 0; step < 6 && storedQuantity(current, 'wood') === 0; step += 1) {
      current = tick(current, 20_000);
    }

    expect(storedQuantity(current, 'wood')).toBe(1);
    expect(waitFor(current, 'food')).toBeDefined();
  });

  it('gives an earlier gather the slot ahead of a later forestry haul', () => {
    let current = withTrees(play(), [FRUIT_TREE]);
    current = accepted(setWorkerTarget(current, 'gather-1', 1));
    current = untilWait(current, 1);
    const wood = waitFor(current, 'wood');
    current = accepted(preparedLoad(current, 'tree-fruit'));
    current = untilWait(current, 2);
    const food = waitFor(current, 'food');
    expect(wood?.waitingSequence).toBeLessThan(food?.waitingSequence ?? 0);
    current = openSlot(current);
    current = tick(current, 1);
    expect(current.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([
      wood?.haulTaskId,
    ]);
    expect(waitFor(current, 'food')?.waitingSequence).toBe(food?.waitingSequence);
  });

  it('gives an earlier forestry haul the slot ahead of a later gather', () => {
    let current = withTrees(play(), [FRUIT_TREE]);
    current = accepted(preparedLoad(current, 'tree-fruit'));
    current = untilWait(current, 1);
    const food = waitFor(current, 'food');
    current = accepted(setWorkerTarget(current, 'gather-1', 1));
    current = untilWait(current, 2);
    const wood = waitFor(current, 'wood');
    expect(food?.waitingSequence).toBeLessThan(wood?.waitingSequence ?? 0);
    current = openSlot(current);
    current = tick(current, 1);
    expect(current.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([
      food?.haulTaskId,
    ]);
    expect(waitFor(current, 'wood')?.waitingSequence).toBe(wood?.waitingSequence);
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });
});

describe('invariant detection fixtures', () => {
  it('reports the matching id for each planted breach', () => {
    const base = play();
    const ids = (state: GameState): string[] =>
      checkLogisticsInvariants(state).map((item) => item.id);

    const orphanReservation: GameState = {
      ...base,
      economy: {
        ...base.economy,
        inboundReservations: [
          {
            reservationId: 'inbound-missing',
            haulTaskId: 'haul-missing',
            destinationFacilityId: 'storage-1',
            destinationSlotId: 'storage-1:slot-1',
            resourceId: 'wood',
            quantity: 1,
          },
        ],
      },
    };
    expect(ids(orphanReservation)).toContain('INV-LOG-001');

    const orphanWait: GameState = {
      ...base,
      economy: {
        ...base.economy,
        inboundWaits: [
          {
            haulTaskId: 'haul-missing',
            cityId: base.economy.cityId,
            resourceId: 'wood',
            quantity: 1,
            waitingSequence: 1,
            waitingSince: 0,
            reservationStatus: 'waiting',
          },
        ],
      },
    };
    expect(ids(orphanWait)).toContain('INV-LOG-002');

    const overCapacity: GameState = {
      ...base,
      economy: {
        ...base.economy,
        inboundReservations: [
          {
            reservationId: 'inbound-over',
            haulTaskId: 'haul-over',
            destinationFacilityId: 'storage-1',
            destinationSlotId: 'storage-1:slot-1',
            resourceId: 'stone',
            quantity: 5,
          },
        ],
      },
      logistics: {
        ...base.logistics,
        activities: [
          {
            id: 'haul-over',
            residentId: null,
            laborFacilityId: 'gather-1',
            phase: 'awaiting-capacity',
            sourceId: 'timber-1',
            storageId: null,
            slotId: null,
            approach: { x: 4, y: 4 },
            remainingUnits: 0n,
            remainingFraction: 0,
          },
        ],
      },
    };
    expect(ids(overCapacity)).toContain('INV-LOG-003');

    const incompatible: GameState = {
      ...orphanReservation,
      economy: {
        ...orphanReservation.economy,
        inboundReservations: [
          {
            ...orphanReservation.economy.inboundReservations[0]!,
            haulTaskId: 'haul-over',
            resourceId: 'food',
          },
        ],
      },
      logistics: overCapacity.logistics,
    };
    expect(ids(incompatible)).toContain('INV-LOG-004');

    const duplicate: GameState = {
      ...overCapacity,
      economy: {
        ...overCapacity.economy,
        inboundReservations: [
          overCapacity.economy.inboundReservations[0]!,
          {
            ...overCapacity.economy.inboundReservations[0]!,
            reservationId: 'inbound-over-2',
          },
        ],
      },
    };
    expect(ids(duplicate)).toContain('INV-LOG-005');

    const leftoverCarry: GameState = {
      ...base,
      logistics: {
        ...base.logistics,
        carries: [{ residentId: 'resident-1', resourceId: 'wood', quantity: 1 }],
      },
    };
    expect(ids(leftoverCarry)).toContain('INV-LOG-006');

    const unowned: GameState = {
      ...base,
      logistics: {
        ...base.logistics,
        carries: [{ residentId: 'resident-gone', resourceId: 'wood', quantity: 1 }],
      },
    };
    expect(ids(unowned)).toContain('INV-LOG-008');

    const mismatch: GameState = {
      ...overCapacity,
      logistics: {
        ...overCapacity.logistics,
        hauls: [
          {
            id: 'haul-over',
            module: 'gather',
            resourceId: 'wood',
            quantity: 1,
            acquired: false,
            residentId: 'resident-1',
          },
        ],
      },
    };
    expect(ids(mismatch)).toContain('INV-LOG-012');

    const deadWorker: GameState = {
      ...overCapacity,
      logistics: {
        ...overCapacity.logistics,
        activities: [{ ...overCapacity.logistics.activities[0]!, residentId: 'resident-1' }],
      },
      food: {
        ...base.food,
        deceased: [{ residentId: 'resident-1', cell: { x: 2, y: 3 }, cause: 'starvation' }],
      },
    };
    expect(ids(deadWorker)).toContain('INV-LOG-011');

    const doubled: GameState = {
      ...base,
      logistics: {
        ...base.logistics,
        activities: [
          {
            id: 'haul-a',
            residentId: 'resident-1',
            laborFacilityId: 'gather-1',
            phase: 'to-source',
            sourceId: 'timber-1',
            storageId: 'storage-1',
            slotId: 'storage-1:slot-1',
            approach: { x: 4, y: 4 },
            remainingUnits: 0n,
            remainingFraction: 0,
          },
        ],
      },
      forestry: {
        ...base.forestry,
        tasks: [
          {
            id: 'task-wood',
            x: 6,
            y: 2,
            purpose: 'fell',
            phase: 'to-site',
            speciesId: 'pine',
            treeId: 'tree-pine',
            yieldId: null,
            storageId: null,
            approach: null,
            residentId: 'resident-1',
          },
        ],
      },
    };
    expect(ids(doubled)).toContain('INV-LOG-012');
  });
});
