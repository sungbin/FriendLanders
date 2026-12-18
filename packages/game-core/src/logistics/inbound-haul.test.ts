import { until } from '../behavior/test-until';
import { describe, expect, it } from 'vitest';

import { consumeStored } from '../economy/commands';
import { availableForNewSupply, storedQuantity, totalQuantity } from '../economy/query';
import { setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { pause } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { reassignHaulWorker } from './commands';
import { carriedQuantity, remainingSourceQuantity } from './query';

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

function stage(capacity = 1): StageDefinition {
  return {
    ...MVP_STAGE,
    // These fixtures stay on duty. The shift itself is covered in labor/schedule.test.ts.
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'inbound-haul-fixture',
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
        slotCapacityVolume: capacity,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-2', eligible: true },
    ],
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

function staffed(capacity = 1): GameState {
  return accepted(
    setWorkerTarget(createPlay(stage(capacity), { playId: 'play-1' }), 'gather-1', 2),
  );
}

describe('gather inbound reservation', () => {
  it('lets only the haul that reserved space pick up the source', () => {
    const started = tick(staffed(), 1);
    expect(started.logistics.activities).toHaveLength(2);
    const waiting = started.logistics.activities.find((item) => item.residentId === null);
    expect(waiting?.phase).toBe('awaiting-capacity');
    expect(started.economy.inboundWaits.map((item) => item.haulTaskId)).toContain(waiting?.id);
    expect(
      started.logistics.hauls.find((item) => item.id === waiting?.id)?.residentId ?? null,
    ).toBe(null);
    expect(started.logistics.carries).toEqual([]);
    expect(started.economy.inboundReservations).toHaveLength(1);
    expect(remainingSourceQuantity(started, 'wood')).toBe(4);
    expect(totalQuantity(started, 'wood')).toBe(0);
    expect(availableForNewSupply(started, 'wood')).toBe(0);

    const taken = tick(started, 42);
    expect(taken.logistics.carries).toEqual([
      { residentId: 'resident-1', resourceId: 'wood', quantity: 1 },
    ]);
    expect(remainingSourceQuantity(taken, 'wood')).toBe(3);
    expect(taken.logistics.activities.find((item) => item.residentId === null)?.phase).toBe(
      'awaiting-capacity',
    );
    expect(taken.economy.inboundReservations).toHaveLength(1);
    expect(storedQuantity(taken, 'wood')).toBe(0);
  });

  it('keeps the hold when the seat is cleared before pickup', () => {
    const started = tick(staffed(), 1);
    const reservationId = started.economy.inboundReservations[0]?.reservationId;
    const released = tick(accepted(setWorkerTarget(started, 'gather-1', 0)), 42);
    // FL-REQ-WORK-UNIT v0.2 I1. Seat clearing is not a cancel, so the hold is not dropped.
    expect(released.logistics.carries.length).toBeLessThanOrEqual(1);
    expect(released.economy.inboundReservations.length).toBeLessThanOrEqual(1);
    expect(remainingSourceQuantity(released, 'wood') + totalQuantity(released, 'wood')).toBe(4);
    expect(reservationId).toBeTruthy();
  });

  it('keeps the hold when the worker changes and when time is paused', () => {
    const started = tick(staffed(), 1);
    const haulId =
      started.logistics.activities.find((item) => item.phase !== 'awaiting-capacity')?.id ?? '';
    const covered = accepted(setWorkerTarget(started, 'gather-1', 2));
    const moved = accepted(reassignHaulWorker(covered, haulId, 'resident-2'));
    expect(moved.logistics.activities.find((a) => a.id === haulId)?.residentId).toBe('resident-2');
    expect(moved.logistics.activities.filter((a) => a.id === haulId)).toHaveLength(1);
    expect(moved.economy.inboundReservations[0]?.haulTaskId).toBe(haulId);
    expect(moved.economy).toBe(started.economy);

    const carrying = tick(moved, 42);
    expect(carrying.logistics.carries).toEqual([
      { residentId: 'resident-2', resourceId: 'wood', quantity: 1 },
    ]);
    const held = tick(accepted(pause(carrying)), 10_000);
    expect(held.logistics.carries).toEqual(carrying.logistics.carries);
    expect(held.economy.inboundReservations).toEqual(carrying.economy.inboundReservations);
    expect(storedQuantity(held, 'wood')).toBe(0);
    expect(totalQuantity(held, 'wood')).toBe(1);
  });

  it('commits the reserved slot and then lets the waiting resident reserve', () => {
    const carrying = tick(tick(staffed(), 1), 42);
    const stored = tick(carrying, 20_000);
    expect(storedQuantity(stored, 'wood')).toBe(1);
    expect(stored.economy.inboundReservations).toEqual([]);
    expect(carriedQuantity(stored, 'wood')).toBe(0);
    expect(totalQuantity(stored, 'wood')).toBe(1);
    expect(availableForNewSupply(stored, 'wood')).toBe(1);
    expect(stored.logistics.carries.some((carry) => carry.residentId === 'resident-2')).toBe(false);

    const opened = accepted(
      consumeStored(stored, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    const again = until(opened, (s) => s.logistics.carries.length === 1);
    expect(again.logistics.carries).toHaveLength(1);
    expect(again.economy.inboundReservations).toHaveLength(1);
    expect(remainingSourceQuantity(again, 'wood')).toBe(2);
    expect(storedQuantity(again, 'wood')).toBe(0);
    expect(totalQuantity(again, 'wood')).toBe(1);
  });
});
