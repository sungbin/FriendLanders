import { until } from '../behavior/test-until';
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
    // These fixtures stay on duty. The shift itself is covered in labor/schedule.test.ts.
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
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
    expect(reserved.logistics.activities.map((item) => item.residentId).sort()).toEqual([
      null,
      'resident-1',
    ]);
    expect(reserved.logistics.activities.find((item) => item.residentId === null)?.phase).toBe(
      'awaiting-capacity',
    );
    expect(reserved.logistics.carries).toEqual([]);
    expect(reserved.economy.inboundReservations).toHaveLength(1);
    expect(reserved.economy.inboundReservations[0]?.haulTaskId).toBe(
      reserved.logistics.activities.find((a) => a.residentId === 'resident-1')?.id,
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

    const waitingHaulId = opened.economy.inboundWaits[0]?.haulTaskId ?? '';
    const again = until(opened, (s) => s.logistics.carries.length === 1);
    expect(again.logistics.carries).toHaveLength(1);
    expect(again.logistics.carries[0]?.resourceId).toBe('wood');
    expect(again.logistics.carries[0]?.quantity).toBe(1);
    const laterHaul = again.logistics.activities.find((item) => item.phase === 'awaiting-capacity');
    expect(laterHaul?.residentId).toBeNull();
    expect(again.economy.inboundWaits.map((item) => item.haulTaskId)).toEqual([laterHaul?.id]);
    expect(again.economy.inboundReservations[0]?.haulTaskId).toBe(waitingHaulId);
    expect(again.economy.inboundReservations[0]?.haulTaskId).not.toBe(laterHaul?.id);
    expect(again.economy.inboundReservations).toHaveLength(1);
    expect(
      again.logistics.activities.find(
        (item) => item.id === again.economy.inboundReservations[0]?.haulTaskId,
      )?.residentId,
    ).toBe(again.logistics.carries[0]?.residentId);
    expect(remainingSourceQuantity(again, 'wood')).toBe(2);
    expect(storedQuantity(again, 'wood')).toBe(0);
    expect(totalQuantity(again, 'wood')).toBe(1);
    expect(slotHolds(again).stored + slotHolds(again).reserved).toBeLessThanOrEqual(1);
  });

  it('TC-S03 keeps the haul reservation across pause, worker change, and delivery', () => {
    const carrying = tick(
      tick(accepted(setWorkerTarget(createPlay(stage(), { playId: 'play-1' }), 'gather-1', 1)), 1),
      42,
    );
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

  it('TC-S04 keeps an open haul when the seat is cleared and keeps goods when deposit fails', () => {
    const reserved = tick(staffed(), 1);
    const kept = tick(accepted(setWorkerTarget(reserved, 'gather-1', 0)), 42);
    // FL-REQ-WORK-UNIT v0.2 I1. This is a seat change, not a user cancel.
    expect(kept.logistics.carries.length + kept.economy.inboundReservations.length).toBeGreaterThan(
      0,
    );
    expect(remainingSourceQuantity(kept, 'wood') + totalQuantity(kept, 'wood')).toBe(4);

    const onlySecond = accepted(
      setWorkerTarget(
        accepted(
          setLaborEligibility(createPlay(stage(), { playId: 'play-2' }), 'resident-1', false),
        ),
        'gather-1',
        1,
      ),
    );
    const reservedBySecond = tick(onlySecond, 1);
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

  it('TC-S05 keeps the first wait ahead of later hauls across pause and worker change', () => {
    const definition = stage();
    const residents = [
      { id: 'resident-1', x: 4, y: 3 },
      { id: 'resident-2', x: 3, y: 4 },
      { id: 'resident-3', x: 5, y: 4 },
      { id: 'resident-4', x: 2, y: 4 },
    ];
    const crowded = accepted(
      setWorkerTarget(
        createPlay(
          {
            ...definition,
            residents,
            initialLaborEligibility: residents.map((resident) => ({
              residentId: resident.id,
              eligible: true,
            })),
            laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 4 }],
          },
          { playId: 'play-1' },
        ),
        'gather-1',
        3,
      ),
    );
    const queued = tick(crowded, 1);
    const sequences = [...queued.economy.inboundWaits].sort(
      (left, right) => left.waitingSequence - right.waitingSequence,
    );
    expect(sequences.map((item) => item.waitingSequence)).toEqual([1, 2]);
    const firstWait = sequences[0]?.haulTaskId ?? '';
    const secondWait = sequences[1]?.haulTaskId ?? '';
    expect(
      queued.logistics.activities.find((item) => item.id === firstWait)?.residentId,
    ).toBeNull();

    const paused = tick(accepted(pause(queued)), 10_000);
    expect(paused.economy.inboundWaits).toEqual(queued.economy.inboundWaits);
    const moved = accepted(reassignHaulWorker(accepted(resume(paused)), firstWait, 'resident-3'));
    expect(moved.economy.inboundWaits).toEqual(queued.economy.inboundWaits);
    expect(moved.logistics.activities.find((item) => item.id === firstWait)?.residentId).toBe(
      'resident-3',
    );
    expect(
      moved.logistics.activities.find((item) => item.id === secondWait)?.residentId,
    ).toBeNull();

    const stored = tick(tick(moved, 42), 20_000);
    expect(storedQuantity(stored, 'wood')).toBe(1);
    expect(stored.economy.inboundWaits.map((item) => item.haulTaskId)).toContain(firstWait);
    expect(stored.economy.inboundWaits.map((item) => item.haulTaskId)).toContain(secondWait);
    const opened = accepted(
      consumeStored(stored, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    const granted = tick(opened, 1);
    expect(granted.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([firstWait]);
    expect(granted.economy.inboundWaits.map((item) => item.haulTaskId)).toContain(secondWait);
    expect(granted.economy.inboundWaits.some((item) => item.haulTaskId === firstWait)).toBe(false);
    expect(
      granted.logistics.activities.find((item) => item.id === firstWait)?.residentId ?? null,
    ).not.toBeNull();

    const cancelled = tick(accepted(setLaborEligibility(granted, 'resident-2', false)), 1);
    expect(cancelled.economy.inboundWaits.some((item) => item.haulTaskId === secondWait)).toBe(
      true,
    );
    expect(cancelled.economy.inboundReservations.map((item) => item.haulTaskId)).toEqual([
      firstWait,
    ]);
  });
});
