import { advance, createPlay, pause, residentActivity, resume, setSpeed } from 'game-core';
import type { GameState } from 'game-core';
import { describe, expect, it } from 'vitest';

import { listSeeds } from './registry';
import { createRunner } from './runner';

const MINUTE_MS = 60_000 / 1_440;

describe('resident life seeds', () => {
  it('runs the 16 seeds against Core activity', () => {
    const seeds = listSeeds().filter(
      (seed) =>
        seed.id.startsWith('SEED-LIFE') ||
        seed.id.startsWith('SEED-AUTO') ||
        seed.id.startsWith('SEED-SLEEP'),
    );

    expect(seeds).toHaveLength(16);

    for (const seed of seeds) {
      let state = pause(createPlay(seed.createStage(), { playId: seed.id })).state;
      state = seed.setup?.(state) ?? state;
      const runner = createRunner(seed);
      runner.noteState(state);
      const resumed = resume(state);

      if (!resumed.ok) {
        throw new Error(resumed.reason);
      }

      state = resumed.state;
      const blip = advance(state, 1);

      if (!blip.ok) {
        throw new Error(blip.reason);
      }

      state = blip.state;
      runner.noteState(state);
      let grewSource = false;
      let guard = 0;

      while (
        (runner.view().status === 'RUNNING' || runner.view().status === 'WAITING') &&
        guard < 6_000
      ) {
        if (
          seed.id === 'SEED-AUTO-004' &&
          !grewSource &&
          state.life.residents.some((record) => record.kind === 'wander')
        ) {
          grewSource = true;
          state = {
            ...state,
            logistics: {
              ...state.logistics,
              sources: state.logistics.sources.map((source) =>
                source.quantity === 0 ? { ...source, quantity: 3 } : source,
              ),
            },
          };
        }

        const stepped = advance(state, MINUTE_MS);

        if (!stepped.ok) {
          throw new Error(stepped.reason);
        }

        state = stepped.state;
        runner.noteState(state);
        guard += 1;
      }

      const view = runner.view();
      const fixture = view.results.find((result) => result.id.endsWith('FIXTURE'));
      const behavior = view.results.find((result) => result.id.endsWith('BEHAVIOR'));

      expect(fixture?.status, seed.id).toBe('PASS');

      if (seed.id === 'SEED-SLEEP-009') {
        expect(behavior?.status, `${seed.id} ${behavior?.actual} ${behavior?.reason}`).toBe(
          'BLOCKED',
        );
        expect(view.status, seed.id).toBe('BLOCKED');
        continue;
      }

      expect(behavior?.status, `${seed.id} ${behavior?.actual} ${behavior?.reason}`).toBe('PASS');
      expect(view.status, `${seed.id} ${behavior?.actual}`).toBe('PASS');
    }
  }, 120_000);

  it('reproduces SEED-SLEEP-008 at 1x, 2x, 4x, pause, and uneven steps', () => {
    const seed = listSeeds().find((item) => item.id === 'SEED-SLEEP-008');

    if (seed === undefined) {
      throw new Error('missing SEED-SLEEP-008');
    }

    const opened = open(seed.createStage(), seed.id);
    const atNight = {
      one: pose(playUntil(opened, 1, 23 * 60, [125])),
      two: pose(playUntil(withSpeed(opened, 2), 1, 23 * 60, [125])),
      four: pose(playUntil(withSpeed(opened, 4), 1, 23 * 60, [125])),
      uneven: pose(playUntil(opened, 1, 23 * 60, [125, 250, 375, 500])),
      jumped: pose(jump(opened, 15_000)),
    };

    expect(atNight.two).toEqual(atNight.one);
    expect(atNight.four).toEqual(atNight.one);
    expect(atNight.uneven).toEqual(atNight.one);
    expect(atNight.jumped).toEqual(atNight.one);
    expect(atNight.one.minute).toBe(23 * 60);

    const held = pause(playUntil(opened, 1, 23 * 60, [125])).state;
    const ignored = advance(held, 60_000);

    if (!ignored.ok) {
      throw new Error(ignored.reason);
    }

    expect(ignored.state.time).toEqual(held.time);
    expect(ignored.state.residents).toEqual(held.residents);
    expect(ignored.state.life).toEqual(held.life);

    const resumed = resume(held);

    if (!resumed.ok) {
      throw new Error(resumed.reason);
    }

    const midnight = {
      one: pose(playUntil(opened, 2, 0, [125])),
      paused: pose(playUntil(resumed.state, 2, 0, [125])),
      four: pose(playUntil(withSpeed(opened, 4), 2, 0, [125])),
    };
    const morning = {
      one: pose(playUntil(opened, 2, 8 * 60, [125])),
      paused: pose(playUntil(resumed.state, 2, 8 * 60, [125])),
      four: pose(playUntil(withSpeed(opened, 4), 2, 8 * 60, [125])),
      jumped: pose(jump(opened, 37_500)),
    };

    expect(midnight.paused).toEqual(midnight.one);
    expect(midnight.four).toEqual(midnight.one);
    expect(midnight.one.day).toBe(2);
    expect(midnight.one.minute).toBe(0);
    expect(morning.paused).toEqual(morning.one);
    expect(morning.four).toEqual(morning.one);
    expect(morning.jumped).toEqual(morning.one);
    expect(morning.one.minute).toBe(8 * 60);

    const crossed = jumpResult(opened, 37_500);

    expect(crossed.boundaries.map((boundary) => boundary.kind)).toEqual(
      expect.arrayContaining(['23:00', '00:00', '08:00']),
    );
  }, 30_000);
});

function open(stage: Parameters<typeof createPlay>[0], playId: string): GameState {
  const started = resume(pause(createPlay(stage, { playId })).state);

  if (!started.ok) {
    throw new Error(started.reason);
  }

  return started.state;
}

function withSpeed(state: GameState, speed: number): GameState {
  const sped = setSpeed(state, speed);

  if (!sped.ok) {
    throw new Error(sped.reason);
  }

  return sped.state;
}

function playUntil(
  state: GameState,
  day: number,
  minute: number,
  pattern: readonly number[],
): GameState {
  let current = state;
  let guard = 0;
  let cursor = 0;

  while (
    (current.time.day < day || (current.time.day === day && current.time.minuteOfDay < minute)) &&
    guard < 2_000
  ) {
    const realMs = pattern[cursor % pattern.length]!;
    cursor += 1;
    const stepped = advance(current, realMs);

    if (!stepped.ok) {
      throw new Error(stepped.reason);
    }

    current = stepped.state;
    guard += 1;
  }

  return current;
}

function jump(state: GameState, realMs: number): GameState {
  return jumpResult(state, realMs).state;
}

function jumpResult(state: GameState, realMs: number) {
  const stepped = advance(state, realMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped;
}

function pose(state: GameState) {
  return {
    day: state.time.day,
    minute: state.time.minuteOfDay,
    residents: state.residents.map((resident) => ({
      id: resident.id,
      x: resident.cell.x,
      y: resident.cell.y,
      status: resident.status,
      home: resident.homeFacilityId,
      activity: residentActivity(state, resident),
    })),
    assigned: state.labor.facilities.flatMap((facility) => [...facility.generalAssignedIds]),
  };
}
