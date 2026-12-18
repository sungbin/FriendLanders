import { describe, expect, it } from 'vitest';

import { advance, realMillisecondsUntil } from './advance';
import { pause, resume, setSpeed } from './commands';
import { createPlay } from './create-play';
import { queryTime } from './query';
import { MVP_STAGE } from './stage';
import type { GameState, TimeBoundary } from './types';

function play(definition: typeof MVP_STAGE = MVP_STAGE): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function apply(
  state: GameState,
  deltas: readonly number[],
): { state: GameState; boundaries: TimeBoundary[] } {
  const boundaries: TimeBoundary[] = [];
  let current = state;

  for (const delta of deltas) {
    const result = advance(current, delta);
    expect(result.ok).toBe(true);

    if (!result.ok) {
      throw new Error('Expected a valid time advance.');
    }

    current = result.state;
    boundaries.push(...result.boundaries);
  }

  return { state: current, boundaries };
}

function boundaryKeys(boundaries: readonly TimeBoundary[]): string[] {
  return boundaries.map((boundary) => `${boundary.day} ${boundary.kind}`);
}

describe('createPlay (SR-13-001, SR-13-004)', () => {
  it('starts a new play at day 1 00:00, 1x, running', () => {
    const state = play();
    const view = queryTime(state);

    expect(view.label).toBe('Day 1 00:00');
    expect(view.paused).toBe(false);
    expect(view.speed).toBe(1);
    expect(view.speeds).toEqual([1, 2, 4]);
    expect(state.stage.realSecondsPerDay).toBe(60);
    expect(state.stage.ticksPerDay).toBe(1_440);
    expect(state.stage.gameMinutesPerCell).toBe(15);
  });

  it('rejects a stage whose speed list does not include 1', () => {
    expect(() => createPlay({ ...MVP_STAGE, speeds: [2, 4] }, { playId: 'play-1' })).toThrow(
      RangeError,
    );
  });
});

describe('advance fixed timestep (SR-01-001, NFR-PERF-002, SIM-V01)', () => {
  it('advances one game day in 60 real seconds at 1x', () => {
    const result = advance(play(), 60_000);

    expect(result.ok).toBe(true);

    if (!result.ok) {
      return;
    }

    expect(queryTime(result.state).label).toBe('Day 2 00:00');
    expect(boundaryKeys(result.boundaries)).toEqual(['1 08:00', '1 17:00', '1 23:00', '2 00:00']);
  });

  it('matches a single 60 second advance when the same total is split', () => {
    const once = apply(play(), [60_000]);
    const split = apply(play(), [10_000, 10_000, 10_000, 10_000, 10_000, 10_000]);
    const bySecond = apply(
      play(),
      Array.from({ length: 60 }, () => 1_000),
    );

    expect(queryTime(split.state)).toEqual(queryTime(once.state));
    expect(boundaryKeys(split.boundaries)).toEqual(boundaryKeys(once.boundaries));
    expect(queryTime(bySecond.state)).toEqual(queryTime(once.state));
    expect(boundaryKeys(bySecond.boundaries)).toEqual(boundaryKeys(once.boundaries));
    expect(split.state.time.accumulatorUnits).toBe(once.state.time.accumulatorUnits);
    expect(bySecond.state.time.accumulatorFraction).toBe(once.state.time.accumulatorFraction);
  });

  it('advances 24 game minutes per real second at 1x', () => {
    const result = advance(play(), 1_000);

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(queryTime(result.state).label).toBe('Day 1 00:24');
    }
  });

  it('keeps fractional milliseconds instead of truncating each sample', () => {
    const fractional = apply(
      play(),
      Array.from({ length: 120_000 }, () => 0.5),
    );
    const whole = apply(play(), [60_000]);

    expect(queryTime(fractional.state)).toEqual(queryTime(whole.state));
    expect(boundaryKeys(fractional.boundaries)).toEqual(boundaryKeys(whole.boundaries));
    expect(fractional.state.time.accumulatorUnits).toBe(whole.state.time.accumulatorUnits);
  });

  it('keeps a sub-millisecond remainder that an integer truncation would drop', () => {
    const partial = advance(play(), 0.4);

    expect(partial.ok).toBe(true);

    if (!partial.ok) {
      return;
    }

    expect(partial.state.time.minuteOfDay).toBe(0);
    expect(
      partial.state.time.accumulatorUnits > 0n || partial.state.time.accumulatorFraction > 0,
    ).toBe(true);

    const many = apply(
      play(),
      Array.from({ length: 1_000 }, () => 0.4),
    );
    expect(many.state.time.minuteOfDay).toBeGreaterThan(0);
  });
});

describe('time boundaries (SR-01-007, SIM-V03)', () => {
  it('does not emit the initial midnight and does not repeat a boundary while time stays there', () => {
    const initial = advance(play(), 0);

    expect(initial.ok).toBe(true);

    if (!initial.ok) {
      return;
    }

    expect(initial.boundaries).toEqual([]);

    const morning = advance(play(), 20_000);
    expect(morning.ok).toBe(true);

    if (!morning.ok) {
      return;
    }

    expect(boundaryKeys(morning.boundaries)).toEqual(['1 08:00']);

    const stayed = advance(morning.state, 0);
    expect(stayed.ok).toBe(true);

    if (stayed.ok) {
      expect(stayed.boundaries).toEqual([]);
    }
  });

  it('emits 23:00 and the following midnight once each, in that order', () => {
    const sleep = advance(play(), 57_500);

    expect(sleep.ok).toBe(true);

    if (!sleep.ok) {
      return;
    }

    expect(queryTime(sleep.state).label).toBe('Day 1 23:00');
    expect(boundaryKeys(sleep.boundaries)).toEqual(['1 08:00', '1 17:00', '1 23:00']);

    const midnight = advance(sleep.state, 2_500);

    expect(midnight.ok).toBe(true);

    if (midnight.ok) {
      expect(midnight.boundaries).toEqual([{ kind: '00:00', day: 2, minuteOfDay: 0 }]);
      expect(queryTime(midnight.state).label).toBe('Day 2 00:00');
    }
  });

  it('emits every daily boundary twice across two game days and skips none', () => {
    const twoDays = advance(play(), 120_000);

    expect(twoDays.ok).toBe(true);

    if (!twoDays.ok) {
      return;
    }

    expect(queryTime(twoDays.state).label).toBe('Day 3 00:00');
    expect(boundaryKeys(twoDays.boundaries)).toEqual([
      '1 08:00',
      '1 17:00',
      '1 23:00',
      '2 00:00',
      '2 08:00',
      '2 17:00',
      '2 23:00',
      '3 00:00',
    ]);
  });

  it('produces the same boundaries when a day is split around 23:00 and midnight', () => {
    const once = apply(play(), [60_000]);
    const split = apply(play(), [57_500, 2_500]);

    expect(boundaryKeys(split.boundaries)).toEqual(boundaryKeys(once.boundaries));
    expect(queryTime(split.state)).toEqual(queryTime(once.state));
  });
});

describe('pause, resume, and speed (SR-01-002, SR-01-003, SR-01-005, SIM-V02)', () => {
  it('does not move time while paused and continues from the stopped clock', () => {
    const partial = advance(play(), 1_000);

    expect(partial.ok).toBe(true);

    if (!partial.ok) {
      return;
    }

    const paused = pause(partial.state);
    const ignored = advance(paused.state, 60_000);

    expect(ignored.ok).toBe(true);

    if (!ignored.ok) {
      return;
    }

    expect(queryTime(ignored.state).label).toBe('Day 1 00:24');
    expect(ignored.state.time.accumulatorUnits).toBe(partial.state.time.accumulatorUnits);
    expect(ignored.boundaries).toEqual([]);

    const resumed = resume(ignored.state);
    const continued = advance(resumed.state, 1_000);

    expect(continued.ok).toBe(true);

    if (continued.ok) {
      expect(queryTime(continued.state).label).toBe('Day 1 00:48');
    }
  });

  it('rejects unsupported and invalid speeds without changing time or pause', () => {
    const paused = pause(play());
    const unsupported = setSpeed(paused.state, 3);
    const invalid = setSpeed(paused.state, Number.NaN);
    const negative = setSpeed(paused.state, -2);
    const infinite = setSpeed(paused.state, Number.POSITIVE_INFINITY);

    expect(unsupported).toMatchObject({ ok: false, reason: 'unsupported-speed' });
    expect(invalid).toMatchObject({ ok: false, reason: 'invalid-speed' });
    expect(negative).toMatchObject({ ok: false, reason: 'invalid-speed' });
    expect(infinite).toMatchObject({ ok: false, reason: 'invalid-speed' });

    for (const result of [unsupported, invalid, negative, infinite]) {
      expect(result.state.time).toEqual(paused.state.time);
    }
  });

  it('accepts a speed from the stage setting and does not unpause or jump', () => {
    const custom = createPlay({ ...MVP_STAGE, speeds: [1, 3] }, { playId: 'play-1' });
    const changed = setSpeed(pause(custom).state, 3);

    expect(changed.ok).toBe(true);

    if (changed.ok) {
      expect(changed.state.time.paused).toBe(true);
      expect(changed.state.time.speed).toBe(3);
      expect(queryTime(changed.state).label).toBe('Day 1 00:00');
    }

    expect(setSpeed(custom, 2)).toMatchObject({ ok: false, reason: 'unsupported-speed' });
  });

  it('keeps accumulated game time when the speed changes and applies only later time at the new speed', () => {
    const partial = advance(play(), 10);

    expect(partial.ok).toBe(true);

    if (!partial.ok) {
      return;
    }

    const changed = setSpeed(partial.state, 4);

    expect(changed.ok).toBe(true);

    if (!changed.ok) {
      return;
    }

    expect(changed.state.time.accumulatorUnits).toBe(partial.state.time.accumulatorUnits);
    expect(changed.state.time.accumulatorFraction).toBe(partial.state.time.accumulatorFraction);
    expect(changed.state.time.minuteOfDay).toBe(0);

    const later = advance(changed.state, 10);

    expect(later.ok).toBe(true);

    if (!later.ok) {
      return;
    }

    expect(later.state.time.minuteOfDay).toBe(1);
    expect(later.state.time.accumulatorUnits).toBe(25_000_000n);
  });

  it('scales a full day by the selected speed', () => {
    const doubled = setSpeed(play(), 2);
    const quadrupled = setSpeed(play(), 4);

    expect(doubled.ok && quadrupled.ok).toBe(true);

    if (!doubled.ok || !quadrupled.ok) {
      return;
    }

    const atTwo = advance(doubled.state, 30_000);
    const atFour = advance(quadrupled.state, 15_000);
    const atOne = advance(play(), 60_000);

    expect(atTwo.ok && atFour.ok && atOne.ok).toBe(true);

    if (!atTwo.ok || !atFour.ok || !atOne.ok) {
      return;
    }

    expect(queryTime(atTwo.state).label).toBe('Day 2 00:00');
    expect(queryTime(atFour.state).label).toBe('Day 2 00:00');
    expect(boundaryKeys(atTwo.boundaries)).toEqual(boundaryKeys(atOne.boundaries));
    expect(boundaryKeys(atFour.boundaries)).toEqual(boundaryKeys(atOne.boundaries));
  });

  it('holds the displayed clock while paused', () => {
    const moved = advance(play(), 1_000);

    expect(moved.ok).toBe(true);

    if (!moved.ok) {
      return;
    }

    const held = advance(pause(moved.state).state, 5_000);

    expect(held.ok).toBe(true);

    if (held.ok) {
      expect(queryTime(held.state).label).toBe('Day 1 00:24');
      expect(queryTime(held.state).paused).toBe(true);
    }
  });
});

describe('checkpoint cap', () => {
  it('reports the real milliseconds that land a 4x step on 08:00', () => {
    const opened = setSpeed(play({ ...MVP_STAGE, initialMinuteOfDay: 7 * 60 + 58 }), 4);

    expect(opened.ok).toBe(true);

    if (!opened.ok) {
      return;
    }

    const cap = realMillisecondsUntil(opened.state, 1, 8 * 60);
    expect(cap).not.toBeNull();

    if (cap === null) {
      return;
    }

    const capped = advance(opened.state, cap);
    const open = advance(opened.state, 1_000);

    expect(capped.ok).toBe(true);
    expect(open.ok).toBe(true);

    if (!capped.ok || !open.ok) {
      return;
    }

    expect(capped.state.time.day).toBe(1);
    expect(capped.state.time.minuteOfDay).toBe(8 * 60);
    expect(capped.boundaries.map((boundary) => boundary.kind)).toContain('08:00');
    expect(open.state.time.minuteOfDay).toBeGreaterThan(8 * 60);
  });
});

describe('invalid elapsed time', () => {
  it('rejects NaN, Infinity, and negative deltas without changing state', () => {
    const state = play();

    for (const delta of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1]) {
      const result = advance(state, delta);

      expect(result).toMatchObject({ ok: false, reason: 'invalid-delta' });
      expect(result.state).toBe(state);
    }
  });
});
