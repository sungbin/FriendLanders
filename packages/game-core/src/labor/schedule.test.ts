import { describe, expect, it } from 'vitest';

import { checkLogisticsInvariants } from '../logistics/invariants';
import { advance } from '../time/advance';
import { pause, setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { setWorkerTarget } from './commands';
import { dayPhase, laborAllowed } from './schedule';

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

function stage(minuteOfDay: number, overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'schedule-fixture',
    world: world(),
    initialMinuteOfDay: minuteOfDay,
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 3 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 4,
        slotCapacityVolume: 8,
        allowedResourceIds: ['wood', 'food', 'stone'],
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

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function play(minuteOfDay: number): GameState {
  return createPlay(stage(minuteOfDay), { playId: 'play-1' });
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

describe('day schedule', () => {
  it('splits the approved day into work, rest, and sleep', () => {
    expect(dayPhase(MVP_STAGE, 7 * 60 + 59)).toBe('sleep');
    expect(dayPhase(MVP_STAGE, 8 * 60)).toBe('work');
    expect(dayPhase(MVP_STAGE, 16 * 60 + 59)).toBe('work');
    expect(dayPhase(MVP_STAGE, 17 * 60)).toBe('rest');
    expect(dayPhase(MVP_STAGE, 22 * 60 + 59)).toBe('rest');
    expect(dayPhase(MVP_STAGE, 23 * 60)).toBe('sleep');
    expect(dayPhase(MVP_STAGE, 0)).toBe('sleep');
  });

  it('treats a window that starts after it ends as crossing midnight', () => {
    const wrapped = {
      ...MVP_STAGE,
      workStartMinute: 22 * 60,
      workEndMinute: 6 * 60,
      sleepStartMinute: 6 * 60,
      sleepEndMinute: 22 * 60,
    };

    expect(dayPhase(wrapped, 23 * 60)).toBe('work');
    expect(dayPhase(wrapped, 5 * 60)).toBe('work');
    expect(dayPhase(wrapped, 12 * 60)).toBe('sleep');
  });

  it('does not start a haul before 08:00 and does start one at 08:00', () => {
    const early = tick(accepted(setWorkerTarget(play(7 * 60 + 59), 'gather-1', 1)), 20);
    expect(laborAllowed(early)).toBe(false);
    expect(early.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
    expect(early.logistics.activities.every((activity) => activity.residentId === null)).toBe(true);
    expect(early.residents[0]?.status).toBe('idle');

    const open = tick(accepted(setWorkerTarget(play(8 * 60), 'gather-1', 1)), 1);
    expect(laborAllowed(open)).toBe(true);
    expect(open.logistics.activities.some((activity) => activity.residentId === 'resident-1')).toBe(
      true,
    );
    expect(checkLogisticsInvariants(open)).toEqual([]);
  });

  it('keeps the facility assignment and stops a new haul at 17:00', () => {
    const started = tick(
      accepted(
        setWorkerTarget(
          createPlay(
            stage(16 * 60 + 50, {
              initialSources: [
                { id: 'tree-1', x: 9, y: 9, kind: 'timber', resourceId: 'wood', quantity: 3 },
              ],
            }),
            { playId: 'play-1' },
          ),
          'gather-1',
          1,
        ),
      ),
      1,
    );
    const assigned = started.labor.facilities[0]?.generalAssignedIds.slice() ?? [];
    const sequences = started.economy.inboundWaits.map((wait) => wait.waitingSequence);
    const haulId = started.logistics.activities[0]?.id;
    expect(started.logistics.carries).toEqual([]);
    expect(haulId).toBeDefined();
    const later = tick(
      {
        ...started,
        time: {
          ...started.time,
          minuteOfDay: 16 * 60 + 59,
          accumulatorUnits: 0n,
          accumulatorFraction: 0,
        },
      },
      100,
    );
    expect(later.time.minuteOfDay).toBeGreaterThanOrEqual(17 * 60);
    expect(later.time.minuteOfDay).toBeLessThan(23 * 60);
    expect(later.labor.facilities[0]?.generalAssignedIds).toEqual(assigned);
    expect(later.logistics.carries).toEqual([]);
    expect(later.logistics.activities.some((activity) => activity.id === haulId)).toBe(true);
    // FL-REQ-WORK-UNIT v0.2 I1: 17:00 finishes the unit already started. It does not clear the worker.
    expect(
      later.logistics.activities.some(
        (activity) => activity.id === haulId && activity.residentId === 'resident-1',
      ),
    ).toBe(true);
    expect(['idle', 'moving']).toContain(later.residents[0]?.status);
    expect(later.economy.inboundWaits.map((wait) => wait.waitingSequence)).toEqual(sequences);
    expect(checkLogisticsInvariants(later)).toEqual([]);
  });

  it('keeps an acquired carry and its reservation across 17:00', () => {
    let current = accepted(setWorkerTarget(play(8 * 60), 'gather-1', 1));

    for (let step = 0; step < 40 && current.logistics.carries.length === 0; step += 1) {
      current = tick(current, 500);
    }

    expect(current.logistics.carries).toHaveLength(1);
    const carry = current.logistics.carries[0];
    const reservation = current.economy.inboundReservations[0];
    expect(carry).toBeDefined();
    expect(reservation).toBeDefined();
    current = {
      ...current,
      time: {
        ...current.time,
        minuteOfDay: 16 * 60 + 59,
        accumulatorUnits: 0n,
        accumulatorFraction: 0,
      },
    };
    const stopped = tick(current, 100);
    expect(stopped.time.minuteOfDay).toBeGreaterThanOrEqual(17 * 60);
    expect(stopped.logistics.carries[0]).toMatchObject({
      residentId: carry?.residentId,
      resourceId: carry?.resourceId,
      quantity: carry?.quantity,
    });
    expect(stopped.economy.inboundReservations[0]?.reservationId).toBe(reservation?.reservationId);
    expect(stopped.residents.find((resident) => resident.id === carry?.residentId)?.status).toBe(
      'moving',
    );
    expect(stopped.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
    expect(checkLogisticsInvariants(stopped)).toEqual([]);
  });

  it('stores a labor target during pause and rest without a step', () => {
    const resting = accepted(setWorkerTarget(play(18 * 60), 'gather-1', 1));
    const held = tick(accepted(pause(resting)), 5_000);
    expect(held.time.paused).toBe(true);
    expect(held.time.minuteOfDay).toBe(18 * 60);
    expect(held.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
    expect(held.residents[0]?.status).toBe('idle');
    expect(held.logistics.carries).toEqual([]);
  });

  it('resumes the same haul on the next work morning', () => {
    const started = tick(
      accepted(
        setWorkerTarget(
          createPlay(
            stage(16 * 60 + 50, {
              initialSources: [
                { id: 'tree-1', x: 9, y: 9, kind: 'timber', resourceId: 'wood', quantity: 3 },
              ],
            }),
            { playId: 'play-1' },
          ),
          'gather-1',
          1,
        ),
      ),
      1,
    );
    const haulId = started.logistics.activities[0]?.id;
    const off = tick(
      {
        ...started,
        time: {
          ...started.time,
          minuteOfDay: 16 * 60 + 59,
          accumulatorUnits: 0n,
          accumulatorFraction: 0,
        },
      },
      100,
    );
    expect(haulId).toBeDefined();
    expect(off.logistics.activities.some((activity) => activity.id === haulId)).toBe(true);
    const morning = tick(
      {
        ...off,
        time: {
          ...off.time,
          day: off.time.day + 1,
          minuteOfDay: 8 * 60,
          accumulatorUnits: 0n,
          accumulatorFraction: 0,
        },
      },
      1,
    );
    expect(laborAllowed(morning)).toBe(true);
    expect(morning.logistics.activities.some((activity) => activity.id === haulId)).toBe(true);
    expect(
      morning.logistics.activities.some(
        (activity) => activity.id === haulId && activity.residentId === 'resident-1',
      ) || morning.logistics.carries.some((carry) => carry.residentId === 'resident-1'),
    ).toBe(true);
    expect(checkLogisticsInvariants(morning)).toEqual([]);
  });

  it('crosses 17:00, 23:00, midnight, and 08:00 once in one large step', () => {
    const stepped = advance(play(10 * 60), 60_000);

    if (!stepped.ok) {
      throw new Error(stepped.reason);
    }

    const keys = stepped.boundaries.map((boundary) => boundary.kind);
    expect(keys.filter((kind) => kind === '17:00')).toHaveLength(1);
    expect(keys.filter((kind) => kind === '23:00')).toHaveLength(1);
    expect(keys.filter((kind) => kind === '00:00')).toHaveLength(1);
    expect(keys.filter((kind) => kind === '08:00')).toHaveLength(1);
    expect(keys.indexOf('17:00')).toBeLessThan(keys.indexOf('23:00'));
    expect(keys.indexOf('23:00')).toBeLessThan(keys.indexOf('00:00'));
    expect(keys.indexOf('00:00')).toBeLessThan(keys.indexOf('08:00'));
    expect(checkLogisticsInvariants(stepped.state)).toEqual([]);
  });

  it('keeps the same phase at the same game minute for 1x, 2x, and 4x', () => {
    const at = (speed: number, deltaMs: number): GameState =>
      tick(accepted(setSpeed(play(8 * 60), speed)), deltaMs);

    const once = at(1, 2_000);
    const twice = at(2, 1_000);
    const four = at(4, 500);
    expect(twice.time.minuteOfDay).toBe(once.time.minuteOfDay);
    expect(four.time.minuteOfDay).toBe(once.time.minuteOfDay);
    expect(dayPhase(twice.stage, twice.time.minuteOfDay)).toBe('work');
  });
});
