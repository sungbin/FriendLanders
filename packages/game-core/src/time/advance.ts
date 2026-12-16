import { advanceAgriculture } from '../agriculture/progress';
import { advanceForestry, releaseForMeals } from '../forestry/progress';
import { advanceConstruction } from '../construction/progress';
import { settleFoodSlice, soonestMealDelay } from '../food/progress';
import { advanceHaul } from '../logistics/advance-haul';
import { advanceProduction } from '../production/progress';
import { moveResidents } from '../resident/move';
import { addUnits, gameMillisecondsToUnits, unitsPerTick } from './scale';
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

    const boundary = unitsUntilFoodBoundary(current.time, tickUnits);
    let cut = budget;
    let slice: '08:00' | '23:00' | 'open' = 'open';

    if (!earlier(cut, boundary.moment)) {
      cut = boundary.moment;
      slice = boundary.kind;
    }

    if (delay !== null && earlier(delay, cut)) {
      cut = delay;
      slice = 'open';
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
    current = settleFoodSlice(current, slice === 'open' ? 'open' : slice);
  }

  return {
    ok: true,
    state: advanceForestry(
      advanceAgriculture(
        advanceProduction(
          advanceConstruction(
            advanceHaul(current, converted.units, converted.fraction),
            converted.units,
            converted.fraction,
          ),
          converted.units,
          converted.fraction,
        ),
      ),
    ),
    boundaries,
  };
}

function unitsUntilFoodBoundary(
  time: TimeState,
  tickUnits: bigint,
): { kind: '08:00' | '23:00'; moment: Moment } {
  const toMorning = minutesUntil(time.minuteOfDay, MINUTE_0800);
  const toNight = minutesUntil(time.minuteOfDay, MINUTE_2300);
  const minutes = Math.min(toMorning, toNight);

  return {
    kind: toMorning <= toNight ? '08:00' : '23:00',
    moment: unitsForMinutes(minutes, time.accumulatorUnits, time.accumulatorFraction, tickUnits),
  };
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
