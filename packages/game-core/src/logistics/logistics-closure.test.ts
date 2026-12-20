import {preparedLoad} from '../forestry/prepared-load.fixture';
import { requestOutputTransfer } from '../production/batch';
import { describe, expect, it } from 'vitest';

import { harvestCrop, registerPlot, sowCrop } from '../agriculture/commands';
import { queryPlot } from '../agriculture/query';
import { consumeStored, reserveInboundStorage } from '../economy/commands';
import { availableForNewSupply, storedQuantity, totalQuantity } from '../economy/query';
import { edibleSupply } from '../food/sources';
import { fellTree } from '../forestry/commands';
import type { TreeInstance } from '../forestry/types';
import { setLaborEligibility, setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { pause } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { checkLogisticsInvariants } from './invariants';
import { reassignHaulWorker } from './commands';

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
    stageId: 'logistics-closure',
    world: world(),
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'mill-1', kind: 'test-mill', anchor: { x: 0, y: 1 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 10, y: 3 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-1', x: 2, y: 3 },
      { id: 'resident-2', x: 2, y: 5 },
      { id: 'resident-3', x: 3, y: 6 },
    ],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
      { id: 'plank', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 1,
        allowedResourceIds: ['wood', 'food', 'stone', 'plank'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'stone', quantity: 1 },
    ],
    laborCatalog: [
      { facilityKind: 'test-gather', maxWorkers: 2 },
      { facilityKind: 'test-mill', maxWorkers: 1 },
    ],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-2', eligible: true },
      { residentId: 'resident-3', eligible: true },
    ],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [
      { id: 'timber-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 4 },
    ],
    constructionCatalog: [],
    productionCatalog: [
      {
        facilityKind: 'test-mill',
        jobId: 'dev-saw',
        inputs: [{ resourceId: 'wood', quantity: 1 }],
        outputs: [{ resourceId: 'plank', quantity: 1 }],
        outputCapacity: 1,
      },
    ],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    initialFood: [
      { residentId: 'resident-1', hungryAt: 100_000, lastMealAt: 8 * 60 },
      { residentId: 'resident-2', hungryAt: 100_000, lastMealAt: 8 * 60 },
      { residentId: 'resident-3', hungryAt: 100_000, lastMealAt: 8 * 60 },
    ],
    initialDay: 1,
    initialMinuteOfDay: 8 * 60,
    cropCatalog: [{ cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 }],
    treeCatalog: [PINE, FRUIT],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'closure' });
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

  for (let step = 0; step < 16 && current.economy.inboundWaits.length < count; step += 1) {
    current = tick(current, 20_000);
  }

  return current;
}

function untilMature(state: GameState): GameState {
  let current = state;

  for (let step = 0; step < 8 && queryPlot(current, 'plot-1')?.phase !== 'mature'; step += 1) {
    current = tick(current, 3_000);
  }

  return current;
}

function openStone(state: GameState): GameState {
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

function killCarrier(state: GameState, residentId: string): GameState {
  const day = state.time.day + 3;
  const aliveAt = (day - 1) * state.stage.ticksPerDay + 8 * 60;

  return tick(
    {
      ...state,
      time: {
        ...state.time,
        day,
        minuteOfDay: 8 * 60 - 1,
        accumulatorUnits: 0n,
        accumulatorFraction: 0,
      },
      food: {
        ...state.food,
        residents: state.food.residents.map((record) =>
          record.residentId === residentId
            ? { ...record, lastMealAt: 0 }
            : { ...record, lastMealAt: aliveAt },
        ),
      },
    },
    42,
  );
}

function redeposit(state: GameState, resourceId: string): GameState {
  let current = state;

  for (let step = 0; step < 3200 && storedQuantity(current, resourceId) === 0; step += 1) {
    current = tick(current, 100);
  }

  return current;
}

describe('virtual slot allocation', () => {
  it('lets one worker hold only one earlier slot', () => {
    let current = withTrees(
      play(
        stage({
          storageCatalog: [
            {
              facilityKind: 'storage',
              slotCount: 2,
              slotCapacityVolume: 1,
              allowedResourceIds: ['wood', 'food', 'stone'],
            },
          ],
          initialStorage: [
            {
              facilityId: 'storage-1',
              slotId: 'storage-1:slot-1',
              resourceId: 'stone',
              quantity: 1,
            },
            {
              facilityId: 'storage-1',
              slotId: 'storage-1:slot-2',
              resourceId: 'stone',
              quantity: 1,
            },
          ],
          residents: [
            { id: 'resident-1', x: 2, y: 3 },
            { id: 'resident-2', x: 2, y: 5 },
          ],
          initialLaborEligibility: [
            { residentId: 'resident-1', eligible: true },
            { residentId: 'resident-2', eligible: true },
          ],
          initialFood: [
            { residentId: 'resident-1', hungryAt: 100_000, lastMealAt: 8 * 60 },
            { residentId: 'resident-2', hungryAt: 100_000, lastMealAt: 8 * 60 },
          ],
        }),
      ),
      [FRUIT_TREE, PINE_TREE],
    );
    current = accepted(preparedLoad(current, 'tree-fruit'));
    current = untilWait(current, 1);
    const foodId = waitFor(current, 'food')?.haulTaskId;
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 2);
    const fellId = current.economy.inboundWaits.find(
      (wait) => wait.haulTaskId !== foodId,
    )?.haulTaskId;
    current = accepted(setLaborEligibility(current, 'resident-1', false));
    current = accepted(setWorkerTarget(current, 'gather-1', 1));
    current = untilWait(current, 3);
    const gatherId = current.economy.inboundWaits.find(
      (wait) => wait.haulTaskId !== foodId && wait.haulTaskId !== fellId,
    )?.haulTaskId;
    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'stone',
        quantity: 1,
      }),
    );
    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-2',
        resourceId: 'stone',
        quantity: 1,
      }),
    );
    for (
      let step = 0;
      step < 6 && !current.economy.inboundReservations.some((item) => item.haulTaskId === gatherId);
      step += 1
    ) {
      current = tick(current, 1);
    }

    const reserved = current.economy.inboundReservations.map((item) => item.haulTaskId);
    expect(reserved).toContain(foodId);
    expect(reserved).toContain(gatherId);
    expect(reserved).not.toContain(fellId);
    expect(current.economy.inboundWaits.some((wait) => wait.haulTaskId === fellId)).toBe(true);
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });

  it('does not let a second wait spend the same source unit', () => {
    let current = play(
      stage({
        initialSources: [
          { id: 'timber-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 1 },
        ],
        storageCatalog: [
          {
            facilityKind: 'storage',
            slotCount: 2,
            slotCapacityVolume: 1,
            allowedResourceIds: ['wood', 'food', 'stone'],
          },
        ],
        initialStorage: [
          { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'stone', quantity: 1 },
          { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'stone', quantity: 1 },
        ],
      }),
    );
    current = withTrees(current, [PINE_TREE]);
    current = accepted(setWorkerTarget(current, 'gather-1', 1));
    current = untilWait(current, 1);
    const gatherWait = waitFor(current, 'wood');
    current = accepted(setLaborEligibility(current, 'resident-2', false));
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 2);
    const fellWait = current.economy.inboundWaits.find(
      (wait) => wait.haulTaskId !== gatherWait?.haulTaskId,
    );
    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'stone',
        quantity: 1,
      }),
    );
    current = accepted(
      consumeStored(current, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-2',
        resourceId: 'stone',
        quantity: 1,
      }),
    );
    current = tick(current, 1);
    expect(current.economy.inboundReservations.map((item) => item.haulTaskId).sort()).toEqual(
      [gatherWait?.haulTaskId, fellWait?.haulTaskId].sort(),
    );
  });
});

describe('cross-module FIFO', () => {
  it('gives an earlier forestry haul the slot ahead of a later harvest', () => {
    let current = withTrees(play(), [PINE_TREE]);
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 1);
    const wood = waitFor(current, 'wood');
    current = accepted(registerPlot(current, { plotId: 'plot-1', x: 3, y: 2 }));
    current = accepted(sowCrop(current, { plotId: 'plot-1', cropId: 'grain' }));
    current = tick(current, 1);
    current = untilMature(current);
    current = accepted(harvestCrop(current, 'plot-1'));
    current = untilWait(current, 2);
    const food = waitFor(current, 'food');
    expect(wood?.waitingSequence).toBeLessThan(food?.waitingSequence ?? 0);
    current = openStone(current);
    current = tick(current, 1);
    expect(current.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([
      wood?.haulTaskId,
    ]);
    expect(waitFor(current, 'food')?.waitingSequence).toBe(food?.waitingSequence);

    for (let step = 0; step < 8 && storedQuantity(current, 'wood') === 0; step += 1) {
      current = tick(current, 20_000);
    }

    expect(storedQuantity(current, 'wood')).toBe(1);
    expect(waitFor(current, 'food')?.waitingSequence).toBe(food?.waitingSequence);
  });

  it('gives an earlier harvest the slot ahead of a later forestry haul', () => {
    let current = withTrees(play(), [PINE_TREE]);
    current = accepted(registerPlot(current, { plotId: 'plot-1', x: 3, y: 2 }));
    current = accepted(sowCrop(current, { plotId: 'plot-1', cropId: 'grain' }));
    current = tick(current, 1);
    current = untilMature(current);
    current = accepted(harvestCrop(current, 'plot-1'));
    current = untilWait(current, 1);
    const food = waitFor(current, 'food');
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 2);
    const wood = waitFor(current, 'wood');
    expect(food?.waitingSequence).toBeLessThan(wood?.waitingSequence ?? 0);
    current = openStone(current);

    for (
      let step = 0;
      step < 6 &&
      !current.economy.inboundReservations.some((item) => item.haulTaskId === food?.haulTaskId);
      step += 1
    ) {
      current = tick(current, 1);
    }

    expect(current.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([
      food?.haulTaskId,
    ]);
    expect(waitFor(current, 'wood')?.waitingSequence).toBe(wood?.waitingSequence);
  });
});

describe('death and recovery deposit', () => {
  it('stores a gather load after the carrier dies', () => {
    let current = accepted(setWorkerTarget(play(stage({ initialStorage: [] })), 'gather-1', 1));

    for (let step = 0; step < 40 && current.logistics.carries.length === 0; step += 1) {
      current = tick(current, 500);
    }

    expect(current.logistics.carries).toHaveLength(1);
    const before = totalQuantity(current, 'wood');
    const carrier = current.logistics.carries[0]?.residentId ?? '';
    current = killCarrier(current, carrier);
    expect(current.residents.some((resident) => resident.id === carrier)).toBe(false);
    expect(current.logistics.carries).toEqual([]);
    expect(current.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: 'wood', quantity: 1 }),
    ]);
    expect(totalQuantity(current, 'wood')).toBe(before);
    expect(availableForNewSupply(current, 'wood')).toBe(storedQuantity(current, 'wood'));
    current = redeposit(current, 'wood');
    expect(storedQuantity(current, 'wood')).toBeGreaterThan(0);
    expect(current.economy.recoveries).toEqual([]);
    expect(totalQuantity(current, 'wood')).toBe(before);
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });

  it('stores recovery goods again after the retriever dies', () => {
    let current = play();
    current = {
      ...current,
      forestry: {
        ...current.forestry,
        carries: [
          { residentId: 'resident-1', resourceId: 'food', quantity: 1, yieldId: 'yield-1' },
        ],
      },
    };
    const before = totalQuantity(current, 'food');
    current = killCarrier(current, 'resident-1');
    expect(current.economy.recoveries).toHaveLength(1);
    expect(edibleSupply(current)).toBe(0);
    current = openStone(current);

    for (let step = 0; step < 2400 && current.logistics.carries.length === 0; step += 1) {
      current = tick(current, 100);
    }

    const carrier = current.logistics.carries[0]?.residentId ?? '';
    expect(carrier).not.toBe('');
    current = killCarrier(current, carrier);
    expect(current.logistics.carries).toEqual([]);
    expect(current.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: 'food', quantity: 1 }),
    ]);
    expect(totalQuantity(current, 'food')).toBe(before);
    current = redeposit(current, 'food');
    expect(storedQuantity(current, 'food')).toBe(1);
    expect(current.economy.recoveries).toEqual([]);
    expect(totalQuantity(current, 'food')).toBe(before);
    expect(edibleSupply(current)).toBe(1);
  });

  it('stores construction material after the hauler dies without delivering it to the site', () => {
    let current = play(stage({ initialStorage: [] }));
    const site = current.constructionProgress.siteStock;
    current = {
      ...current,
      constructionProgress: {
        ...current.constructionProgress,
        carries: [
          { residentId: 'resident-1', orderId: 'order-1', resourceId: 'wood', quantity: 1 },
        ],
      },
    };
    const before = totalQuantity(current, 'wood');
    current = killCarrier(current, 'resident-1');
    expect(current.constructionProgress.carries).toEqual([]);
    expect(current.constructionProgress.siteStock).toEqual(site);
    expect(current.economy.recoveries[0]).toMatchObject({ resourceId: 'wood', quantity: 1 });
    expect(totalQuantity(current, 'wood')).toBe(before);
    current = redeposit(current, 'wood');
    expect(storedQuantity(current, 'wood')).toBe(1);
    expect(current.economy.recoveries).toEqual([]);
    expect(totalQuantity(current, 'wood')).toBe(before);
    expect(current.economy.inboundReservations).toEqual([]);
  });

  it('stores a production input after the hauler dies without delivering it to the mill', () => {
    let current = play(stage({ initialStorage: [] }));
    current = {
      ...current,
      production: {
        ...current.production,
        carries: [
          {
            residentId: 'resident-1',
            facilityId: 'mill-1',
            direction: 'input',
            resourceId: 'wood',
            quantity: 1,
          },
        ],
        tasks: [
          {
            id: 'input-1',
            residentId: 'resident-1',
            facilityId: 'mill-1',
            resourceId: 'wood',
            direction: 'input',
            phase: 'to-facility',
            storageId: 'storage-1',
            approach: { x: 1, y: 1 },
          },
        ],
      },
    };
    const before = totalQuantity(current, 'wood');
    const stock = current.production.inputStock;
    current = killCarrier(current, 'resident-1');
    expect(current.production.carries).toEqual([]);
    expect(current.production.tasks).toEqual([]);
    expect(current.production.inputStock).toEqual(stock);
    expect(current.economy.recoveries[0]).toMatchObject({ resourceId: 'wood', quantity: 1 });
    expect(totalQuantity(current, 'wood')).toBe(before);
    current = redeposit(current, 'wood');
    expect(storedQuantity(current, 'wood')).toBe(1);
    expect(current.production.inputStock).toEqual(stock);
    expect(totalQuantity(current, 'wood')).toBe(before);
  });

  it.each([true, false])(
    'stores recovered harvest and plank at nearest eligible destinations (near mill: %s)',
    (nearMill) => {
      let current = play(
        stage({
          residents: stage().residents.map((r) =>
            r.id === 'resident-2' && !nearMill ? { ...r, x: 9, y: 4 } : r,
          ),
          initialStorage: [],
          storageCatalog: [
            {
              facilityKind: 'storage',
              slotCount: 2,
              slotCapacityVolume: 1,
              allowedResourceIds: ['wood', 'food', 'stone', 'plank'],
            },
          ],
        }),
      );
      current = {
        ...current,
        agriculture: {
          ...current.agriculture,
          carries: [
            { residentId: 'resident-1', resourceId: 'food', quantity: 1, plotId: 'plot-1' },
          ],
        },
        production: {
          ...current.production,
          carries: [
            {
              residentId: 'resident-2',
              facilityId: 'mill-1',
              direction: 'output',
              resourceId: 'plank',
              quantity: 1,
            },
          ],
        },
      };
      const food = totalQuantity(current, 'food');
      const plank = totalQuantity(current, 'plank');
      current = killCarrier(current, 'resident-1');
      current = killCarrier(current, 'resident-2');
      expect(current.agriculture.carries).toEqual([]);
      expect(current.production.carries).toEqual([]);
      expect(totalQuantity(current, 'food')).toBe(food);
      expect(totalQuantity(current, 'plank')).toBe(plank);
      current = redeposit(current, 'food');
      if (nearMill) {
        for (
          let i = 0;
          i < 400 && current.economy.recoveries.length + current.logistics.carries.length > 0;
          i++
        )
          current = tick(current, 100);
        expect(current.production.outputBuffer).toEqual([
          { facilityId: 'mill-1', resourceId: 'plank', quantity: 1 },
        ]);
      } else current = redeposit(current, 'plank');
      expect(storedQuantity(current, 'food')).toBe(1);
      expect(storedQuantity(current, 'plank')).toBe(nearMill ? 0 : 1);
      expect(current.economy.recoveries).toEqual([]);
      expect(totalQuantity(current, 'food')).toBe(food);
      expect(totalQuantity(current, 'plank')).toBe(plank);
    },
  );
});

describe('remaining contracts', () => {
  it('TC-S07 rejects a second reservation of the same haul quantity', () => {
    const started = play(
      stage({
        initialStorage: [],
        initialSources: [
          { id: 'timber-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 4 },
        ],
      }),
    );
    const source = totalQuantity(started, 'wood');
    const stored = storedQuantity(started, 'wood');
    const first = reserveInboundStorage(started, {
      haulTaskId: 'haul-1',
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    const held = accepted(first);
    const second = reserveInboundStorage(held, {
      haulTaskId: 'haul-1',
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    expect(second.ok).toBe(false);
    expect(second.state).toBe(held);
    expect(held.economy.inboundReservations).toHaveLength(1);
    expect(totalQuantity(held, 'wood')).toBe(source);
    expect(storedQuantity(held, 'wood')).toBe(stored);
  });

  it('TC-R01 drops a reservation whose haul is gone and lets the next haul reserve', () => {
    let current = withTrees(play(), [PINE_TREE]);
    current = {
      ...current,
      economy: {
        ...current.economy,
        inboundReservations: [
          {
            reservationId: 'inbound-missing',
            haulTaskId: 'haul-missing',
            destinationFacilityId: 'storage-1',
            destinationSlotId: 'storage-1:slot-1',
            resourceId: 'stone',
            quantity: 1,
          },
        ],
      },
    };
    current = tick(current, 1);
    expect(current.economy.inboundReservations).toEqual([]);
    current = accepted(fellTree(current, 'tree-pine'));
    current = untilWait(current, 1);
    current = openStone(current);
    current = tick(current, 1);
    expect(current.economy.inboundReservations).toHaveLength(1);
    expect(current.economy.inboundReservations[0]?.haulTaskId).not.toBe('haul-missing');
  });

  it('keeps invariants across pause and rejects an unknown haul', () => {
    const started = play();
    const paused = accepted(pause(started));
    expect(checkLogisticsInvariants(paused)).toEqual([]);
    expect(paused.time.day).toBe(started.time.day);
    expect(paused.time.minuteOfDay).toBe(started.time.minuteOfDay);
    expect(paused.time.paused).toBe(true);
    const rejected = reassignHaulWorker(paused, 'missing', 'resident-2');
    expect(rejected.ok).toBe(false);
    expect(rejected.state.economy.inboundReservations).toEqual(paused.economy.inboundReservations);
    expect(checkLogisticsInvariants(rejected.state)).toEqual([]);
  });

  it('reports INV-LOG-010 and INV-LOG-014 on planted breaches', () => {
    const base = play();
    const held: GameState = {
      ...base,
      economy: {
        ...base.economy,
        inboundWaits: [
          {
            haulTaskId: 'haul-wait',
            cityId: base.economy.cityId,
            resourceId: 'wood',
            quantity: 1,
            waitingSequence: 1,
            waitingSince: 0,
            reservationStatus: 'waiting',
          },
        ],
      },
      logistics: {
        ...base.logistics,
        activities: [
          {
            id: 'haul-wait',
            residentId: 'resident-1',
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
    expect(checkLogisticsInvariants(held).map((item) => item.id)).toContain('INV-LOG-010');
    const negative: GameState = {
      ...base,
      economy: {
        ...base.economy,
        recoveries: [{ id: 'recovery-1', resourceId: 'wood', quantity: -1, x: 1, y: 1 }],
      },
    };
    expect(checkLogisticsInvariants(negative).map((item) => item.id)).toContain('INV-LOG-014');
  });
});

describe('scripted haul sequence', () => {
  it('checks invariants after reserve, wait, acquire, pause, and an illegal command', () => {
    let current = accepted(setWorkerTarget(play(stage({ initialStorage: [] })), 'gather-1', 1));
    expect(checkLogisticsInvariants(current)).toEqual([]);
    current = tick(current, 1);
    expect(current.economy.inboundReservations).toHaveLength(1);
    expect(totalQuantity(current, 'wood')).toBe(0);
    expect(checkLogisticsInvariants(current)).toEqual([]);
    const reservedTotal = totalQuantity(current, 'wood');
    for (let step = 0; step < 40 && current.logistics.carries.length === 0; step += 1) {
      current = tick(current, 500);
    }

    expect(current.logistics.carries).toHaveLength(1);
    expect(totalQuantity(current, 'wood')).toBe(1);
    expect(checkLogisticsInvariants(current)).toEqual([]);
    const paused = accepted(pause(current));
    expect(paused.logistics.carries).toEqual(current.logistics.carries);
    expect(paused.economy.inboundReservations).toEqual(current.economy.inboundReservations);
    expect(totalQuantity(paused, 'wood')).toBe(reservedTotal + 1);
    const rejected = reassignHaulWorker(paused, 'missing-haul', 'resident-3');
    expect(rejected.ok).toBe(false);
    expect(checkLogisticsInvariants(rejected.state)).toEqual([]);
  });
});
import { advanceProduction } from '../production/progress';
import { plantTree } from '../forestry/commands';
import { queryTrees } from '../forestry/query';
import { resume } from '../time/commands';
import { startStorageTransfer } from './advance-recovery';
import { chooseStorage } from './storage-target';

describe('FG09 destination contracts', () => {
  function local(resourceId: string, capacity: number, stock = 0) {
    const base = stage();
    const kind = resourceId === 'food' ? 'farm' : capacity === 3 ? 'forester' : 'test-gather';
    return play(
      stage({
        facilityCatalog: base.facilityCatalog.map((f) =>
          f.kind === 'test-gather' ? { ...f, kind, outputStore: { resourceId, capacity } } : f,
        ),
        initialFacilities: base.initialFacilities.map((f) =>
          f.kind === 'test-gather' ? { ...f, kind } : f,
        ),
        storageCatalog: base.storageCatalog.map((d) => ({ ...d, slotCapacityVolume: capacity })),
        initialStorage: [
          {
            facilityId: 'storage-1',
            slotId: 'storage-1:slot-1',
            resourceId: 'stone',
            quantity: capacity,
          },
        ],
        initialOutputBuffer: stock ? [{ facilityId: 'gather-1', resourceId, quantity: stock }] : [],
        productionCatalog: [],
        cropCatalog: [
          { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 2 },
        ],
        treeCatalog: [{ ...PINE, woodQuantity: 3 }, FRUIT],
      }),
    );
  }
  function until(s: GameState, fn: (s: GameState) => boolean) {
    for (let i = 0; i < 1200 && !fn(s); i++) s = tick(s, 50);
    expect(fn(s)).toBe(true);
    return s;
  }
  const buffered = (s: GameState) =>
    s.production.outputBuffer.find((b) => b.facilityId === 'gather-1')?.quantity ?? 0;
  function drain(s: GameState, r: string, q: number) {
    expect(startStorageTransfer(s, 'resident-3', 'gather-1', r)).toBeNull();
    expect(buffered(s)).toBe(q);
    s = accepted(
      consumeStored(s, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'stone',
        quantity: q,
      }),
    );
    for (let i = 0; i < q; i++) {
      const started = startStorageTransfer(s, 'resident-3', 'gather-1', r);
      expect(started).not.toBeNull();
      expect(started!.economy.inboundReservations[0]?.destinationFacilityId).toBe('storage-1');
      s = until(started!, (x) => storedQuantity(x, r) === i + 1);
      expect(buffered(s)).toBe(q - i - 1);
    }
    expect(totalQuantity(s, r)).toBe(q);
    return s;
  }
  it('compares public and local doors and rejects wrong resources', () => {
    const s = openStone(local('wood', 1));
    expect(chooseStorage(s, s.residents[0]!, 'wood', new Set())?.facilityId).toBe('gather-1');
    expect(
      chooseStorage(s, { ...s.residents[0]!, cell: { x: 9, y: 3 } }, 'wood', new Set())?.facilityId,
    ).toBe('storage-1');
    expect(chooseStorage(s, s.residents[0]!, 'food', new Set())?.facilityId).toBe('storage-1');
  });
  it('C07 preserves a local delivery at death and recovers it once', () => {
    let s = until(
      accepted(setWorkerTarget(local('wood', 1), 'gather-1', 1)),
      (x) => x.logistics.carries.length === 1,
    );
    const load = s.logistics.carries[0]!;
    const worker = load.residentId;
    const cell = s.residents.find((r) => r.id === worker)!.cell;
    const original = s.logistics.activities.find((t) => t.residentId === worker)!.id;
    expect(load).toMatchObject({ resourceId: 'wood', quantity: 1 });
    expect(s.economy.inboundReservations).toEqual([
      expect.objectContaining({
        haulTaskId: original,
        destinationFacilityId: 'gather-1',
        quantity: 1,
      }),
    ]);
    expect(s.logistics.sources[0]?.quantity).toBe(3);
    expect(totalQuantity(s, 'wood')).toBe(1);
    // Stop replenishment so the replacement worker only needs to recover this load.
    s = accepted(setWorkerTarget(s, 'gather-1', 0));
    expect(s.logistics.carries).toEqual([load]);
    expect(s.economy.inboundReservations[0]?.haulTaskId).toBe(original);
    s = killCarrier(s, worker);
    expect(s.residents.some((r) => r.id === worker)).toBe(false);
    expect(s.behavior?.activeUnits.some((u) => u.residentId === worker) ?? false).toBe(false);
    expect(s.logistics.activities.some((t) => t.id === original || t.residentId === worker)).toBe(
      false,
    );
    expect(s.logistics.hauls.some((t) => t.id === original || t.residentId === worker)).toBe(false);
    expect(s.logistics.carries).toEqual([]);
    expect(s.economy.inboundReservations.some((h) => h.haulTaskId === original)).toBe(false);
    expect(s.economy.inboundWaits.some((w) => w.haulTaskId === original)).toBe(false);
    expect(s.economy.recoveries).toEqual([
      expect.objectContaining({ ...cell, resourceId: 'wood', quantity: 1 }),
    ]);
    const pile = s.economy.recoveries[0]!.id;
    let acquired = false;
    for (let i = 0; i < 800 && buffered(s) === 0; i++) {
      expect(totalQuantity(s, 'wood')).toBe(1);
      expect(s.economy.recoveries.length + s.logistics.carries.length).toBe(1);
      const carry = s.logistics.carries[0];
      if (carry) {
        acquired = true;
        expect(carry.residentId).not.toBe(worker);
        const task = s.logistics.recoveryHauls.find((t) => t.residentId === carry.residentId)!;
        expect(task.recoveryId).toBe(pile);
        expect(task.id).not.toBe(original);
        expect(s.economy.inboundReservations).toEqual([
          expect.objectContaining({ haulTaskId: task.id, destinationFacilityId: 'gather-1' }),
        ]);
      }
      s = tick(s, 50);
    }
    expect(acquired).toBe(true);
    expect(buffered(s)).toBe(1);
    expect(s.logistics.sources[0]?.quantity).toBe(3);
    expect(totalQuantity(s, 'wood')).toBe(1);
    expect(s.economy.recoveries).toEqual([]);
    expect(s.economy.inboundReservations).toEqual([]);
    expect(s.logistics.carries).toEqual([]);
    expect(checkLogisticsInvariants(s)).toEqual([]);
  });
  it('D01 deposits two harvested wood units without increasing holdings', () => {
    const base = stage();
    let s = play(
      stage({
        initialStorage: [],
        storageCatalog: base.storageCatalog.map((d) => ({ ...d, slotCapacityVolume: 2 })),
        treeCatalog: [{ ...PINE, woodQuantity: 2 }],
      }),
    );
    s = accepted(fellTree(withTrees(s, [PINE_TREE]), PINE_TREE.id));
    s = until(s, (x) => x.forestry.carries.length === 1);
    const task = s.forestry.tasks.find((t) => t.residentId === s.forestry.carries[0]!.residentId)!;
    const held = s.economy.inboundReservations;
    expect(held).toEqual([
      expect.objectContaining({
        haulTaskId: task.id,
        destinationFacilityId: 'storage-1',
        resourceId: 'wood',
        quantity: 2,
      }),
    ]);
    let samples = 0;
    while (storedQuantity(s, 'wood') === 0 && samples < 1000) {
      expect(s.forestry.carries).toEqual([
        expect.objectContaining({ resourceId: 'wood', quantity: 2 }),
      ]);
      expect(s.economy.inboundReservations).toEqual(held);
      expect(totalQuantity(s, 'wood')).toBe(2);
      expect(availableForNewSupply(s, 'wood')).toBe(0);
      s = tick(s, 50);
      samples++;
    }
    expect(samples).toBeGreaterThan(1);
    for (const end of [s, tick(s, 2000)]) {
      expect(storedQuantity(end, 'wood')).toBe(2);
      expect(totalQuantity(end, 'wood')).toBe(2);
      expect(availableForNewSupply(end, 'wood')).toBe(2);
      expect(end.forestry.carries).toEqual([]);
      expect(end.economy.inboundReservations).toEqual([]);
      expect(end.economy.inboundWaits).toEqual([]);
      expect(checkLogisticsInvariants(end)).toEqual([]);
    }
  });

  it('B01 reserves local output for only one gatherer', () => {
    let s = accepted(setWorkerTarget(local('wood', 1), 'gather-1', 2));
    s = until(s, (x) => x.logistics.carries.length > 0);
    expect(s.logistics.carries).toHaveLength(1);
    expect(s.logistics.sources[0]?.quantity).toBe(3);
    expect(s.economy.inboundReservations.map((h) => h.destinationFacilityId)).toEqual(['gather-1']);
    s = tick(
      until(s, (x) => buffered(x) === 1),
      3000,
    );
    expect(s.logistics.sources[0]?.quantity).toBe(3);
    expect(totalQuantity(s, 'wood')).toBe(1);
  });
  it('C02 retains the same hold until delivery to the local buffer', () => {
    let s = until(
      accepted(setWorkerTarget(local('wood', 1), 'gather-1', 1)),
      (x) => x.logistics.carries.length > 0,
    );
    const id = s.logistics.activities[0]!.id;
    const held = s.economy.inboundReservations;
    expect(held).toEqual([
      expect.objectContaining({ haulTaskId: id, destinationFacilityId: 'gather-1' }),
    ]);
    expect(buffered(s)).toBe(0);
    s = tick(s, 100);
    expect(s.economy.inboundReservations).toEqual(held);
    expect(buffered(s)).toBe(0);
    s = until(s, (x) => buffered(x) === 1);
    expect(s.logistics.carries).toEqual([]);
    expect(s.economy.inboundReservations).toEqual([]);
  });
  for (const n of [0, 1]) {
    it('B08 harvest with initial load ' + n, () => {
      let s = accepted(registerPlot(local('food', 2, n), { plotId: 'plot-1', x: 3, y: 2 }));
      s = untilMature(tick(accepted(sowCrop(s, { plotId: 'plot-1', cropId: 'grain' })), 1));
      s = accepted(harvestCrop(s, 'plot-1'));
      if (n) {
        s = until(s, (x) => x.economy.inboundWaits.length > 0);
        expect(queryPlot(s, 'plot-1')?.phase).toBe('mature');
        expect(s.agriculture.carries).toEqual([]);
        expect(buffered(s)).toBe(1);
      } else {
        s = until(s, (x) => x.agriculture.carries.length === 1);
        expect(s.economy.inboundReservations[0]?.quantity).toBe(2);
        s = drain(
          until(s, (x) => buffered(x) === 2),
          'food',
          2,
        );
        s = accepted(sowCrop(s, { plotId: 'plot-1', cropId: 'grain' }));
        s = untilMature(tick(s, 1));
        s = accepted(harvestCrop(s, 'plot-1'));
        expect(
          totalQuantity(
            until(s, (x) => buffered(x) === 2),
            'food',
          ),
        ).toBe(4);
      }
    });
    it('B09 felling with initial load ' + n, () => {
      let s = accepted(fellTree(withTrees(local('wood', 3, n), [PINE_TREE]), PINE_TREE.id));
      if (n) {
        s = until(s, (x) => x.economy.inboundWaits.length > 0);
        expect(s.forestry.trees).toHaveLength(1);
        expect(s.forestry.carries).toEqual([]);
        expect(buffered(s)).toBe(1);
      } else {
        s = until(s, (x) => x.forestry.carries.length === 1);
        expect(s.forestry.trees).toHaveLength(0);
        expect(s.economy.inboundReservations[0]?.quantity).toBe(3);
        s = drain(
          until(s, (x) => buffered(x) === 3),
          'wood',
          3,
        );
        s = accepted(fellTree(withTrees(s, [{ ...PINE_TREE, id: 'next' }]), 'next'));
        expect(
          totalQuantity(
            until(s, (x) => buffered(x) === 3),
            'wood',
          ),
        ).toBe(6);
      }
    });
  }
  it('S03 hands off one reserved output load across pause and resume', () => {
    let s = play(
      stage({
        initialStorage: [],
        initialOutputBuffer: [{ facilityId: 'mill-1', resourceId: 'plank', quantity: 1 }],
      }),
    );
    s = until(
      requestOutputTransfer(accepted(setWorkerTarget(s, 'mill-1', 1)), 'mill-1'),
      (x) => x.production.carries.length === 1,
    );
    const task = s.production.tasks[0]!,
      held = s.economy.inboundReservations;
    expect(held[0]?.destinationFacilityId).toBe('storage-1');
    s = tick(accepted(pause(s)), 10000);
    s = accepted(reassignHaulWorker(s, task.id, 'resident-2'));
    expect(s.production.carries.map((c) => c.residentId)).toEqual(['resident-2']);
    expect(s.production.tasks[0]).toMatchObject({ id: task.id, residentId: 'resident-2' });
    expect(s.economy.inboundReservations).toEqual(held);
    expect(
      reserveInboundStorage(s, {
        haulTaskId: 'other',
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'plank',
        quantity: 1,
      }).ok,
    ).toBe(false);
    s = until(accepted(resume(s)), (x) => storedQuantity(x, 'plank') === 1);
    expect(totalQuantity(s, 'plank')).toBe(1);
    expect(s.economy.inboundReservations).toEqual([]);
    expect(s.production.carries).toEqual([]);
  });
  it('E08 counts reserved mill capacity before producing and preserves stock', () => {
    let s = play();
    expect(chooseStorage(s, s.residents[0]!, 'plank', new Set())?.facilityId).toBe('mill-1');
    s = accepted(
      reserveInboundStorage(s, {
        facilityId: 'mill-1',
        slotId: 'mill-1:output',
        resourceId: 'plank',
        quantity: 1,
        haulTaskId: 'held',
      }),
    );
    expect(chooseStorage(s, s.residents[0]!, 'plank', new Set())).toBeNull();
    let p = play(
      stage({
        initialStorage: [
          { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 1 },
        ],
      }),
    );
    p = accepted(setWorkerTarget(p, 'mill-1', 1));
    const competing = {
      facilityId: 'mill-1',
      slotId: 'mill-1:output',
      resourceId: 'plank',
      quantity: 1,
      haulTaskId: 'competing-inbound',
    };
    // An earlier inbound hold cannot be stolen by a new local cycle.
    let before = p;
    for (let i = 0; i < 50000 && !p.production.work.length; i++) {
      before = p;
      p = tick(p, 1);
    }
    const work = p.production.work[0]!;
    const held = accepted(reserveInboundStorage(before, competing));
    const blocked = advanceProduction(held, work.remainingUnits, work.remainingFraction, false);
    expect(blocked.production.work).toHaveLength(0);
    expect(blocked.production.inputStock).toEqual(before.production.inputStock);
    expect(totalQuantity(blocked, 'wood')).toBe(1);
    expect(totalQuantity(blocked, 'plank')).toBe(0);
    // Reverse the order: the ongoing cycle already owns the last slot.
    expect(reserveInboundStorage(p, competing)).toMatchObject({
      ok: false,
      reason: 'capacity-exceeded',
    });
    p = advanceProduction(p, work.remainingUnits, work.remainingFraction, false);
    expect(p.production.outputBuffer[0]?.quantity).toBe(1);
    expect(totalQuantity(p, 'wood')).toBe(0);
    expect(totalQuantity(p, 'plank')).toBe(1);
    p = until(requestOutputTransfer(p, 'mill-1'), (x) =>
      x.production.carries.some((c) => c.direction === 'output'),
    );
    expect(p.economy.inboundReservations[0]?.destinationFacilityId).toBe('storage-1');
    p = until(p, (x) => storedQuantity(x, 'plank') === 1);
    expect(totalQuantity(p, 'plank')).toBe(1);
  });
  it('S08 releases blocked workers for planting and resumes original waits', () => {
    const base = stage();
    let s = withTrees(
      play(
        stage({
          residents: base.residents.slice(0, 2),
          initialFood: base.initialFood.slice(0, 2),
          initialLaborEligibility: base.initialLaborEligibility.slice(0, 2),
          facilityCatalog: base.facilityCatalog.map((f) =>
            f.kind === 'test-gather'
              ? { ...f, outputStore: { resourceId: 'wood', capacity: 1 } }
              : f,
          ),
          initialOutputBuffer: [{ facilityId: 'gather-1', resourceId: 'wood', quantity: 1 }],
          storageCatalog: base.storageCatalog.map((d) => ({ ...d, slotCapacityVolume: 3 })),
          initialStorage: [
            {
              facilityId: 'storage-1',
              slotId: 'storage-1:slot-1',
              resourceId: 'wood',
              quantity: 3,
            },
          ],
          treeCatalog: [{ ...PINE, woodQuantity: 3 }, FRUIT],
        }),
      ),
      [PINE_TREE],
    );
    s = accepted(registerPlot(s, { plotId: 'plot-1', x: 3, y: 2 }));
    s = untilMature(tick(accepted(sowCrop(s, { plotId: 'plot-1', cropId: 'grain' })), 1));
    s = until(accepted(fellTree(s, PINE_TREE.id)), (x) => x.economy.inboundWaits.length === 1);
    s = until(accepted(harvestCrop(s, 'plot-1')), (x) => x.economy.inboundWaits.length === 2);
    const waits = s.economy.inboundWaits;
    const labor = s.labor.facilities;
    s = accepted(plantTree(s, { x: 4, y: 8, speciesId: 'pine' }));
    s = until(s, (x) => {
      const owners = [...x.forestry.tasks, ...x.agriculture.tasks, ...x.production.tasks]
        .map((t) => t.residentId)
        .filter(Boolean);
      expect(new Set(owners).size).toBe(owners.length);
      return queryTrees(x).some((t) => t.x === 4 && t.y === 8);
    });
    expect(s.economy.inboundWaits).toEqual(waits);
    expect(s.labor.facilities).toEqual(labor);
    expect(s.forestry.carries).toEqual([]);
    expect(s.agriculture.carries).toEqual([]);
    expect(s.forestry.tasks.find((t) => t.id === waits[0]?.haulTaskId)?.residentId).toBeNull();
    expect(
      s.agriculture.tasks.find((t) => t.haulTaskId === waits[1]?.haulTaskId)?.residentId,
    ).toBeNull();
    const consume = (x: GameState, n: number) =>
      accepted(
        consumeStored(x, {
          facilityId: 'storage-1',
          slotId: 'storage-1:slot-1',
          resourceId: 'wood',
          quantity: n,
        }),
      );
    s = consume(s, 1);
    const moved = startStorageTransfer(s, 'resident-2', 'gather-1', 'wood');
    expect(moved).not.toBeNull();
    s = until(moved!, (x) => storedQuantity(x, 'wood') === 3);
    expect(s.economy.inboundWaits).toEqual(waits);
    s = until(consume(s, 3), (x) => x.economy.inboundReservations.length > 0);
    expect(s.economy.inboundReservations[0]?.haulTaskId).toBe(waits[0]?.haulTaskId);
    s = until(s, (x) => storedQuantity(x, 'wood') === 3);
    s = until(consume(s, 3), (x) => x.economy.inboundReservations.length > 0);
    expect(s.economy.inboundReservations[0]?.haulTaskId).toBe(waits[1]?.haulTaskId);
    s = until(s, (x) => storedQuantity(x, 'food') === 1);
    expect(s.economy.inboundWaits).toHaveLength(0);
  });
});
