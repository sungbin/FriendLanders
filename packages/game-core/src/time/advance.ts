import { moveResidents } from '../resident/move';
import { addUnits, gameMillisecondsToUnits, unitsPerTick } from './scale';
import type { AdvanceResult, GameState, TimeBoundary, TimeBoundaryKind } from './types';

function boundaryKind(minuteOfDay: number): TimeBoundaryKind | null {
  if (minuteOfDay === 8 * 60) {
    return '08:00';
  }

  if (minuteOfDay === 17 * 60) {
    return '17:00';
  }

  if (minuteOfDay === 23 * 60) {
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
  const added = addUnits(
    state.time.accumulatorUnits,
    state.time.accumulatorFraction,
    converted.units,
    converted.fraction,
  );
  let units = added.units;
  let day = state.time.day;
  let minuteOfDay = state.time.minuteOfDay;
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
    ok: true,
    state: {
      ...state,
      residents: moveResidents(state, converted.units, converted.fraction),
      time: {
        ...state.time,
        day,
        minuteOfDay,
        accumulatorUnits: units,
        accumulatorFraction: added.fraction,
      },
    },
    boundaries,
  };
}
