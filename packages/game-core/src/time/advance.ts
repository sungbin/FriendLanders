import { advanceAgriculture } from '../agriculture/progress';
import { advanceForestry, releaseForMeals } from '../forestry/progress';
import { advanceConstruction, continueConstructionCarries } from '../construction/progress';
import { settleFoodSlice, soonestMealDelay } from '../food/progress';
import { settleLife, yieldWanderToWork } from '../life/advance';
import { rebalanceLabor } from '../labor/commands';
import { dayPhase, releaseRestOccupancy, suspendForSleep } from '../labor/schedule';
import { grantGrownEligibility, judgePopulation } from '../population/judge';
import {
  advanceRecovery,
  continueRecoveryDeposits,
  queueRecoveryWaits,
} from '../logistics/advance-recovery';
import { advanceHaul } from '../logistics/advance-haul';
import { checkLogisticsInvariants } from '../logistics/invariants';
import { assignInboundWorkers } from '../logistics/schedule-inbound';
import { advanceProduction, continueProductionCarries } from '../production/progress';
import { moveResidents } from '../resident/move';
import { addUnits, gameMillisecondsToUnits, UNITS_PER_MILLISECOND, unitsPerTick } from './scale';
import type { AdvanceResult, GameState, TimeBoundary, TimeBoundaryKind, TimeState } from './types';

type Moment = { units: bigint; fraction: number };

const MINUTE_0800 = 8 * 60;
const MINUTE_2300 = 23 * 60;

function boundaryKind(minuteOfDay: number): TimeBoundaryKind | null {
  if (minuteOfDay === MINUTE_0800) {
    return '08:00';
  }

  if (minuteOfDay === 17 * 60) {
    return '17:00';
  }

  if (minuteOfDay === MINUTE_2300) {
    return '23:00';
  }

  return null;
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

  const tickUnits = unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay);
  const boundaries: TimeBoundary[] = [];
  let current = settleFoodSlice(releaseForMeals(state), 'open');
  let budget: Moment = { units: converted.units, fraction: converted.fraction };
  let labor: Moment = { units: 0n, fraction: 0 };
  let sawOffDuty = dayPhase(current.stage, current.time.minuteOfDay) !== 'work';
  let guard = 0;

  while (isPositive(budget) && guard < 10_000) {
    guard += 1;
    const delay = soonestMealDelay(current);

    if (delay !== null && !isPositive(delay)) {
      const settled = settleFoodSlice(current, 'open');

      if (settled === current) {
        break;
      }

      current = settled;
      continue;
    }

    const phaseBefore = dayPhase(current.stage, current.time.minuteOfDay);

    if (phaseBefore !== 'work') {
      current = settleLife(current, true);
    } else {
      current = settleLife(current, false);
    }

    const boundary = unitsUntilScheduleBoundary(current, tickUnits);
    let cut = budget;
    let slice: '08:00' | '17:00' | '23:00' | 'open' = 'open';

    if (!earlier(cut, boundary.moment)) {
      cut = boundary.moment;
      slice = boundary.kind;
    }

    if (delay !== null && earlier(delay, cut)) {
      cut = delay;
      slice = 'open';
    }

    // Rest and sleep settle every game minute so a long frame still reaches the same
    // pose at 23:00, 00:00, and 08:00. Work stays one slice so a haul is not restarted.
    if (phaseBefore !== 'work') {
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
      break;
    }

    const clock = advanceClock(current.time, cut, tickUnits);
    current = {
      ...current,
      residents: moveResidents(current, cut.units, cut.fraction),
      time: clock.time,
    };
    boundaries.push(...clock.boundaries);
    budget = subtractMoment(budget.units, budget.fraction, cut.units, cut.fraction);

    if (phaseBefore === 'work') {
      labor = addMoment(labor, cut);
    } else {
      sawOffDuty = true;
    }

    const phaseAfter = dayPhase(current.stage, current.time.minuteOfDay);

    if (phaseAfter !== 'work') {
      sawOffDuty = true;
    }

    if (phaseAfter === 'sleep') {
      current = settleLife(suspendForSleep(current), false);
    } else if (phaseAfter === 'rest') {
      current = settleLife(continueDeposits(releaseRestOccupancy(current)), true);
    } else if (phaseAfter === 'work') {
      current = settleLife(current, false);
    }

    const foodSlice = slice === '08:00' || slice === '23:00' ? slice : 'open';
    current = settleFoodSlice(current, foodSlice);

    if (slice === '08:00') {
      current = judgePopulation(current);
    }
  }

  const worked = labor.units > 0n || labor.fraction > 0;
  current = sawOffDuty
    ? applyLaborModules(yieldWanderToWork(current), labor.units, labor.fraction, worked)
    : applyLaborModules(yieldWanderToWork(current), converted.units, converted.fraction, true);

  const phase = dayPhase(current.stage, current.time.minuteOfDay);

  if (phase === 'rest') {
    current = settleLife(continueDeposits(releaseRestOccupancy(current)), true);
  } else if (phase === 'sleep') {
    current = settleLife(suspendForSleep(current), false);
  } else {
    current = settleLife(current, true);
  }

  const finished = current;
  const violations = checkLogisticsInvariants(finished);

  if (violations.length > 0) {
    const first = violations[0];
    throw new Error(`${first?.id ?? 'INV-LOG'}: ${first?.detail ?? 'invariant'}`);
  }

  return { ok: true, state: finished, boundaries };
}

function openLabor(state: GameState): GameState {
  const granted = grantGrownEligibility(state);
  const balanced = rebalanceLabor(granted);
  return balanced.ok ? balanced.state : granted;
}

function continueDeposits(state: GameState): GameState {
  return continueRecoveryDeposits(
    continueProductionCarries(
      continueConstructionCarries(
        advanceAgriculture(advanceForestry(advanceHaul(state, 0n, 0, false), false), false),
      ),
    ),
  );
}

function applyLaborModules(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
  onDuty: boolean,
): GameState {
  const ready = dayPhase(state.stage, state.time.minuteOfDay) === 'work' ? openLabor(state) : state;

  if (!onDuty) {
    return advanceAgriculture(advanceForestry(ready, false), false);
  }

  return advanceRecovery(
    advanceForestry(
      advanceAgriculture(
        advanceProduction(
          advanceConstruction(
            advanceHaul(
              assignInboundWorkers(queueRecoveryWaits(ready)),
              elapsedUnits,
              elapsedFraction,
            ),
            elapsedUnits,
            elapsedFraction,
          ),
          elapsedUnits,
          elapsedFraction,
        ),
        true,
      ),
      true,
    ),
  );
}

function unitsUntilScheduleBoundary(
  state: GameState,
  tickUnits: bigint,
): { kind: '08:00' | '17:00' | '23:00'; moment: Moment } {
  const minute = state.time.minuteOfDay;
  const candidates: { kind: '08:00' | '17:00' | '23:00'; minutes: number }[] = [
    { kind: '08:00', minutes: minutesUntil(minute, MINUTE_0800) },
    { kind: '17:00', minutes: minutesUntil(minute, state.stage.workEndMinute) },
    { kind: '23:00', minutes: minutesUntil(minute, state.stage.sleepStartMinute) },
  ];
  const soonest = Math.min(...candidates.map((item) => item.minutes));
  const due = candidates.filter((item) => item.minutes === soonest);
  const kind = due.some((item) => item.kind === '23:00')
    ? '23:00'
    : due.some((item) => item.kind === '08:00')
      ? '08:00'
      : '17:00';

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
      const kind = boundaryKind(minuteOfDay);

      if (kind !== null) {
        boundaries.push({ kind, day, minuteOfDay });
      }
    } else {
      day += 1;
      minuteOfDay = 0;
      boundaries.push({ kind: '00:00', day, minuteOfDay });
    }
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
