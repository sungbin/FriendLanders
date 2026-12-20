import { advance, consumeStored, createPlay, pause, resume } from 'game-core';
import type { GameState } from 'game-core';
import { describe, expect, it } from 'vitest';

import { resolveScenario } from './gate';
import { cloneObservation, observeState } from './observe';
import { listSeeds } from './registry';
import { createRunner } from './runner';
import type { Observation, ScenarioSeed } from './types';
import { emptyContext } from './types';

function play(
  seed: ScenarioSeed,
  act?: (state: GameState, status: string) => GameState,
): ReturnType<typeof createRunner> {
  let state = pause(createPlay(seed.createStage(), { playId: seed.id })).state;
  const runner = createRunner(seed);
  state = seed.setup?.(state) ?? state;
  runner.noteState(state);

  state = resume(state).state;
  let guard = 0;

  while (guard < seed.timeoutGameMinutes + 20) {
    guard += 1;
    const status = runner.view().status;

    if (status !== 'RUNNING' && status !== 'WAITING') {
      break;
    }

    if (act !== undefined) {
      const acted = act(state, status);
      if (acted !== state) {
        state = acted;
        runner.noteState(state);
      }
    }

    const stepped = advance(state, 41.66666666666667);

    if (!stepped.ok) {
      throw new Error(stepped.reason);
    }

    state = stepped.state;
    runner.noteState(state);
  }

  return runner;
}

function clock(absolute: number, paused = false): Observation['clock'] {
  return {
    day: 1,
    minuteOfDay: absolute,
    absolute,
    paused,
    phase: 'work',
  };
}

function blank(absolute: number, paused = false): Observation {
  return {
    clock: clock(absolute, paused),
    residents: [],
    sources: [],
    hauls: [],
    reservations: [],
    waits: [],
    stocks: [],
    carries: [],
    deaths: [],
    assignments: [],
    violationIds: [],
    presentation: null,
  };
}

describe('scenario gate', () => {
  it('stays off for a normal game and for a production build', () => {
    expect(resolveScenario('', true).kind).toBe('play');
    expect(resolveScenario('?forestryScenario=1', true).kind).toBe('play');
    expect(resolveScenario('?scenario=SEED-LOG-001', false).kind).toBe('play');
  });

  it('rejects an unknown id instead of starting the city', () => {
    expect(resolveScenario('?scenario=SEED-MISSING', true)).toEqual({
      kind: 'error',
      id: 'SEED-MISSING',
    });
  });

  it('lists unique seed ids', () => {
    const ids = listSeeds().map((seed) => seed.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([
      'SEED-LOG-001',
      'SEED-LOG-002',
      'SEED-HOU-001',
      'SEED-POP-001',
      'SEED-LIFE-001',
      'SEED-AUTO-001',
      'SEED-AUTO-002',
      'SEED-AUTO-003',
      'SEED-AUTO-004',
      'SEED-AUTO-005',
      'SEED-AUTO-006',
      'SEED-SLEEP-001',
      'SEED-SLEEP-002',
      'SEED-SLEEP-003',
      'SEED-SLEEP-004',
      'SEED-SLEEP-005',
      'SEED-SLEEP-006',
      'SEED-SLEEP-007',
      'SEED-SLEEP-008',
      'SEED-SLEEP-009',
      'SEED-WORLD-001',
    ]);
  });
});

describe('scenario seeds', () => {
  it('passes the bound gather haul', () => {
    const runner = play(listSeeds()[0]!);
    expect(runner.view().status).toBe('PASS');
    expect(runner.view().context.targetHaulId).toBeTruthy();
  });

  it('passes FIFO only after the waits exist', () => {
    const seed = listSeeds()[1]!;
    const runner = play(seed, (state, status) => {
      if (status !== 'WAITING') {
        return state;
      }

      const freed = consumeStored(state, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      });
      return freed.ok ? freed.state : state;
    });
    expect(runner.view().status).toBe('PASS');
    expect(runner.view().context.waitHaulIds).toHaveLength(2);
  });

  it('does not pass FIFO when storage is freed before the waits', () => {
    const seed = listSeeds()[1]!;
    let state = pause(createPlay(seed.createStage(), { playId: 'early' })).state;
    const runner = createRunner(seed);
    runner.noteState(state);
    state = seed.setup!(state);
    const freed = consumeStored(state, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    state = resume(freed.state).state;
    runner.noteState(state);
    const stepped = advance(state, 41.66666666666667);
    runner.noteState(stepped.state);
    const fifo = runner.view().results.find((result) => result.id === 'LOG002-WAITS');
    expect(fifo?.status).toBe('UNOBSERVABLE');
    expect(runner.view().status).not.toBe('PASS');
  });

  it.each(['SEED-AUTO-004', 'SEED-AUTO-005'])('AC-01 interruption %s', (id) => {
    let triggered = false;
    const runner = play(
      listSeeds().find((s) => s.id === id)!,
      (state) => {
        if (
          id !== 'SEED-AUTO-004' ||
          triggered ||
          !state.life.residents.some((r) => r.kind === 'wander')
        )
          return state;
        triggered = true;
        return {
          ...state,
          logistics: {
            ...state.logistics,
            sources: state.logistics.sources.map((source) =>
              source.id === 'tree-1' ? { ...source, quantity: 3 } : source,
            ),
          },
        };
      },
    );
    if (id === 'SEED-AUTO-004') expect(triggered).toBe(true);
    expect(
      runner.view().status,
      JSON.stringify(runner.view().results.filter((r) => r.status === 'FAIL')),
    ).toBe('PASS');
  });
  it('AC-26 verifies LIFE-001 at 21:00, 23:00, midnight and next morning', () => {
    const runner = play(listSeeds().find((s) => s.id === 'SEED-LIFE-001')!);
    expect(
      runner.view().status,
      JSON.stringify(runner.view().results.filter((r) => r.status === 'FAIL')),
    ).toBe('PASS');
  });
  it('passes housing sleep at the house and the next work assignment', () => {
    const runner = play(listSeeds()[2]!);
    expect(runner.view().status).toBe('PASS');
    const sleep = runner.view().results.find((result) => result.id === 'HOU001-SLEEP');
    expect(sleep?.status).toBe('PASS');
  });

  it('passes one birth, one aging death, and the original child assignment', () => {
    const runner = play(listSeeds()[3]!);
    expect(runner.view().status).toBe('PASS');
    expect(runner.view().context.bornResidentId).toMatch(/^born-/);
    const aging = runner.view().results.find((result) => result.id === 'POP001-AGING');
    expect(aging?.actual).toContain('aging');
  });
});

describe('runner judgments', () => {
  it('does not treat two haul ids as one lifecycle', () => {
    const seed = listSeeds()[0]!;
    const runner = createRunner(seed);
    const first = blank(480, true);
    first.residents = [
      {
        id: 'resident-1',
        sex: 'female',
        bornAtMinute: 0,
        age: 480,
        stage: 'adult',
        homeFacilityId: null,
        x: 1,
        y: 1,
        status: 'idle',
        activity: 'idle',
        pose: 'idle',
        destinationX: null,
        destinationY: null,
        hungry: false,
        homeApproachX: null,
        homeApproachY: null,
      },
    ];
    first.sources = [{ id: 'tree-1', x: 2, y: 1, resourceId: 'wood', quantity: 4 }];
    runner.note(first);
    const reserved = cloneObservation(first);
    reserved.clock = clock(481);
    reserved.hauls = [
      {
        id: 'haul-a',
        resourceId: 'wood',
        quantity: 1,
        acquired: false,
        residentId: 'resident-1',
        phase: 'to-source',
        sourceX: 2,
        sourceY: 1,
        approachX: 2,
        approachY: 1,
      },
    ];
    reserved.reservations = [
      {
        reservationId: 'res-a',
        haulTaskId: 'haul-a',
        resourceId: 'wood',
        quantity: 1,
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
      },
    ];
    runner.note(reserved);
    const other = cloneObservation(reserved);
    other.clock = clock(500);
    other.hauls = [
      {
        ...reserved.hauls[0]!,
        id: 'haul-b',
        acquired: true,
        phase: 'to-storage',
      },
    ];
    other.carries = [{ residentId: 'resident-1', resourceId: 'wood', quantity: 1 }];
    other.stocks = [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 1 },
    ];
    runner.note(other);
    const carry = runner.view().results.find((result) => result.id === 'LOG001-CARRY');
    expect(carry?.status).not.toBe('PASS');
  });

  it('keeps the previous snapshot after the caller mutates it', () => {
    const seed = listSeeds()[0]!;
    const runner = createRunner(seed);
    const first = blank(480, true);
    first.residents = [
      {
        id: 'resident-1',
        sex: 'female',
        bornAtMinute: 0,
        age: 480,
        stage: 'adult',
        homeFacilityId: null,
        x: 1,
        y: 1,
        status: 'idle',
        activity: 'idle',
        pose: 'idle',
        destinationX: null,
        destinationY: null,
        hungry: false,
        homeApproachX: null,
        homeApproachY: null,
      },
    ];
    first.sources = [{ id: 'tree-1', x: 2, y: 1, resourceId: 'wood', quantity: 4 }];
    first.stocks = [{ facilityId: 'storage-1', slotId: 'slot', resourceId: null, quantity: 0 }];
    runner.note(first);
    first.stocks[0]!.quantity = 9;
    const second = blank(481);
    second.residents = cloneObservation(first).residents;
    second.sources = cloneObservation(first).sources;
    second.stocks = [{ facilityId: 'storage-1', slotId: 'slot', resourceId: null, quantity: 0 }];
    runner.note(second);
    const deposit = runner.view().results.find((result) => result.id === 'LOG001-DEPOSIT');
    expect(deposit?.status).not.toBe('PASS');
  });

  it('does not close a sequence when an earlier eventual passes', () => {
    const seed = listSeeds()[0]!;
    const runner = createRunner(seed);
    const opening = observeState(pause(createPlay(seed.createStage(), { playId: 'seq' })).state);
    runner.note(opening);
    const assigned = cloneObservation(opening);
    assigned.clock = clock(opening.clock.absolute, true);
    assigned.assignments = [{ facilityId: 'gather-1', residentId: 'resident-1' }];
    runner.note(assigned);
    const order = runner.view().results.find((result) => result.id === 'LOG001-ORDER');
    const sequence = runner.view().results.find((result) => result.id === 'LOG001-SEQUENCE');
    expect(order?.status).toBe('PASS');
    expect(sequence?.status).not.toBe('PASS');
    expect(runner.view().frozen).toBe(false);
  });

  it('does not pass a deposit that was never carried', () => {
    const seed = listSeeds()[0]!;
    const runner = createRunner(seed);
    const opening = blank(480, true);
    opening.residents = [
      {
        id: 'resident-1',
        sex: 'female',
        bornAtMinute: 0,
        age: 480,
        stage: 'adult',
        homeFacilityId: null,
        x: 1,
        y: 1,
        status: 'idle',
        activity: 'idle',
        pose: 'idle',
        destinationX: null,
        destinationY: null,
        hungry: false,
        homeApproachX: null,
        homeApproachY: null,
      },
    ];
    opening.sources = [{ id: 'tree-1', x: 2, y: 1, resourceId: 'wood', quantity: 4 }];
    runner.note(opening);
    const done = cloneObservation(opening);
    done.clock = clock(520);
    done.hauls = [
      {
        id: 'haul-1',
        resourceId: 'wood',
        quantity: 1,
        acquired: false,
        residentId: 'resident-1',
        phase: null,
        sourceX: 2,
        sourceY: 1,
        approachX: null,
        approachY: null,
      },
    ];
    done.stocks = [{ facilityId: 'storage-1', slotId: 'slot', resourceId: 'wood', quantity: 1 }];
    runner.note(done);
    const carry = runner.view().results.find((result) => result.id === 'LOG001-CARRY');
    expect(carry?.status).not.toBe('PASS');
  });

  it('does not start a limit while waiting for the user', () => {
    const seed = listSeeds()[1]!;
    const runner = createRunner(seed);
    const opening = observeState(pause(createPlay(seed.createStage(), { playId: 'wait' })).state);
    runner.note(opening);
    const queued = cloneObservation(opening);
    queued.clock = clock(opening.clock.absolute + 10, true);
    queued.waits = [
      { haulTaskId: 'haul-1', resourceId: 'wood', quantity: 1, waitingSequence: 1 },
      { haulTaskId: 'haul-2', resourceId: 'wood', quantity: 1, waitingSequence: 2 },
    ];
    runner.note(queued);
    const later = cloneObservation(queued);
    later.clock = clock(opening.clock.absolute + 40, true);
    runner.note(later);
    const free = runner.view().results.find((result) => result.id === 'LOG002-FREE');
    expect(free?.status).toBe('PENDING');
    expect(free?.reason).not.toContain('product failure');
    expect(free?.startedClock).toBeNull();
  });

  it('records the expected and actual text on a failure', () => {
    const seed = listSeeds()[3]!;
    const runner = createRunner(seed);
    const opening = observeState(pause(createPlay(seed.createStage(), { playId: 'fail' })).state);
    const broken = cloneObservation(opening);
    const elder = broken.residents.find((resident) => resident.id === 'elder-1');
    if (elder !== undefined) {
      elder.stage = 'adult';
    }
    runner.note(broken);
    const initial = runner.view().results.find((result) => result.id === 'POP001-INITIAL');
    expect(initial?.status).toBe('FAIL');
    expect(initial?.expected).toContain('elderly');
    expect(initial?.actual.length).toBeGreaterThan(0);
  });

  it('drops the previous run on reset and ignores a disposed runner', () => {
    const seed = listSeeds()[0]!;
    const first = createRunner(seed);
    const opening = observeState(pause(createPlay(seed.createStage(), { playId: 'old' })).state);
    first.note(opening);
    first.dispose();
    const hauled = cloneObservation(opening);
    hauled.hauls = [
      {
        id: 'haul-1',
        resourceId: 'wood',
        quantity: 1,
        acquired: false,
        residentId: 'resident-1',
        phase: 'to-source',
        sourceX: 1,
        sourceY: 1,
        approachX: 1,
        approachY: 1,
      },
    ];
    first.note(hauled);
    const second = createRunner(seed);
    second.note(opening);
    expect(first.view().context.targetHaulId).toBeNull();
    expect(second.view().context).toEqual(emptyContext());
  });

  it('does not change a finished record when the game keeps running', () => {
    const runner = play(listSeeds()[0]!);
    const before = runner.view().results.map((result) => result.status);
    const finished = runner.view().observation;
    expect(finished).not.toBeNull();
    const later = cloneObservation(finished!);
    later.clock = { ...later.clock, absolute: later.clock.absolute + 50, paused: false };
    later.violationIds = ['INV-LOG-TEST'];
    runner.note(later);
    expect(runner.view().results.map((result) => result.status)).toEqual(before);
    expect(runner.view().status).toBe('PASS');
  });
});
