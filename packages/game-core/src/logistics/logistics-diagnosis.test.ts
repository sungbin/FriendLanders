import { describe, expect, it } from 'vitest';

import { availableForNewSupply, totalQuantity } from '../economy/query';
import { edibleSupply } from '../food/sources';
import { commitInboundStorage, reserveInboundStorage, storeResource } from '../economy/commands';
import { inboundCapacity } from '../economy/commands';
import { fellTree, pickFruit, plantTree } from '../forestry/commands';
import { queryTrees } from '../forestry/query';
import type { TreeInstance } from '../forestry/types';
import { acceptingSlots } from './storage-target';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';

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
    stageId: 'logistics-diagnosis',
    world: ground(),
    facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
    initialFacilities: [{ id: 'storage-1', kind: 'storage', anchor: { x: 11, y: 3 }, rotation: 0 }],
    residents: [{ id: 'resident-1', x: 2, y: 3 }],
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
    initialStorage: [],
    laborCatalog: [],
    heroCatalog: [],
    initialAcquiredHeroes: [],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    cropCatalog: [],
    treeCatalog: [PINE, FRUIT],
    initialFood: [{ residentId: 'resident-1', hungryAt: 0, lastMealAt: 0 }],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'diagnosis' });
}

function at(state: GameState, minuteOfDay: number, day = 1): GameState {
  return {
    ...state,
    time: { ...state.time, day, minuteOfDay, accumulatorUnits: 0n, accumulatorFraction: 0 },
  };
}

function accepted(result: CommandResult): GameState {
  expect(result.ok).toBe(true);
  return result.state;
}

function holdFood(state: GameState, haulTaskId: string): GameState {
  return accepted(
    reserveInboundStorage(state, {
      haulTaskId,
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'food',
      quantity: 1,
    }),
  );
}

describe('logistics diagnosis', () => {
  it('commits a holder reservation that fills an otherwise empty slot', () => {
    const held = holdFood(play(), 'haul-1');
    const slot = held.economy.storage[0]?.slots[0];
    const capacity = inboundCapacity(held, 'storage-1', 'storage-1:slot-1');

    expect(slot).toMatchObject({ resourceId: 'food', quantity: 0, capacityVolume: 1 });
    expect(capacity).toMatchObject({
      storedVolume: 0,
      reservedIncomingVolume: 1,
      availableIncomingVolume: 0,
    });
    expect(acceptingSlots(held, 'storage-1', 'food')).toEqual([]);

    const plain = storeResource(held, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'food',
      quantity: 1,
    });
    expect(plain.ok).toBe(false);
    expect(plain.state).toBe(held);

    const committed = commitInboundStorage(held, {
      reservationId: 'inbound-haul-1',
      haulTaskId: 'haul-1',
      quantity: 1,
    });
    expect(committed.ok).toBe(true);
    expect(committed.state.economy.storage[0]?.slots[0]).toMatchObject({
      resourceId: 'food',
      quantity: 1,
    });
    expect(committed.state.economy.inboundReservations).toEqual([]);
  });

  it('does not eat a carried fruit when storage cannot take another load', () => {
    const started = at(play(), 8 * 60);
    const reserved = accepted(plantTree(started, { x: 2, y: 2, speciesId: 'fruit' }));
    const planted = advance(reserved, 1).state;
    const mature = advance(at(planted, 8 * 60 + 1), 1).state;
    const treeId = queryTrees(mature)[0]?.treeId ?? '';
    let current = accepted(pickFruit(mature, treeId));

    for (let step = 0; step < 40 && current.forestry.carries.length === 0; step += 1) {
      current = advance(current, 500).state;
    }

    expect(current.forestry.carries).toEqual([
      expect.objectContaining({ residentId: 'resident-1', resourceId: 'food', quantity: 1 }),
    ]);
    const haulTaskId = current.forestry.tasks.find((task) => task.residentId === 'resident-1')?.id;
    const meal = current.food.residents[0]?.lastMealAt;
    expect(haulTaskId).toBeTruthy();
    expect(current.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([
      haulTaskId,
    ]);
    expect(current.economy.storage[0]?.slots[0]).toMatchObject({
      resourceId: 'food',
      quantity: 0,
    });

    const held = advance(current, 1).state;
    expect(held.forestry.carries).toEqual(current.forestry.carries);
    expect(held.forestry.tasks.some((task) => task.id === haulTaskId)).toBe(true);
    expect(held.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([haulTaskId]);
    expect(held.economy.storage[0]?.slots[0]).toMatchObject({ resourceId: 'food', quantity: 0 });
    expect(held.food.residents[0]?.lastMealAt).toBe(meal);
    expect(edibleSupply(held)).toBe(0);
  });

  it('turns a carried forestry load into recovery goods when the carrier dies', () => {
    const carrying = carriedFood(at(play(), 8 * 60));
    const resident = carrying.residents.find((item) => item.id === 'resident-1');
    const before = totalQuantity(carrying, 'food');
    const dead = starve(carrying);
    const diedAt = dead.food.deceased.find((item) => item.residentId === 'resident-1')?.cell;

    expect(resident).toBeDefined();
    expect(dead.residents.some((item) => item.id === 'resident-1')).toBe(false);
    expect(dead.forestry.carries).toEqual([]);
    expect(dead.forestry.tasks).toEqual([]);
    expect(dead.economy.inboundReservations).toEqual([]);
    expect(dead.economy.inboundWaits).toEqual([]);
    expect(dead.economy.recoveries).toEqual([
      expect.objectContaining({
        resourceId: 'food',
        quantity: 1,
        x: diedAt?.x,
        y: diedAt?.y,
      }),
    ]);
    expect(totalQuantity(dead, 'food')).toBe(before);
    expect(availableForNewSupply(dead, 'food')).toBe(0);
  });

  it('turns an undelivered production load into recovery goods when the carrier dies', () => {
    const held = holdFood(at(play(), 8 * 60), 'output-1');
    const resident = held.residents.find((item) => item.id === 'resident-1');
    const armed: GameState = {
      ...held,
      production: {
        ...held.production,
        carries: [
          {
            residentId: 'resident-1',
            facilityId: 'mill-1',
            direction: 'output',
            resourceId: 'food',
            quantity: 1,
          },
        ],
        tasks: [
          {
            id: 'output-1',
            residentId: 'resident-1',
            facilityId: 'mill-1',
            resourceId: 'food',
            direction: 'output',
            phase: 'to-storage',
            storageId: 'storage-1',
            approach: { x: 10, y: 3 },
          },
        ],
      },
    };
    const before = totalQuantity(armed, 'food');
    const dead = starve(armed);
    const diedAt = dead.food.deceased.find((item) => item.residentId === 'resident-1')?.cell;

    expect(resident).toBeDefined();
    expect(dead.production.tasks).toEqual([]);
    expect(dead.production.carries).toEqual([]);
    expect(dead.production.inputStock).toEqual(armed.production.inputStock);
    expect(dead.economy.inboundReservations).toEqual([]);
    expect(dead.economy.recoveries).toEqual([
      expect.objectContaining({
        resourceId: 'food',
        quantity: 1,
        x: diedAt?.x,
        y: diedAt?.y,
      }),
    ]);
    expect(totalQuantity(dead, 'food')).toBe(before);
    expect(availableForNewSupply(dead, 'food')).toBe(0);
  });

  it('turns an undelivered harvest into recovery goods when the carrier dies', () => {
    const held = holdFood(at(play(), 8 * 60), 'haul-harvest');
    const resident = held.residents.find((item) => item.id === 'resident-1');
    const armed: GameState = {
      ...held,
      agriculture: {
        ...held.agriculture,
        carries: [{ residentId: 'resident-1', resourceId: 'food', quantity: 1, plotId: 'plot-1' }],
        tasks: [
          {
            plotId: 'plot-1',
            residentId: 'resident-1',
            purpose: 'harvest',
            phase: 'to-storage',
            approach: { x: 10, y: 3 },
            cropId: 'grain',
            storageId: 'storage-1',
            haulTaskId: 'haul-harvest',
          },
        ],
      },
    };
    const before = totalQuantity(armed, 'food');
    const dead = starve(armed);
    const diedAt = dead.food.deceased.find((item) => item.residentId === 'resident-1')?.cell;

    expect(resident).toBeDefined();
    expect(dead.agriculture.tasks).toEqual([]);
    expect(dead.agriculture.carries).toEqual([]);
    expect(dead.economy.inboundReservations).toEqual([]);
    expect(dead.economy.recoveries).toEqual([
      expect.objectContaining({
        resourceId: 'food',
        quantity: 1,
        x: diedAt?.x,
        y: diedAt?.y,
      }),
    ]);
    expect(totalQuantity(dead, 'food')).toBe(before);
    expect(availableForNewSupply(dead, 'food')).toBe(0);
  });

  it('turns undelivered construction material into recovery goods when the carrier dies', () => {
    const started = at(play(), 8 * 60);
    const armed: GameState = {
      ...started,
      constructionProgress: {
        ...started.constructionProgress,
        carries: [
          { residentId: 'resident-1', orderId: 'order-1', resourceId: 'wood', quantity: 1 },
        ],
      },
    };
    const before = totalQuantity(armed, 'wood');
    const dead = starve(armed);

    expect(dead.residents.some((item) => item.id === 'resident-1')).toBe(false);
    expect(dead.constructionProgress.carries).toEqual([]);
    expect(dead.constructionProgress.siteStock).toEqual(started.constructionProgress.siteStock);
    expect(dead.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: 'wood', quantity: 1 }),
    ]);
    expect(totalQuantity(dead, 'wood')).toBe(before);
    expect(availableForNewSupply(dead, 'wood')).toBe(availableForNewSupply(started, 'wood'));
  });

  it('releases blocked forestry hauls so planting can proceed', () => {
    const definition = stage({
      initialFood: [
        { residentId: 'resident-1', hungryAt: 100_000, lastMealAt: 8 * 60 },
        { residentId: 'hero-1', hungryAt: 100_000, lastMealAt: 8 * 60 },
      ],
      residents: [
        { id: 'resident-1', x: 0, y: 0 },
        { id: 'hero-1', x: 0, y: 1 },
      ],
      heroCatalog: [{ id: 'hero-1' }],
      initialAcquiredHeroes: [{ id: 'hero-1', cityId: 'mvp-city' }],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['stone'],
        },
      ],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'stone', quantity: 1 },
      ],
    });
    const pine: TreeInstance = {
      id: 'tree-pine',
      x: 4,
      y: 1,
      speciesId: 'pine',
      plantedAt: 0,
      phase: 'mature',
      fruitReadyAt: null,
    };
    const fruit: TreeInstance = {
      id: 'tree-fruit',
      x: 4,
      y: 2,
      speciesId: 'fruit',
      plantedAt: 0,
      phase: 'mature',
      fruitReadyAt: 0,
    };
    const base = at(play(definition), 8 * 60);
    const seeded: GameState = {
      ...base,
      forestry: { ...base.forestry, trees: [pine, fruit] },
    };
    const ordered = accepted(
      plantTree(accepted(pickFruit(accepted(fellTree(seeded, pine.id)), fruit.id)), {
        x: 4,
        y: 6,
        speciesId: 'pine',
      }),
    );
    let arrived = ordered;

    for (let step = 0; step < 4; step += 1) {
      arrived = advance(arrived, 20_000).state;
    }

    expect(arrived.forestry.tasks.map((task) => task.purpose).sort()).toEqual(['fell', 'pick']);
    expect(arrived.forestry.tasks.every((task) => task.residentId === null)).toBe(true);
    expect(arrived.forestry.carries).toEqual([]);
    expect(arrived.economy.inboundWaits).toHaveLength(2);
    expect(queryTrees(arrived).map((tree) => tree.treeId)).toEqual(
      expect.arrayContaining(['tree-fruit', 'tree-pine']),
    );
    expect(queryTrees(arrived).length).toBeGreaterThan(2);

    const cells = arrived.residents.map((resident) => ({
      id: resident.id,
      x: resident.cell.x,
      y: resident.cell.y,
      status: resident.status,
    }));
    const later = advance(arrived, 5_000).state;

    expect(
      later.residents.map((resident) => ({
        id: resident.id,
        x: resident.cell.x,
        y: resident.cell.y,
        status: resident.status,
      })),
    ).toEqual(cells);
    expect(later.forestry.tasks.map((task) => [task.id, task.residentId, task.purpose])).toEqual(
      arrived.forestry.tasks.map((task) => [task.id, task.residentId, task.purpose]),
    );
    expect(later.economy.inboundWaits.map((wait) => wait.waitingSequence)).toEqual(
      arrived.economy.inboundWaits.map((wait) => wait.waitingSequence),
    );
    expect(later.time.minuteOfDay).not.toBe(arrived.time.minuteOfDay);
  });
});

function starve(state: GameState): GameState {
  return advance(
    {
      ...state,
      time: { ...state.time, day: state.time.day + 3, minuteOfDay: 7 * 60 },
      food: {
        ...state.food,
        residents: state.food.residents.map((record) => ({ ...record, lastMealAt: 0 })),
      },
    },
    2_500,
  ).state;
}

function carriedFood(state: GameState): GameState {
  const reserved = accepted(plantTree(state, { x: 2, y: 2, speciesId: 'fruit' }));
  const planted = advance(reserved, 1).state;
  const mature = advance(at(planted, 8 * 60 + 1), 1).state;
  const treeId = queryTrees(mature)[0]?.treeId ?? '';
  const fed: GameState = {
    ...mature,
    food: {
      ...mature.food,
      residents: mature.food.residents.map((record) => ({ ...record, hungryAt: 100_000 })),
    },
  };
  let current = accepted(pickFruit(fed, treeId));

  for (let step = 0; step < 40 && current.forestry.carries.length === 0; step += 1) {
    current = advance(current, 500).state;
  }

  expect(current.forestry.carries).toHaveLength(1);
  return current;
}
