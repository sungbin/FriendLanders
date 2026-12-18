import { UNITS_PER_MILLISECOND } from '../time/scale';
import { until } from '../behavior/test-until';
import { describe, expect, it } from 'vitest';

import { consumeStored, storeResource } from '../economy/commands';
import { availableForNewSupply, storedQuantity, totalQuantity } from '../economy/query';
import { removeFacilityLabor, setWorkerTarget } from '../labor/commands';
import { queryFacilityLabor, queryLaborQueue } from '../labor/query';
import { advance } from '../time/advance';
import { pause, setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { gatherDurationUnits } from './advance-haul';
import { carriedQuantity, remainingSourceQuantity } from './query';

function world(blocked: readonly { x: number; y: number }[] = []): WorldDefinition {
  const width = 10;
  const height = 10;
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
    stageId: 'gather-fixture',
    world: world(),
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 3 }],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 2,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood', 'food'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 3 }],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function staffed(definition: StageDefinition = stage()): GameState {
  return accepted(setWorkerTarget(play(definition), 'gather-1', 1));
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

describe('gather stock locations', () => {
  it('keeps unharvested sources out of city holdings until a resident is carrying them', () => {
    const state = staffed();
    expect(remainingSourceQuantity(state, 'wood')).toBe(3);
    expect(totalQuantity(state, 'wood')).toBe(0);
    expect(storedQuantity(state, 'wood')).toBe(0);
    expect(availableForNewSupply(state, 'wood')).toBe(0);
    expect(state.stage.gatheringCatalog).toEqual([
      { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
    ]);

    const gathering = tick(state, 1);
    expect(gathering.logistics.activities[0]?.phase).toBe('gathering');
    expect(totalQuantity(gathering, 'wood')).toBe(0);
    expect(remainingSourceQuantity(gathering, 'wood')).toBe(3);

    const carried = tick(gathering, 42);
    expect(carriedQuantity(carried, 'wood')).toBe(1);
    expect(remainingSourceQuantity(carried, 'wood')).toBe(2);
    expect(storedQuantity(carried, 'wood')).toBe(0);
    expect(totalQuantity(carried, 'wood')).toBe(1);
    expect(availableForNewSupply(carried, 'wood')).toBe(0);

    const stored = until(carried, (s) => storedQuantity(s, 'wood') === 1);
    expect(carriedQuantity(stored, 'wood')).toBe(0);
    expect(storedQuantity(stored, 'wood')).toBe(1);
    expect(totalQuantity(stored, 'wood')).toBe(1);
    expect(availableForNewSupply(stored, 'wood')).toBe(1);
    expect(remainingSourceQuantity(stored, 'wood')).toBe(2);
    expect(queryFacilityLabor(stored, 'gather-1')).toMatchObject({
      generalTarget: 1,
      generalAssignedIds: ['resident-1'],
    });
  });

  it('reuses the slot that already holds the resource', () => {
    const seeded = accepted(
      storeResource(staffed(), {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'food',
        quantity: 1,
      }),
    );
    const wooded = accepted(
      storeResource(seeded, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-2',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    const delivered = until(wooded, (s) => storedQuantity(s, 'wood') === 2);
    const slots = delivered.economy.storage[0]?.slots;
    expect(slots?.[0]).toMatchObject({ resourceId: 'food', quantity: 1 });
    expect(slots?.[1]).toMatchObject({ resourceId: 'wood', quantity: 2 });
    expect(totalQuantity(delivered, 'wood')).toBe(2);
  });

  it('does not gather an unspecified source or a kind outside the facility definition', () => {
    const state = staffed(
      stage({
        gatheringCatalog: [
          { facilityKind: 'test-gather', resourceId: 'food', naturalKind: 'fruit' },
        ],
        initialSources: [
          { id: 'tree-1', x: 4, y: 4, kind: 'fruit', resourceId: 'food', quantity: 1 },
          { id: 'plain', x: 1, y: 1, kind: 'unspecified', resourceId: 'wood', quantity: 5 },
          { id: 'timber', x: 8, y: 1, kind: 'timber', resourceId: 'wood', quantity: 4 },
        ],
      }),
    );
    const carried = tick(tick(state, 1), 42);
    expect(carriedQuantity(carried, 'food')).toBe(1);
    expect(totalQuantity(carried, 'food')).toBe(1);
    expect(remainingSourceQuantity(carried, 'wood')).toBe(9);
    expect(totalQuantity(carried, 'wood')).toBe(0);
  });

  it('leaves the MVP city without gather content', () => {
    const state = play(MVP_STAGE);
    expect(state.stage.gatheringCatalog).toEqual([]);
    expect(state.logistics.sources).toEqual([]);
    expect(totalQuantity(state, 'wood')).toBe(24);
  });
});

describe('gather labor and movement', () => {
  it('lets an assigned resident gather at the same pace and skips residents who are not assigned', () => {
    const definition = stage({
      residents: [
        { id: 'hero-1', x: 4, y: 3 },
        { id: 'resident-1', x: 1, y: 1 },
      ],
      initialLaborEligibility: [{ residentId: 'hero-1', eligible: true }],
    });
    const idle = play(definition);
    expect(tick(idle, 1).logistics.activities).toEqual([]);

    const assigned = accepted(setWorkerTarget(idle, 'gather-1', 1));
    const started = tick(assigned, 1);
    const heroActivity = started.logistics.activities.find((item) => item.residentId === 'hero-1');
    expect(heroActivity?.phase).toBe('gathering');
    expect(heroActivity?.laborFacilityId).toBe('gather-1');
    expect(started.logistics.activities.some((item) => item.residentId === 'resident-1')).toBe(
      false,
    );

    const general = tick(tick(staffed(), 1), 20);
    const heroic = tick(started, 20);
    expect(heroic.logistics.activities[0]?.remainingUnits).toBe(
      general.logistics.activities[0]?.remainingUnits,
    );
    expect(queryFacilityLabor(heroic, 'gather-1')?.generalAssignedIds).toEqual(['hero-1']);
  });

  it('keeps an open gather after the seat is cleared and still delivers a load already picked up', () => {
    const started = tick(staffed(), 1);
    const released = accepted(setWorkerTarget(started, 'gather-1', 0));
    const continued = tick(released, 42);
    // FL-REQ-WORK-UNIT v0.2 I1. The open unit keeps its execution right.
    expect(queryFacilityLabor(continued, 'gather-1')?.generalAssignedIds).toEqual([]);
    expect(remainingSourceQuantity(continued, 'wood') + totalQuantity(continued, 'wood')).toBe(3);
    expect(continued.logistics.carries.length).toBeLessThanOrEqual(1);

    const walking = tick(staffed(stage({ residents: [{ id: 'resident-1', x: 0, y: 0 }] })), 1);
    expect(walking.logistics.activities[0]?.phase).toBe('to-source');
    expect(walking.logistics.activities[0]?.approach).toEqual({ x: 3, y: 4 });
    expect(walking.logistics.activities[0]?.approach).not.toEqual({ x: 4, y: 4 });
    const stopped = tick(accepted(setWorkerTarget(walking, 'gather-1', 0)), 5_000);
    expect(queryFacilityLabor(stopped, 'gather-1')?.generalAssignedIds).toEqual([]);
    expect(remainingSourceQuantity(stopped, 'wood') + totalQuantity(stopped, 'wood')).toBe(3);
    expect(stopped.logistics.carries.length).toBeLessThanOrEqual(1);

    const carrying = tick(tick(staffed(), 1), 42);
    expect(carrying.logistics.carries).toEqual([
      { residentId: 'resident-1', resourceId: 'wood', quantity: 1 },
    ]);
    expect(queryFacilityLabor(carrying, 'gather-1')?.generalTarget).toBe(1);
    const unstaffed = accepted(setWorkerTarget(carrying, 'gather-1', 0));
    const delivered = tick(unstaffed, 20_000);
    expect(storedQuantity(delivered, 'wood')).toBe(1);
    expect(totalQuantity(delivered, 'wood')).toBe(1);
    expect(delivered.logistics.carries).toEqual([]);
    expect(queryFacilityLabor(delivered, 'gather-1')?.generalAssignedIds).toEqual([]);
  });

  it('keeps a carried load when the labor facility is removed', () => {
    const carrying = tick(tick(staffed(), 1), 42);
    const removed = removeFacilityLabor(carrying, 'gather-1');
    expect(removed.logistics.carries).toEqual(carrying.logistics.carries);
    const delivered = tick(removed, 20_000);
    expect(storedQuantity(delivered, 'wood')).toBe(1);
    expect(queryFacilityLabor(delivered, 'gather-1')).toBeNull();
  });

  it('does not pick up when storage is full and resumes after space returns', () => {
    const tight = stage({
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['wood'],
        },
      ],
    });
    const filled = accepted(
      storeResource(staffed(tight), {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    const waiting = tick(tick(filled, 1), 42);
    expect(waiting.logistics.activities.map((item) => item.phase)).toEqual(['awaiting-capacity']);
    expect(waiting.logistics.carries).toEqual([]);
    expect(waiting.economy.inboundReservations).toEqual([]);
    expect(waiting.economy.inboundWaits).toHaveLength(1);
    expect(remainingSourceQuantity(waiting, 'wood')).toBe(3);
    expect(storedQuantity(waiting, 'wood')).toBe(1);
    expect(totalQuantity(waiting, 'wood')).toBe(1);

    const opened = accepted(
      consumeStored(waiting, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    const resumed = tick(tick(tick(opened, 1), 42), 20_000);
    expect(storedQuantity(resumed, 'wood')).toBe(1);
    expect(carriedQuantity(resumed, 'wood')).toBe(0);
    expect(totalQuantity(resumed, 'wood')).toBe(1);
    expect(remainingSourceQuantity(resumed, 'wood')).toBe(2);
  });

  it('keeps the reserved slot for the haul when another store tries to use it', () => {
    const definition = stage({
      initialFacilities: [
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
        { id: 'storage-near', kind: 'storage', anchor: { x: 4, y: 7 }, rotation: 0 },
        { id: 'storage-far', kind: 'storage', anchor: { x: 8, y: 8 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['wood'],
        },
      ],
    });
    const carrying = tick(tick(staffed(definition), 1), 42);
    expect(carrying.logistics.activities[0]).toMatchObject({
      phase: 'to-storage',
      storageId: 'storage-near',
    });
    const approach = carrying.logistics.activities[0]?.approach;
    const near = carrying.construction.facilities.find(
      (facility) => facility.id === 'storage-near',
    );
    expect(near?.cells.some((cell) => cell.x === approach?.x && cell.y === approach?.y)).toBe(
      false,
    );
    expect(carrying.economy.inboundReservations).toMatchObject([
      { destinationFacilityId: 'storage-near', resourceId: 'wood', quantity: 1 },
    ]);

    const blocked = storeResource(carrying, {
      facilityId: 'storage-near',
      slotId: 'storage-near:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.state).toBe(carrying);
    }

    const firstHaul = carrying.logistics.activities[0]?.id;
    const delivered = until(carrying, (s) => storedQuantity(s, 'wood') === 1);
    const nearStock = delivered.economy.storage.find(
      (facility) => facility.facilityId === 'storage-near',
    );
    const far = delivered.economy.storage.find((facility) => facility.facilityId === 'storage-far');
    expect(nearStock?.slots[0]).toMatchObject({ resourceId: 'wood', quantity: 1 });
    expect(far?.slots[0]?.quantity).toBe(0);
    expect(
      delivered.economy.inboundReservations.some((item) => item.haulTaskId === firstHaul),
    ).toBe(false);
    expect(totalQuantity(delivered, 'wood')).toBe(1);
    expect(carriedQuantity(delivered, 'wood')).toBe(0);
  });

  it('uses an adjacent approach cell and skips a source or storage with no approach', () => {
    const blockedSource = staffed(
      stage({
        world: world([
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ]),
        residents: [{ id: 'resident-1', x: 3, y: 3 }],
        initialSources: [
          { id: 'tree-1', x: 0, y: 0, kind: 'timber', resourceId: 'wood', quantity: 2 },
        ],
      }),
    );
    const skipped = tick(blockedSource, 1);
    expect(skipped.logistics.activities).toEqual([]);
    expect(skipped.residents[0]?.cell).toEqual({ x: 3, y: 3 });
    expect(remainingSourceQuantity(skipped, 'wood')).toBe(2);

    const blockedStore = staffed(
      stage({
        world: world([
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ]),
        initialFacilities: [
          { id: 'gather-1', kind: 'test-gather', anchor: { x: 5, y: 5 }, rotation: 0 },
          { id: 'storage-1', kind: 'storage', anchor: { x: 0, y: 0 }, rotation: 0 },
        ],
      }),
    );
    const waiting = tick(tick(blockedStore, 1), 42);
    expect(waiting.logistics.activities.map((item) => item.phase)).toEqual(['awaiting-capacity']);
    expect(waiting.logistics.carries).toEqual([]);
    expect(waiting.economy.inboundReservations).toEqual([]);
    expect(waiting.economy.inboundWaits).toHaveLength(1);
    expect(waiting.residents[0]?.cell).toEqual({ x: 4, y: 3 });
    expect(remainingSourceQuantity(waiting, 'wood')).toBe(3);
    expect(storedQuantity(waiting, 'wood')).toBe(0);
  });

  it('gives the last unit to the earlier resident id only', () => {
    const definition = stage({
      residents: [
        { id: 'resident-2', x: 3, y: 4 },
        { id: 'resident-1', x: 4, y: 3 },
      ],
      initialLaborEligibility: [
        { residentId: 'resident-1', eligible: true },
        { residentId: 'resident-2', eligible: true },
      ],
      initialSources: [
        { id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 1 },
      ],
    });
    const both = accepted(setWorkerTarget(play(definition), 'gather-1', 2));
    const started = tick(both, 1);
    expect(started.logistics.activities.map((item) => item.phase).sort()).toEqual([
      'gathering',
      'gathering',
    ]);
    const taken = tick(started, 42);
    expect(taken.logistics.carries).toEqual([
      { residentId: 'resident-1', resourceId: 'wood', quantity: 1 },
    ]);
    expect(remainingSourceQuantity(taken, 'wood')).toBe(0);
    expect(totalQuantity(taken, 'wood')).toBe(1);
  });

  it('stops the gather timer while paused and follows game time when the speed changes', () => {
    const started = tick(staffed(), 1);
    const duration = gatherDurationUnits(started.stage) - UNITS_PER_MILLISECOND;
    expect(started.logistics.activities[0]?.remainingUnits).toBe(duration);
    const held = tick(accepted(pause(started)), 10_000);
    expect(held.logistics.activities[0]?.remainingUnits).toBe(duration);
    expect(held.time.minuteOfDay).toBe(started.time.minuteOfDay);

    const slow = tick(started, 20);
    const sped = accepted(setSpeed(started, 2));
    const fast = tick(sped, 10);
    expect(fast.logistics.activities[0]?.remainingUnits).toBe(
      slow.logistics.activities[0]?.remainingUnits,
    );
    expect(fast.logistics.activities[0]?.remainingFraction).toBe(
      slow.logistics.activities[0]?.remainingFraction,
    );
  });

  it('does not change labor staffing when residents are only walking', () => {
    const origin = staffed();
    const queued = accepted(setWorkerTarget(origin, 'gather-1', 2));
    const before = queryLaborQueue(queued);
    const stepped = tick(queued, 5_000);
    expect(stepped.labor.queue).toEqual(before);
    expect(queryFacilityLabor(stepped, 'gather-1')?.generalTarget).toBe(2);
  });
});
