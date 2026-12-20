import { CAMPFIRE_START } from '../life/campfire';
import { collectProduction } from '../production/trace';
import { pruneBlocks } from '../behavior/fingerprint';
import { runWorkFrame } from '../work/frame';
import { checkWorkInvariants } from '../behavior/invariants';
import { clock as workClock, crossing, exitStart } from '../labor/workplace';
import { queueShiftClockOut, stampSessions } from '../behavior/session';
import { soonestResidentArrival, soonestRunningLabor } from '../behavior/slice';
import { settleFoodSlice, soonestMealDelay } from '../food/progress';
import { settleLife, nextHomeDeparture } from '../life/advance';
import {
  inMinuteWindow,
  dayPhase,
  foodNightMinute,
  foodWakeMinute,
  releaseRestOccupancy,
  suspendForSleep,
} from '../labor/schedule';
import { judgePopulation } from '../population/judge';
import { settleHealth } from '../wellbeing/health';
import { settleCampaign } from '../campaign/progress';
import { checkLogisticsInvariants } from '../logistics/invariants';

import { moveResidents } from '../resident/move';
import { addUnits, gameMillisecondsToUnits, UNITS_PER_MILLISECOND, unitsPerTick } from './scale';
import type { AdvanceResult, GameState, TimeBoundary, TimeBoundaryKind, TimeState } from './types';

type Moment = { units: bigint; fraction: number };

const MINUTE_0800 = 8 * 60;

function clockSignals(stage: GameState['stage'], minute: number): TimeBoundaryKind[] {
  const signals: TimeBoundaryKind[] = [];
  if (stage.workStartMinute !== stage.workEndMinute) {
    if (minute === stage.workStartMinute)
      signals.push(minute === MINUTE_0800 ? '08:00' : 'work-start');
    if (minute === stage.workEndMinute) signals.push(minute === 17 * 60 ? '17:00' : 'work-end');
  }
  if (minute === foodNightMinute(stage)) signals.push('23:00');
  if (minute === foodWakeMinute(stage) && foodWakeMinute(stage) !== MINUTE_0800) {
    signals.push('work-start');
  }
  if (minute === 0) signals.push('00:00');
  return signals;
}

export function advance(state: GameState, deltaMs: number): AdvanceResult {
  if (!Number.isFinite(deltaMs) || deltaMs < 0) {
    return { ok: false, state, boundaries: [], reason: 'invalid-delta' };
  }

  if (deltaMs === 0 || state.time.paused) {
    return { ok: true, state, boundaries: [] };
  }

  const gameMs = deltaMs * state.time.speed;
  const converted = gameMillisecondsToUnits(gameMs);

  if (!Number.isFinite(gameMs) || converted === null) {
    return { ok: false, state, boundaries: [], reason: 'invalid-delta' };
  }

  return advanceUnits(state, converted);
}

export function automaticSleep(state: GameState): boolean {
  return inMinuteWindow(
    state.time.minuteOfDay,
    state.stage.sleepStartMinute,
    state.stage.sleepEndMinute,
  );
}
export function playbackRate(state: GameState): number {
  return automaticSleep(state) ? (state.stage.sleepPlaybackRate ?? 4) : state.time.speed;
}

// Convert only unspent time. Keep whole units exact even across multiple days.
function rescale(moment: Moment, from: number, to: number): Moment {
  if (from === to) return moment;
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to)) {
    const amount = ((Number(moment.units) + moment.fraction) * to) / from;
    return { units: BigInt(Math.floor(amount)), fraction: amount % 1 };
  }
  const numerator = moment.units * BigInt(to);
  const tail = (Number(numerator % BigInt(from)) + moment.fraction * to) / from;
  return { units: numerator / BigInt(from) + BigInt(Math.floor(tail)), fraction: tail % 1 };
}

export function advancePlayback(state: GameState, deltaMs: number): AdvanceResult {
  if (state.time.paused || state.stage.sleepStartMinute === state.stage.sleepEndMinute)
    return advance(state, deltaMs);
  const initial = gameMillisecondsToUnits(deltaMs * playbackRate(state));
  if (!initial) return { ok: false, state, boundaries: [], reason: 'invalid-delta' };
  let left = initial;
  const boundaries: TimeBoundary[] = [];
  const tick = unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay);
  while (isPositive(left)) {
    const rate = playbackRate(state);
    const target = automaticSleep(state)
      ? state.stage.sleepEndMinute
      : state.stage.sleepStartMinute;
    const time = state.time;
    const until = unitsForMinutes(
      minutesUntil(time.minuteOfDay, target),
      time.accumulatorUnits,
      time.accumulatorFraction,
      tick,
    );
    const step = earlier(left, until) ? left : until;
    const result = advanceUnits(state, step);
    if (!result.ok) return result;
    state = result.state;
    boundaries.push(...result.boundaries);
    left = rescale(
      subtractMoment(left.units, left.fraction, step.units, step.fraction),
      rate,
      playbackRate(state),
    );
  }
  return { ok: true, state, boundaries };
}

function advanceUnits(state: GameState, converted: Moment): AdvanceResult {
  const tickUnits = unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay);
  const boundaries: TimeBoundary[] = [];
  let current = settleFoodSlice(state, 'open');
  let budget: Moment = { units: converted.units, fraction: converted.fraction };
  let zeroTimePasses = 0;

  // Bound only transitions that consume no time. A long legitimate advance
  // may contain many thousands of arrivals or minute boundaries.
  while (isPositive(budget)) {
    const delay = soonestMealDelay(current);

    if (delay !== null && !isPositive(delay)) {
      const settled = settleFoodSlice(current, 'open');

      if (settled === current || ++zeroTimePasses > 10000) {
        throw new Error('Meal transition did not consume time or settle');
      }

      current = settled;
      continue;
    }

    zeroTimePasses = 0;
    const phaseBefore = dayPhase(current.stage, current.time.minuteOfDay);

    if (phaseBefore !== 'work') {
      current = settleLife(current, true);
    } else {
      current = settleLife(current, false);
    }

    current = runWorkFrame(queueShiftClockOut(current), 0n, 0, 'open');

    const boundary = unitsUntilScheduleBoundary(current, tickUnits);
    let cut = budget;
    let slice: '08:00' | 'shift' | '23:00' | 'open' = 'open';

    if (!earlier(cut, boundary.moment)) {
      cut = boundary.moment;
      slice = boundary.kind;
    }

    if (delay !== null && earlier(delay, cut)) {
      cut = delay;
      slice = 'open';
    }

    const arrival = soonestResidentArrival(current);
    if (arrival !== null && earlier(arrival, cut)) {
      cut = arrival;
      slice = 'open';
    }

    const running = soonestRunningLabor(current);
    if (running !== null && earlier(running, cut)) {
      cut = running;
      slice = 'open';
    }

    const now = workClock(current);
    function event(at: number) {
      if (at <= now) return;
      const duration = unitsForMinutes(
        at - now,
        current.time.accumulatorUnits,
        current.time.accumulatorFraction,
        tickUnits,
      );
      if (earlier(duration, cut)) {
        cut = duration;
        slice = 'open';
      }
    }
    if (phaseBefore === 'rest' && current.campfires?.some((fire) => fire.on)) {
      event(now - current.time.minuteOfDay + CAMPFIRE_START);
    }
    for (const meal of current.food.residents) event(meal.hungryAt);
    for (const pot of current.nursery?.pots ?? []) {
      if (pot.phase === 'growing' && pot.sownAt !== null) {
        const species = current.stage.treeCatalog.find((c) => c.speciesId === pot.speciesId);
        if (species) event(pot.sownAt + species.growthGameMinutes);
      }
    }
    for (const v of current.workplaceVisits ?? []) {
      if (v.ready) continue;
      for (const t of [crossing, exitStart, exitStart + crossing]) event(v.entered + t);
    }
    for (const p of current.agriculture.plots) {
      if (p.phase === 'growing' && p.sownAt !== null)
        event(
          p.sownAt +
            (current.stage.cropCatalog.find((c) => c.cropId === p.cropId)?.growthGameMinutes ?? 0),
        );
    }
    for (const t of current.forestry.trees) {
      if (t.phase === 'growing')
        event(
          t.plantedAt +
            (current.stage.treeCatalog.find((c) => c.speciesId === t.speciesId)
              ?.growthGameMinutes ?? 0),
        );
      if (t.fruitReadyAt !== null) event(t.fruitReadyAt);
    }
    // Sleeping residents and stationary villages only need real deadlines.
    // Wander decisions still have a per-minute cadence.
    if (phaseBefore === 'rest' && current.stage.lifeWanderRadius === 0) {
      const due = nextHomeDeparture(current);
      if (due !== null) event(now + due);
    }
    if (phaseBefore === 'rest' && current.stage.lifeWanderRadius !== 0) {
      const minuteCap = unitsForMinutes(
        1,
        current.time.accumulatorUnits,
        current.time.accumulatorFraction,
        tickUnits,
      );

      if (earlier(minuteCap, cut)) {
        cut = minuteCap;
        slice = 'open';
      }
    }

    if (!isPositive(cut)) {
      throw new Error('Non-positive simulation slice');
    }

    const clock = advanceClock(current.stage, current.time, cut, tickUnits);
    current = {
      ...current,
      residents: moveResidents(current, cut.units, cut.fraction),
      time: clock.time,
    };
    boundaries.push(...clock.boundaries);
    budget = subtractMoment(budget.units, budget.fraction, cut.units, cut.fraction);
    current = runWorkFrame(current, cut.units, cut.fraction, 'progress');

    const phaseAfter = dayPhase(current.stage, current.time.minuteOfDay);

    if (phaseAfter !== 'work') {
      current = queueShiftClockOut(current);
    }

    if (phaseAfter === 'sleep') {
      current = settleLife(suspendForSleep(current), false);
    } else if (phaseAfter === 'rest') {
      current = settleLife(releaseRestOccupancy(current), true);
    } else if (phaseAfter === 'work') {
      current = settleLife(current, false);
    }

    const foodSlice = slice === '08:00' || slice === '23:00' ? slice : 'open';
    current = settleFoodSlice(current, foodSlice);

    if (slice === '08:00') {
      current = settleHealth(current);
      current = judgePopulation(current);
    }

    current = settleCampaign(current);
  }

  if (dayPhase(current.stage, current.time.minuteOfDay) !== 'work') {
    current = runWorkFrame(queueShiftClockOut(current), 0n, 0, 'settle');
  }

  const phase = dayPhase(current.stage, current.time.minuteOfDay);

  if (phase === 'rest') {
    current = settleLife(releaseRestOccupancy(current), true);
  } else if (phase === 'sleep') {
    current = settleLife(suspendForSleep(current), false);
  } else {
    current = settleLife(current, true);
  }

  const finished = settleCampaign(stampSessions(pruneBlocks(current)));
  const violations = checkLogisticsInvariants(finished);
  const workViolations = checkWorkInvariants(finished);

  if (workViolations.length > 0) {
    throw new Error(workViolations[0] ?? 'work invariant');
  }

  if (violations.length > 0) {
    const first = violations[0];
    throw new Error(`${first?.id ?? 'INV-LOG'}: ${first?.detail ?? 'invariant'}`);
  }

  return { ok: true, state: finished, boundaries };
}

function unitsUntilScheduleBoundary(
  state: GameState,
  tickUnits: bigint,
): { kind: '08:00' | 'shift' | '23:00'; moment: Moment } {
  const minute = state.time.minuteOfDay;
  const candidates: { kind: '08:00' | 'shift' | '23:00'; minutes: number }[] = [
    { kind: '08:00', minutes: minutesUntil(minute, foodWakeMinute(state.stage)) },
    { kind: 'shift', minutes: minutesUntil(minute, state.stage.workEndMinute) },
    { kind: '23:00', minutes: minutesUntil(minute, foodNightMinute(state.stage)) },
  ];
  // Additional cuts only drive scheduling. Keep food and daily clock signals separate.
  for (const minuteOfShift of [
    state.stage.workStartMinute,
    state.stage.sleepEndMinute,
    ...state.stage.laborCatalog.flatMap((job) =>
      job.shift ? [job.shift.start, job.shift.end] : [],
    ),
  ]) {
    candidates.push({ kind: 'shift', minutes: minutesUntil(minute, minuteOfShift) });
  }
  const soonest = Math.min(...candidates.map((item) => item.minutes));
  const due = candidates.filter((item) => item.minutes === soonest);
  const kind = due.some((item) => item.kind === '23:00')
    ? '23:00'
    : due.some((item) => item.kind === '08:00')
      ? '08:00'
      : 'shift';

  return {
    kind,
    moment: unitsForMinutes(
      soonest,
      state.time.accumulatorUnits,
      state.time.accumulatorFraction,
      tickUnits,
    ),
  };
}

export function realMillisecondsUntil(
  state: GameState,
  day: number,
  minuteOfDay: number,
): number | null {
  if (!Number.isSafeInteger(day) || !Number.isSafeInteger(minuteOfDay)) {
    return null;
  }

  if (minuteOfDay < 0 || minuteOfDay >= 1_440 || state.time.speed <= 0) {
    return null;
  }

  const ahead = day * 1_440 + minuteOfDay - (state.time.day * 1_440 + state.time.minuteOfDay);

  if (ahead <= 0) {
    return null;
  }

  const moment = unitsForMinutes(
    ahead,
    state.time.accumulatorUnits,
    state.time.accumulatorFraction,
    unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay),
  );
  // Exact whole milliseconds need no rounding guard. Adding half a unit here
  // can leave the remainder just below a tick after a caller splits a frame.
  if (moment.fraction === 0 && Number.isSafeInteger(state.time.speed)) {
    const perMs = UNITS_PER_MILLISECOND * BigInt(state.time.speed);
    if (moment.units % perMs === 0n) return Number(moment.units / perMs);
  }
  const gameMs = (Number(moment.units) + moment.fraction + 0.5) / Number(UNITS_PER_MILLISECOND);

  return gameMs / state.time.speed;
}

function minutesUntil(minuteOfDay: number, target: number): number {
  if (target > minuteOfDay) {
    return target - minuteOfDay;
  }

  return 1_440 - minuteOfDay + target;
}

function unitsForMinutes(
  minutes: number,
  accumulatorUnits: bigint,
  accumulatorFraction: number,
  tickUnits: bigint,
): Moment {
  const first = remainderOfTick(accumulatorUnits, accumulatorFraction, tickUnits);

  if (minutes <= 1) {
    return first;
  }

  return addMoment(first, { units: BigInt(minutes - 1) * tickUnits, fraction: 0 });
}

function remainderOfTick(
  accumulatorUnits: bigint,
  accumulatorFraction: number,
  tickUnits: bigint,
): Moment {
  let units = tickUnits - accumulatorUnits;
  let fraction = -accumulatorFraction;

  if (fraction < 0) {
    units -= 1n;
    fraction += 1;
  }

  return { units, fraction };
}

function advanceClock(
  stage: GameState['stage'],
  time: TimeState,
  added: Moment,
  tickUnits: bigint,
): { time: TimeState; boundaries: TimeBoundary[] } {
  const sum = addUnits(
    time.accumulatorUnits,
    time.accumulatorFraction,
    added.units,
    added.fraction,
  );
  let units = sum.units;
  let day = time.day;
  let minuteOfDay = time.minuteOfDay;
  const boundaries: TimeBoundary[] = [];

  while (units >= tickUnits) {
    units -= tickUnits;

    if (minuteOfDay < 1_439) {
      minuteOfDay += 1;
    } else {
      day += 1;
      minuteOfDay = 0;
    }
    for (const kind of clockSignals(stage, minuteOfDay))
      boundaries.push({ kind, day, minuteOfDay });
  }

  return {
    time: {
      ...time,
      day,
      minuteOfDay,
      accumulatorUnits: units,
      accumulatorFraction: sum.fraction,
    },
    boundaries,
  };
}

function addMoment(left: Moment, right: Moment): Moment {
  const sum = addUnits(left.units, left.fraction, right.units, right.fraction);
  return { units: sum.units, fraction: sum.fraction };
}

function subtractMoment(
  haveUnits: bigint,
  haveFraction: number,
  subUnits: bigint,
  subFraction: number,
): Moment {
  let units = haveUnits - subUnits;
  let fraction = haveFraction - subFraction;

  if (fraction < 0) {
    units -= 1n;
    fraction += 1;
  }

  if (fraction >= 1) {
    units += 1n;
    fraction -= 1;
  }

  return { units, fraction };
}

function earlier(left: Moment, right: Moment): boolean {
  return left.units < right.units || (left.units === right.units && left.fraction < right.fraction);
}

function isPositive(moment: Moment): boolean {
  return moment.units > 0n || (moment.units === 0n && moment.fraction > 0);
}

export function advanceWithProductionTrace(state: GameState, deltaMs: number) {
  return collectProduction(() => advance(state, deltaMs));
}
