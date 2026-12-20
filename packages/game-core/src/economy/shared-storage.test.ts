import { describe, expect, it } from 'vitest';

import { placeFacility } from '../construction/commands';
import { cancelTargets } from '../construction/cancel';
import { setWorkerTarget } from '../labor/commands';
import { checkLogisticsInvariants } from '../logistics/invariants';
import { recoverResidentLoads } from '../logistics/recover';
import { carriedQuantity } from '../logistics/query';
import { unclaimedStock } from '../logistics/supply';
import { requestOutputTransfer } from '../production/batch';
import { until } from '../behavior/test-until';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import {
  commitInboundStorage,
  consumeStored,
  inboundCapacity,
  releaseInboundStorageReservation,
  reserveInboundStorage,
  sharedAvailableVolume,
  sharedCapacityVolume,
  storeResource,
} from './commands';
import {
  availableForNewSupply,
  storageCapacityVolume,
  storedQuantity,
  totalQuantity,
} from './query';

const GOODS = ['wood', 'stone', 'plank', 'wheat', 'carrot', 'apple'] as const;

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

function sharedStage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'shared-storage-fixture',
    world: ground(),
    facilityCatalog: [
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-storage', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'storage-1', kind: 'storage', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-2', kind: 'storage', anchor: { x: 6, y: 0 }, rotation: 0 },
      { id: 'bin-1', kind: 'test-storage', anchor: { x: 0, y: 6 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 4 }],
    cityId: 'shared-city',
    resourceCatalog: GOODS.map((id) => ({ id, unitVolume: 1 })),
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 6,
        slotCapacityVolume: 40,
        sharedCapacityVolume: 240,
        allowedResourceIds: [...GOODS],
      },
      {
        facilityKind: 'test-storage',
        slotCount: 1,
        slotCapacityVolume: 4,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [],
    laborCatalog: [
      { facilityKind: 'test-gather', maxWorkers: 1 },
      { facilityKind: 'builders-workshop', maxWorkers: 1 },
    ],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [],
    foodCatalog: [{ resourceId: 'wheat', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    initialFood: [{ residentId: 'resident-1', hungryAt: 0, lastMealAt: 0 }],
    constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 1 }],
    ...overrides,
  };
}

function play(definition: StageDefinition = sharedStage()): GameState {
  return createPlay(definition, { playId: 'shared-1' });
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function fill(
  state: GameState,
  facilityId: string,
  slot: number,
  resourceId: string,
  quantity: number,
): GameState {
  return accepted(
    storeResource(state, {
      facilityId,
      slotId: `${facilityId}:slot-${slot}`,
      resourceId,
      quantity,
    }),
  );
}

describe('shared village warehouse capacity', () => {
  it('keeps MVP and independent slot warehouses on their own caps', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.storageCatalog[0]?.sharedCapacityVolume).toBeUndefined();
    expect(mvp.economy.storage[0]?.capacityVolume).toBeUndefined();
    expect(mvp.economy.storage[0]?.slots).toHaveLength(3);
    expect(mvp.economy.storage[0]?.slots.every((slot) => slot.capacityVolume === 40)).toBe(true);
    expect(storageCapacityVolume(mvp, 'storage-1')).toBe(120);

    const fixture = play();
    expect(fixture.economy.storage.find((item) => item.facilityId === 'bin-1')?.slots[0]).toMatchObject(
      { capacityVolume: 4 },
    );
    expect(sharedCapacityVolume(fixture, 'bin-1')).toBeNull();
    expect(
      storeResource(fixture, {
        facilityId: 'bin-1',
        slotId: 'bin-1:slot-1',
        resourceId: 'wood',
        quantity: 5,
      }).ok,
    ).toBe(false);
  });

  it('counts shared capacity once and lets one good fill the warehouse', () => {
    const start = play();
    expect(sharedCapacityVolume(start, 'storage-1')).toBe(240);
    expect(storageCapacityVolume(start, 'storage-1')).toBe(240);
    expect(storageCapacityVolume(start, 'storage-1')).not.toBe(1440);
    expect(start.economy.storage[0]?.slots).toHaveLength(6);

    const full = fill(start, 'storage-1', 1, 'wood', 240);
    expect(storedQuantity(full, 'wood')).toBe(240);
    expect(sharedAvailableVolume(full, 'storage-1')).toBe(0);
    expect(inboundCapacity(full, 'storage-1', 'storage-1:slot-1')?.availableIncomingVolume).toBe(0);
    expect(inboundCapacity(full, 'storage-1', 'storage-1:slot-2')?.availableIncomingVolume).toBe(0);
    expect(checkLogisticsInvariants(full)).toEqual([]);

    const overflow = storeResource(full, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.reason).toBe('capacity-exceeded');
    }

    const tooMany = storeResource(start, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 241,
    });
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) {
      expect(tooMany.reason).toBe('capacity-exceeded');
    }
  });

  it('stores six goods together without a per-item cap of 40', () => {
    let state = play();
    state = fill(state, 'storage-1', 1, 'wood', 50);
    state = fill(state, 'storage-1', 2, 'stone', 40);
    state = fill(state, 'storage-1', 3, 'plank', 40);
    state = fill(state, 'storage-1', 4, 'wheat', 40);
    state = fill(state, 'storage-1', 5, 'carrot', 5);
    state = fill(state, 'storage-1', 6, 'apple', 5);

    expect(storedQuantity(state, 'wood')).toBe(50);
    expect(storedQuantity(state, 'carrot')).toBe(5);
    expect(storedQuantity(state, 'wheat')).toBe(40);
    expect(sharedAvailableVolume(state, 'storage-1')).toBe(60);

    const mixed = fill(play(), 'storage-1', 5, 'carrot', 5);
    const both = fill(mixed, 'storage-1', 4, 'wheat', 5);
    expect(storedQuantity(both, 'carrot') + storedQuantity(both, 'wheat')).toBe(10);
    expect(sharedAvailableVolume(both, 'storage-1')).toBe(230);
  });

  it('lets only one haul take the last remaining unit and frees it on release', () => {
    const nearly = fill(play(), 'storage-1', 1, 'wood', 239);
    expect(sharedAvailableVolume(nearly, 'storage-1')).toBe(1);

    const first = reserveInboundStorage(nearly, {
      haulTaskId: 'haul-a',
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    const held = accepted(first);
    expect(sharedAvailableVolume(held, 'storage-1')).toBe(0);
    expect(storedQuantity(held, 'wood')).toBe(239);

    const second = reserveInboundStorage(held, {
      haulTaskId: 'haul-b',
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-2',
      resourceId: 'stone',
      quantity: 1,
    });
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.reason).toBe('capacity-exceeded');
      expect(second.state).toBe(held);
    }

    const released = accepted(releaseInboundStorageReservation(held, 'inbound-haul-a'));
    expect(sharedAvailableVolume(released, 'storage-1')).toBe(1);
    const retry = accepted(
      reserveInboundStorage(released, {
        haulTaskId: 'haul-b',
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-2',
        resourceId: 'stone',
        quantity: 1,
      }),
    );
    expect(retry.economy.inboundReservations).toHaveLength(1);
  });

  it('reopens shared space after a partial withdrawal and stores again', () => {
    const full = fill(play(), 'storage-1', 1, 'wood', 240);
    const partial = accepted(
      consumeStored(full, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 10,
      }),
    );
    expect(storedQuantity(partial, 'wood')).toBe(230);
    expect(sharedAvailableVolume(partial, 'storage-1')).toBe(10);

    const restocked = fill(partial, 'storage-1', 1, 'wood', 10);
    expect(storedQuantity(restocked, 'wood')).toBe(240);
    expect(totalQuantity(restocked, 'wood')).toBe(240);
    expect(
      storeResource(restocked, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }).ok,
    ).toBe(false);
  });

  it('keeps inbound holds from changing stored quantity and isolates warehouses', () => {
    const start = fill(play(), 'storage-1', 1, 'wood', 10);
    const held = accepted(
      reserveInboundStorage(start, {
        haulTaskId: 'haul-1',
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 5,
      }),
    );
    expect(storedQuantity(held, 'wood')).toBe(10);
    expect(availableForNewSupply(held, 'wood')).toBe(10);
    expect(sharedAvailableVolume(held, 'storage-1')).toBe(225);
    expect(sharedAvailableVolume(held, 'storage-2')).toBe(240);

    const other = fill(held, 'storage-2', 1, 'wood', 240);
    expect(storedQuantity(other, 'wood')).toBe(250);
    expect(sharedAvailableVolume(other, 'storage-1')).toBe(225);
    expect(sharedAvailableVolume(other, 'storage-2')).toBe(0);

    const committed = accepted(
      commitInboundStorage(held, {
        reservationId: 'inbound-haul-1',
        haulTaskId: 'haul-1',
        quantity: 5,
      }),
    );
    expect(storedQuantity(committed, 'wood')).toBe(15);
    expect(committed.economy.inboundReservations).toEqual([]);
  });

  it('preserves quantity through gather store, recovery, and a meal', () => {
    const sourced = play(
      sharedStage({
        initialFacilities: [
          { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
          { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
        ],
        initialSources: [
          { id: 'timber-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 2 },
        ],
        initialStorage: [
          {
            facilityId: 'storage-1',
            slotId: 'storage-1:slot-4',
            resourceId: 'wheat',
            quantity: 3,
          },
        ],
      }),
    );
    const staffed = accepted(setWorkerTarget(sourced, 'gather-1', 1));
    const before = totalQuantity(staffed, 'wood');
    const stored = until(staffed, (state) => storedQuantity(state, 'wood') === 2);
    expect(carriedQuantity(stored, 'wood')).toBe(0);
    expect(totalQuantity(stored, 'wood')).toBe(before + 2);

    const carrying = until(
      accepted(setWorkerTarget(play(sharedStage({
        initialFacilities: [
          { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
          { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
        ],
        initialSources: [
          { id: 'timber-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 1 },
        ],
      })), 'gather-1', 1)),
      (state) => carriedQuantity(state, 'wood') === 1,
    );
    expect(carrying.economy.inboundReservations).toHaveLength(1);
    const recovered = recoverResidentLoads(carrying, 'resident-1');
    expect(carriedQuantity(recovered, 'wood')).toBe(0);
    expect(recovered.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: 'wood', quantity: 1 }),
    ]);
    expect(recovered.economy.inboundReservations).toEqual([]);
    expect(sharedAvailableVolume(recovered, 'storage-1')).toBe(240);
    expect(totalQuantity(recovered, 'wood')).toBe(1);
    expect(storedQuantity(recovered, 'wood')).toBe(0);

    const mealStart = play(
      sharedStage({
        initialStorage: [
          {
            facilityId: 'storage-1',
            slotId: 'storage-1:slot-4',
            resourceId: 'wheat',
            quantity: 3,
          },
        ],
      }),
    );
    const eaten = until(mealStart, (state) => storedQuantity(state, 'wheat') === 2, 50);
    expect(totalQuantity(eaten, 'wheat')).toBe(2);
  });

  it('supplies construction from the shared warehouse without duplicating the haul', () => {
    const start = play(
      sharedStage({
        initialFacilities: [
          { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
          { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
        ],
        initialStorage: [
          {
            facilityId: 'storage-1',
            slotId: 'storage-1:slot-1',
            resourceId: 'wood',
            quantity: 4,
          },
        ],
      }),
    );
    const staffed = accepted(setWorkerTarget(start, 'workshop-1', 1));
    const placed = accepted(
      placeFacility(staffed, { kind: 'test-build', anchor: { x: 6, y: 6 }, rotation: 0 }),
    );
    const outbound = until(placed, (state) =>
      state.constructionProgress.tasks.some((task) => task.phase === 'to-storage'),
    );
    expect(storedQuantity(outbound, 'wood')).toBe(4);
    expect(unclaimedStock(outbound, 'storage-1', 'wood')).toBe(3);
    expect(totalQuantity(outbound, 'wood')).toBe(4);

    const picked = until(outbound, (state) => state.constructionProgress.carries.length === 1);
    expect(picked.constructionProgress.carries).toHaveLength(1);
    expect(storedQuantity(picked, 'wood')).toBe(3);
    expect(totalQuantity(picked, 'wood')).toBe(4);
    expect(availableForNewSupply(picked, 'wood')).toBe(3);

    const delivered = until(picked, (state) => state.constructionProgress.siteStock.length > 0);
    expect(delivered.constructionProgress.carries).toEqual([]);
    expect(totalQuantity(delivered, 'wood')).toBe(4);
    expect(storedQuantity(delivered, 'wood')).toBe(3);
  });

  it('refuses to demolish a stocked shared warehouse and keeps its quantity', () => {
    const stocked = fill(play(), 'storage-1', 1, 'wood', 12);
    expect(cancelTargets(stocked, [{ type: 'facility', id: 'storage-1', x: 0, y: 0 }])).toBeNull();
    expect(storedQuantity(stocked, 'wood')).toBe(12);

    const empty = play();
    const removed = cancelTargets(empty, [{ type: 'facility', id: 'storage-2', x: 6, y: 0 }]);
    expect(removed).not.toBeNull();
    expect(removed?.constructionProgress.demolitions).toEqual([
      expect.objectContaining({ targetType: 'facility', targetId: 'storage-2' }),
    ]);
    expect(storageCapacityVolume(removed!, 'storage-1')).toBe(240);
    expect(storageCapacityVolume(removed!, 'storage-2')).toBe(240);
  });

  it('stores mill output in the shared warehouse once', () => {
    const millStage = {
      facilityCatalog: [
        { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
        { kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
        { id: 'mill-1', kind: 'test-mill', anchor: { x: 0, y: 0 }, rotation: 0 },
      ],
      laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 1 }],
      productionCatalog: [
        {
          facilityKind: 'test-mill',
          jobId: 'dev-saw',
          inputs: [{ resourceId: 'wood', quantity: 1 }],
          outputs: [{ resourceId: 'plank', quantity: 1 }],
          outputCapacity: 1,
        },
      ],
    };
    const plankHeld = (state: GameState) =>
      storedQuantity(state, 'plank') +
      state.production.outputBuffer
        .filter((item) => item.resourceId === 'plank')
        .reduce((sum, item) => sum + item.quantity, 0) +
      state.production.carries
        .filter((carry) => carry.resourceId === 'plank')
        .reduce((sum, carry) => sum + carry.quantity, 0);

    const start = play(
      sharedStage({
        ...millStage,
        initialStorage: [
          {
            facilityId: 'storage-1',
            slotId: 'storage-1:slot-1',
            resourceId: 'wood',
            quantity: 1,
          },
        ],
      }),
    );
    const staffed = accepted(setWorkerTarget(start, 'mill-1', 1));
    const buffered = until(staffed, (state) =>
      state.production.outputBuffer.some(
        (item) => item.facilityId === 'mill-1' && item.resourceId === 'plank' && item.quantity === 1,
      ),
    );
    expect(totalQuantity(buffered, 'plank')).toBe(1);
    expect(storedQuantity(buffered, 'plank')).toBe(0);

    const carried = until(requestOutputTransfer(buffered, 'mill-1'), (state) =>
      state.production.carries.some((carry) => carry.direction === 'output'),
    );
    expect(carried.economy.inboundReservations).toEqual([
      expect.objectContaining({
        destinationFacilityId: 'storage-1',
        resourceId: 'plank',
        quantity: 1,
      }),
    ]);
    expect(plankHeld(carried)).toBe(totalQuantity(carried, 'plank'));

    const stored = until(carried, (state) => storedQuantity(state, 'plank') === 1);
    expect(storedQuantity(stored, 'plank')).toBe(1);
    expect(totalQuantity(stored, 'plank')).toBe(1);
    expect(plankHeld(stored)).toBe(1);
    expect(stored.economy.inboundReservations.some((item) => item.resourceId === 'plank')).toBe(
      false,
    );
    expect(checkLogisticsInvariants(stored)).toEqual([]);

    const directStart = play(
      sharedStage({
        ...millStage,
        initialStorage: [
          {
            facilityId: 'storage-1',
            slotId: 'storage-1:slot-1',
            resourceId: 'wood',
            quantity: 1,
          },
        ],
        initialOutputBuffer: [{ facilityId: 'mill-1', resourceId: 'plank', quantity: 1 }],
      }),
    );
    const directStaffed = accepted(setWorkerTarget(directStart, 'mill-1', 1));
    const reserved = until(directStaffed, (state) =>
      state.economy.inboundReservations.some(
        (item) => item.destinationFacilityId === 'storage-1' && item.resourceId === 'plank',
      ),
    );
    expect(reserved.economy.inboundReservations).toEqual([
      expect.objectContaining({
        destinationFacilityId: 'storage-1',
        resourceId: 'plank',
        quantity: 1,
      }),
    ]);
    expect(reserved.production.work[0]?.trips).toHaveLength(1);
    const deposited = until(reserved, (state) => storedQuantity(state, 'plank') === 1);
    expect(totalQuantity(deposited, 'plank')).toBe(2);
    expect(plankHeld(deposited)).toBe(2);
    expect(deposited.economy.inboundReservations.some((item) => item.resourceId === 'plank')).toBe(
      false,
    );
    expect(checkLogisticsInvariants(deposited)).toEqual([]);
  });

  it('round-trips shared capacity through JSON state', () => {
    const start = fill(play(), 'storage-1', 1, 'wood', 41);
    const raw = JSON.parse(JSON.stringify(start.economy)) as GameState['economy'];
    const restored: GameState = { ...start, economy: raw };
    expect(restored.economy.storage[0]?.capacityVolume).toBe(240);
    expect(storedQuantity(restored, 'wood')).toBe(41);
    expect(sharedAvailableVolume(restored, 'storage-1')).toBe(199);
    const advanced = advance(restored, 1);
    expect(advanced.ok).toBe(true);
  });
});
