import { describe, expect, it } from 'vitest';

import { consumeStored, inboundCapacity } from '../economy/commands';
import { storedQuantity, totalQuantity } from '../economy/query';
import { setLaborEligibility, setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { pause, resume } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { reassignHaulWorker } from './commands';
import { remainingSourceQuantity } from './query';

function world(): WorldDefinition {
  const width = 10;
  const height = 10;
  return {
    width,
    height,
    cellSize: 1,
    terrain: Array.from({ length: width * height }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function stage(): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'inbound-scenario-fixture',
    world: world(),
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-1', x: 4, y: 3 },
      { id: 'resident-2', x: 3, y: 4 },
    ],
    resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 1,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    heroCatalog: [],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-2', eligible: true },
    ],
    initialAcquiredHeroes: [],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 4 }],
  };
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

function staffed(): GameState {
  return accepted(setWorkerTarget(createPlay(stage(), { playId: 'play-1' }), 'gather-1', 2));
}

function slotHolds(state: GameState): { stored: number; reserved: number; open: number } {
  const capacity = inboundCapacity(state, 'storage-1', 'storage-1:slot-1');

  if (capacity === null) {
    throw new Error('missing slot');
  }

  expect(capacity.storedVolume + capacity.reservedIncomingVolume).toBeLessThanOrEqual(1);
  return {
    stored: capacity.storedVolume,
    reserved: capacity.reservedIncomingVolume,
    open: capacity.availableIncomingVolume,
  };
}

describe('inbound storage scenarios', () => {
  it('TC-S01 gives the only slot to one resident and leaves the other at the source', () => {
    const reserved = tick(staffed(), 1);
    expect(reserved.logistics.activities.map((item) => item.residentId)).toEqual(['resident-1']);
    expect(reserved.logistics.carries).toEqual([]);
    expect(reserved.economy.inboundReservations).toHaveLength(1);
    expect(reserved.economy.inboundReservations[0]?.haulTaskId).toBe(
      reserved.logistics.activities[0]?.id,
    );
    expect(remainingSourceQuantity(reserved, 'wood')).toBe(4);
    expect(slotHolds(reserved)).toEqual({ stored: 0, reserved: 1, open: 0 });

    const carrying = tick(reserved, 42);
    expect(carrying.logistics.carries).toEqual([
      { residentId: 'resident-1', resourceId: 'wood', quantity: 1 },
    ]);
    expect(remainingSourceQuantity(carrying, 'wood')).toBe(3);
    expect(carrying.economy.inboundReservations).toHaveLength(1);
    expect(totalQuantity(carrying, 'wood')).toBe(1);
    expect(storedQuantity(carrying, 'wood')).toBe(0);

    const stored = tick(carrying, 20_000);
    expect(stored.logistics.carries).toEqual([]);
    expect(stored.economy.inboundReservations).toEqual([]);
    expect(storedQuantity(stored, 'wood')).toBe(1);
    expect(totalQuantity(stored, 'wood')).toBe(1);
    expect(slotHolds(stored)).toEqual({ stored: 1, reserved: 0, open: 0 });
    expect(stored.logistics.carries.some((carry) => carry.residentId === 'resident-2')).toBe(false);
  });

  it('TC-S02 keeps the waiting resident unloaded when the earlier resident is also free', () => {
    const stored = tick(tick(tick(staffed(), 1), 42), 20_000);
    expect(storedQuantity(stored, 'wood')).toBe(1);
    expect(stored.logistics.carries).toEqual([]);

    const opened = accepted(
      consumeStored(stored, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    expect(remainingSourceQuantity(opened, 'wood')).toBe(3);
    expect(opened.logistics.carries).toEqual([]);

    const again = tick(tick(tick(opened, 1), 20_000), 42);
    expect(again.logistics.carries).toEqual([
      { residentId: 'resident-1', resourceId: 'wood', quantity: 1 },
    ]);
    expect(again.economy.inboundReservations).toHaveLength(1);
    expect(again.economy.inboundReservations[0]?.haulTaskId).toBe(
      again.logistics.activities[0]?.id,
    );
    expect(remainingSourceQuantity(again, 'wood')).toBe(2);
    expect(storedQuantity(again, 'wood')).toBe(0);
    expect(totalQuantity(again, 'wood')).toBe(1);
    expect(slotHolds(again).stored + slotHolds(again).reserved).toBeLessThanOrEqual(1);
  });

  it('TC-S03 keeps the haul reservation across pause, worker change, and delivery', () => {
    const carrying = tick(tick(staffed(), 1), 42);
    const haulId = carrying.logistics.activities[0]?.id ?? '';
    const held = tick(accepted(pause(carrying)), 10_000);
    expect(held.logistics.carries).toEqual(carrying.logistics.carries);
    expect(held.economy.inboundReservations).toEqual(carrying.economy.inboundReservations);
    expect(storedQuantity(held, 'wood')).toBe(0);

    const moved = accepted(reassignHaulWorker(held, haulId, 'resident-2'));
    expect(moved.economy).toBe(held.economy);
    expect(moved.logistics.activities[0]?.id).toBe(haulId);
    expect(moved.logistics.activities[0]?.residentId).toBe('resident-2');
    expect(moved.logistics.carries).toEqual([
      { residentId: 'resident-2', resourceId: 'wood', quantity: 1 },
    ]);
    expect(moved.economy.inboundReservations[0]?.haulTaskId).toBe(haulId);

    const walking = tick(accepted(resume(moved)), 1);
    expect(walking.economy.inboundReservations).toEqual(moved.economy.inboundReservations);
    expect(walking.logistics.carries).toEqual(moved.logistics.carries);
    const delivered = tick(walking, 20_000);
    expect(storedQuantity(delivered, 'wood')).toBe(1);
    expect(totalQuantity(delivered, 'wood')).toBe(1);
    expect(delivered.economy.inboundReservations).toEqual([]);
    expect(delivered.logistics.carries).toEqual([]);
  });

  it('TC-S04 releases a reservation cancelled before pickup and keeps goods when deposit fails', () => {
    const reserved = tick(staffed(), 1);
    const cleared = tick(accepted(setWorkerTarget(reserved, 'gather-1', 0)), 42);
    expect(cleared.economy.inboundReservations).toEqual([]);
    expect(cleared.logistics.carries).toEqual([]);
    expect(remainingSourceQuantity(cleared, 'wood')).toBe(4);

    const onlySecond = accepted(setLaborEligibility(cleared, 'resident-1', false));
    const reservedBySecond = tick(accepted(setWorkerTarget(onlySecond, 'gather-1', 1)), 1);
    expect(reservedBySecond.logistics.activities[0]?.residentId).toBe('resident-2');
    expect(reservedBySecond.economy.inboundReservations).toHaveLength(1);
    expect(remainingSourceQuantity(reservedBySecond, 'wood')).toBe(4);

    const carrying = tick(reservedBySecond, 42);
    expect(carrying.logistics.carries).toEqual([
      { residentId: 'resident-2', resourceId: 'wood', quantity: 1 },
    ]);
    const broken: GameState = {
      ...carrying,
      logistics: {
        ...carrying.logistics,
        carries: carrying.logistics.carries.map((carry) => ({ ...carry, quantity: 2 })),
      },
    };
    const failed = tick(broken, 20_000);
    expect(storedQuantity(failed, 'wood')).toBe(0);
    expect(failed.economy.inboundReservations).toEqual(carrying.economy.inboundReservations);
    expect(failed.logistics.carries).toEqual([
      { residentId: 'resident-2', resourceId: 'wood', quantity: 2 },
    ]);
    expect(failed.economy.inboundReservations[0]?.haulTaskId).toBe(
      carrying.logistics.activities[0]?.id,
    );
  });
});
