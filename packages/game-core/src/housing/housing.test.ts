import { describe, expect, it } from 'vitest';

import { checkLogisticsInvariants } from '../logistics/invariants';
import { queryResidents } from '../resident/query';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { setWorkerTarget } from '../labor/commands';
import { homeApproach } from './assign';

function world(
  width: number,
  height: number,
  blocked: readonly { x: number; y: number }[] = [],
): WorldDefinition {
  const terrain = Array.from({ length: width * height }, () => ({
    kind: 'ground',
    buildable: true,
    walkable: true,
  }));

  for (const cell of blocked) {
    const index = cell.y * width + cell.x;

    if (terrain[index] !== undefined) {
      terrain[index] = { kind: 'water', buildable: false, walkable: false };
    }
  }

  return { width, height, cellSize: 1, terrain, naturalElements: [] };
}

function stage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'housing-fixture',
    world: world(8, 8),
    initialMinuteOfDay: 8 * 60,
    facilityCatalog: [
      { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [{ id: 'house-1', kind: 'house', anchor: { x: 1, y: 1 }, rotation: 0 }],
    initialStorage: [],
    storageCatalog: [],
    residents: [
      { id: 'resident-1', x: 4, y: 4 },
      { id: 'resident-2', x: 5, y: 4 },
    ],
    housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
    housingSeed: 1,
    initialLaborEligibility: [],
    laborCatalog: [],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

describe('housing assignment', () => {
  it('assigns in creation order and leaves the overflow resident unhoused', () => {
    const state = play();
    expect(state.residents.find((resident) => resident.id === 'resident-1')?.homeFacilityId).toBe(
      'house-1',
    );
    expect(state.residents.find((resident) => resident.id === 'resident-2')?.homeFacilityId).toBe(
      null,
    );
  });

  it('applies the same housing capacity to every resident', () => {
    const housed = play(
      stage({
        residents: [
          { id: 'resident-1', x: 4, y: 4 },
          { id: 'resident-2', x: 5, y: 4 },
        ],
        housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
      }),
    );
    expect(housed.residents.find((resident) => resident.id === 'resident-2')?.homeFacilityId).toBe(
      null,
    );

    const both = play(
      stage({
        residents: [
          { id: 'resident-1', x: 4, y: 4 },
          { id: 'resident-2', x: 5, y: 4 },
        ],
        housingCatalog: [{ facilityKind: 'house', residentCapacity: 2 }],
      }),
    );
    expect(both.residents.every((resident) => resident.homeFacilityId === 'house-1')).toBe(true);
  });

  it('keeps the same house for the same seed and refills after death', () => {
    const first = play();
    const second = play();
    expect(first.residents.map((resident) => resident.homeFacilityId)).toEqual(
      second.residents.map((resident) => resident.homeFacilityId),
    );

    const morning = tick(
      play(
        stage({
          initialDay: 4,
          initialMinuteOfDay: 7 * 60 + 59,
          foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
          mealQuantity: 1,
          initialFood: [
            { residentId: 'resident-1', hungryAt: 0, lastMealAt: 0 },
            { residentId: 'resident-2', hungryAt: 0, lastMealAt: 4_800 },
          ],
        }),
      ),
      100,
    );
    expect(morning.residents.map((resident) => resident.id)).toEqual(['resident-2']);
    expect(morning.residents[0]?.homeFacilityId).toBe('house-1');
    expect(checkLogisticsInvariants(morning)).toEqual([]);
  });
});

describe('going home', () => {
  it('stays put before the back-timed departure and leaves once that minute arrives', () => {
    const early = tick(
      play(
        stage({
          initialMinuteOfDay: 21 * 60 + 43,
          lifeEarlyReturnPermille: 0,
          lifeWanderRadius: 0,
          residents: [{ id: 'resident-1', x: 1, y: 3 }],
          housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
        }),
      ),
      1,
    );
    expect(early.residents[0]?.status).toBe('idle');

    const leaving = tick(
      {
        ...early,
        time: {
          ...early.time,
          minuteOfDay: 21 * 60 + 44,
          accumulatorUnits: 0n,
          accumulatorFraction: 0,
        },
      },
      1,
    );
    expect(leaving.residents[0]?.status).toBe('moving');
    expect(leaving.residents[0]?.homeFacilityId).toBe('house-1');
  });

  it('finishes a walk that fits before sleep on the approach cell at 23:00', () => {
    let current = play(
      stage({
        world: world(12, 12),
        initialMinuteOfDay: 17 * 60,
        initialFacilities: [{ id: 'house-1', kind: 'house', anchor: { x: 1, y: 1 }, rotation: 0 }],
        residents: [{ id: 'resident-1', x: 1, y: 8 }],
        housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
      }),
    );
    const minuteMs = 60_000 / 1_440;

    for (let index = 0; index < 400 && current.time.minuteOfDay < 23 * 60; index += 1) {
      current = tick(current, minuteMs);
    }

    const approach = homeApproach(current, 'resident-1');
    expect(current.time.minuteOfDay).toBe(23 * 60);
    expect(current.residents[0]?.status).toBe('idle');
    expect(current.residents[0]?.cell).toEqual(approach);
    expect(checkLogisticsInvariants(current)).toEqual([]);
  });

  it('AC-27/35 midnight leaves the late walker on the road and the homeless resident asleep', () => {
    const initial = play(
      stage({
        world: world(38, 4),
        initialMinuteOfDay: 1020,
        initialFacilities: [{ id: 'house-1', kind: 'house', anchor: { x: 37, y: 0 }, rotation: 0 }],
        residents: [
          { id: 'resident-1', x: 0, y: 0 },
          { id: 'resident-2', x: 0, y: 1 },
        ],
      }),
    );
    const result = advance(initial, 17500);
    expect(result.boundaries.filter((b) => b.kind === '00:00')).toEqual([
      { kind: '00:00', day: 2, minuteOfDay: 0 },
    ]);
    const views = queryResidents(result.state);
    const housed = result.state.residents.find((r) => r.homeFacilityId !== null)!;
    expect(housed.status).toBe('moving');
    expect(views.find((r) => r.id !== housed.id)?.pose).toBe('outdoor-sleep');
    expect(views.find((r) => r.id === housed.id)?.pose).toBe('walk');
    const later = tick(result.state, 8500);
    expect(queryResidents(later).find((r) => r.id === housed.id)?.pose).toBe('hidden');
    expect(later.residents).toHaveLength(2);
  });
  it('starts a long walk at 17:00 and is still walking home at 23:00', () => {
    const state = play(
      stage({
        world: world(30, 4),
        initialMinuteOfDay: 17 * 60,
        initialFacilities: [{ id: 'house-1', kind: 'house', anchor: { x: 29, y: 0 }, rotation: 0 }],
        residents: [{ id: 'resident-1', x: 0, y: 0 }],
      }),
    );
    const slept = tick(state, 15_000);
    const resident = slept.residents[0];
    const approach = homeApproach(slept, 'resident-1');
    expect(slept.time.minuteOfDay).toBe(23 * 60);
    expect(resident?.status).toBe('moving');
    expect(resident?.homeFacilityId).toBe('house-1');
    expect(resident?.cell).not.toEqual(approach);
    expect(checkLogisticsInvariants(slept)).toEqual([]);
  });

  it('keeps an unreachable assignment and does not walk', () => {
    const blocked = [
      { x: 1, y: 0 },
      { x: 1, y: 2 },
      { x: 0, y: 1 },
      { x: 2, y: 1 },
    ];
    const state = play(
      stage({
        world: world(8, 8, blocked),
        initialMinuteOfDay: 17 * 60,
        residents: [{ id: 'resident-1', x: 5, y: 5 }],
      }),
    );
    expect(state.residents[0]?.homeFacilityId).toBe('house-1');
    const slept = tick(state, 15_000);
    expect(slept.residents[0]?.homeFacilityId).toBe('house-1');
    expect(slept.residents[0]?.cell).not.toEqual({ x: 1, y: 1 });
    expect(slept.residents[0]?.status === 'idle' || slept.residents[0]?.status === 'moving').toBe(
      true,
    );
  });

  it('deposits an acquired carry during rest and keeps it when 23:00 arrives first', () => {
    let current = play(
      stage({
        initialMinuteOfDay: 8 * 60,
        facilityCatalog: [
          { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
          { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
          { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        ],
        initialFacilities: [
          { id: 'house-1', kind: 'house', anchor: { x: 1, y: 6 }, rotation: 0 },
          { id: 'gather-1', kind: 'test-gather', anchor: { x: 1, y: 1 }, rotation: 0 },
          { id: 'storage-1', kind: 'storage', anchor: { x: 1, y: 4 }, rotation: 0 },
        ],
        residents: [{ id: 'resident-1', x: 2, y: 2 }],
        laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
        initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
        gatheringCatalog: [
          { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
        ],
        initialSources: [
          { id: 'tree-1', x: 3, y: 2, kind: 'timber', resourceId: 'wood', quantity: 3 },
        ],
        storageCatalog: [
          {
            facilityKind: 'storage',
            slotCount: 4,
            slotCapacityVolume: 8,
            allowedResourceIds: ['wood', 'food', 'stone'],
          },
        ],
        initialStorage: [],
        resourceCatalog: [
          { id: 'wood', unitVolume: 1 },
          { id: 'food', unitVolume: 1 },
          { id: 'stone', unitVolume: 1 },
        ],
      }),
    );
    const assigned = setWorkerTarget(current, 'gather-1', 1);
    if (!assigned.ok) {
      throw new Error(assigned.reason);
    }
    current = assigned.state;

    for (let step = 0; step < 40 && current.logistics.carries.length === 0; step += 1) {
      current = tick(current, 500);
    }

    expect(current.logistics.carries).toHaveLength(1);
    const carry = current.logistics.carries[0];
    const reservationId = current.economy.inboundReservations[0]?.reservationId;
    current = {
      ...current,
      time: {
        ...current.time,
        minuteOfDay: 22 * 60 + 59,
        accumulatorUnits: 0n,
        accumulatorFraction: 0,
      },
    };
    const asleep = tick(current, 100);
    expect(asleep.time.minuteOfDay).toBeGreaterThanOrEqual(23 * 60);
    expect(asleep.logistics.carries[0]).toMatchObject({
      residentId: carry?.residentId,
      resourceId: carry?.resourceId,
      quantity: carry?.quantity,
    });
    expect(asleep.economy.inboundReservations[0]?.reservationId).toBe(reservationId);
    // FL-REQ-WORK-UNIT v0.2: 23:00 keeps the deposit walk instead of stopping it.
    expect(asleep.residents[0]?.status).toBe('moving');
    expect(asleep.residents[0]?.homeFacilityId).toBe('house-1');
    expect(checkLogisticsInvariants(asleep)).toEqual([]);
  });

  it('walks home after a rest deposit finishes before 23:00', () => {
    let current = play(
      stage({
        initialMinuteOfDay: 8 * 60,
        facilityCatalog: [
          { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
          { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
          { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        ],
        initialFacilities: [
          { id: 'house-1', kind: 'house', anchor: { x: 6, y: 1 }, rotation: 0 },
          { id: 'gather-1', kind: 'test-gather', anchor: { x: 1, y: 1 }, rotation: 0 },
          { id: 'storage-1', kind: 'storage', anchor: { x: 1, y: 6 }, rotation: 0 },
        ],
        residents: [{ id: 'resident-1', x: 2, y: 1 }],
        laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
        initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
        gatheringCatalog: [
          { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
        ],
        initialSources: [
          { id: 'tree-1', x: 2, y: 2, kind: 'timber', resourceId: 'wood', quantity: 3 },
        ],
        storageCatalog: [
          {
            facilityKind: 'storage',
            slotCount: 4,
            slotCapacityVolume: 8,
            allowedResourceIds: ['wood', 'food', 'stone'],
          },
        ],
        resourceCatalog: [
          { id: 'wood', unitVolume: 1 },
          { id: 'food', unitVolume: 1 },
          { id: 'stone', unitVolume: 1 },
        ],
      }),
    );
    const assigned = setWorkerTarget(current, 'gather-1', 1);
    if (!assigned.ok) {
      throw new Error(assigned.reason);
    }
    current = assigned.state;

    for (let step = 0; step < 80 && current.logistics.carries.length === 0; step += 1) {
      current = tick(current, 200);
    }

    expect(current.logistics.carries).toHaveLength(1);
    current = {
      ...current,
      time: {
        ...current.time,
        minuteOfDay: 17 * 60,
        accumulatorUnits: 0n,
        accumulatorFraction: 0,
      },
    };
    expect(current.time.minuteOfDay).toBeLessThan(23 * 60);

    for (let step = 0; step < 20 && current.logistics.carries.length > 0; step += 1) {
      current = tick(current, 500);
    }

    expect(current.logistics.carries).toEqual([]);
    expect(current.time.minuteOfDay).toBeLessThan(23 * 60);
    const approach = homeApproach(current, 'resident-1');
    const later = tick(current, 2_000);
    const resident = later.residents[0];
    expect(later.time.minuteOfDay).toBeLessThan(23 * 60);
    expect(
      resident?.status === 'moving' ||
        (approach !== null && resident?.cell.x === approach.x && resident.cell.y === approach.y),
    ).toBe(true);
    expect(resident?.homeFacilityId).toBe('house-1');
    expect(checkLogisticsInvariants(later)).toEqual([]);
  });
});
