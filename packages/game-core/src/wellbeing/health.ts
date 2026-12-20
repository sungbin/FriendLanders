import type { GameState } from '../time/types';
import { queryHappiness, queryMealMood } from './query';
import { clampScore, happinessSettings } from './settings';
import type { HealthState, ResidentHealth } from './types';

export function emptyHealthState(): HealthState {
  return { residents: [], lastSettledDay: 0 };
}

export function createHealthState(state: GameState): HealthState {
  const health = happinessSettings(state.stage).defaultHealth;
  return {
    residents: state.residents.map((resident) => ({ residentId: resident.id, health })),
    lastSettledDay: 0,
  };
}

/** Missing records from an older save start at the default health. */
export function ensureHealth(state: GameState): GameState {
  const current = state.health ?? emptyHealthState();
  const living = new Set(state.residents.map((resident) => resident.id));
  const kept = current.residents.filter((record) => living.has(record.residentId));
  const known = new Set(kept.map((record) => record.residentId));
  const fallback = happinessSettings(state.stage).defaultHealth;
  const added = state.residents
    .filter((resident) => !known.has(resident.id))
    .map((resident) => ({ residentId: resident.id, health: fallback }));

  if (
    state.health !== undefined &&
    added.length === 0 &&
    kept.length === current.residents.length
  ) {
    return state;
  }

  return {
    ...state,
    health: {
      lastSettledDay: current.lastSettledDay,
      residents: [...kept, ...added].map((record) => ({
        residentId: record.residentId,
        health: clampScore(record.health),
      })),
    },
  };
}

export function residentHealth(state: GameState, residentId: string): number {
  const record = state.health?.residents.find((item) => item.residentId === residentId);
  return record === undefined
    ? happinessSettings(state.stage).defaultHealth
    : clampScore(record.health);
}

export function addResidentHealth(state: GameState, residentId: string): GameState {
  const ready = ensureHealth(state);

  if (ready.health?.residents.some((record) => record.residentId === residentId)) {
    return ready;
  }

  return {
    ...ready,
    health: {
      lastSettledDay: ready.health?.lastSettledDay ?? 0,
      residents: [
        ...(ready.health?.residents ?? []),
        { residentId, health: happinessSettings(ready.stage).defaultHealth },
      ],
    },
  };
}

export function removeResidentHealth(state: GameState, residentId: string): GameState {
  if (state.health === undefined) {
    return state;
  }

  return {
    ...state,
    health: {
      ...state.health,
      residents: state.health.residents.filter((record) => record.residentId !== residentId),
    },
  };
}

/**
 * One morning settlement. A second call on the same day is ignored.
 * Health 0 does not kill, and starvation still uses the meal clock.
 */
export function settleHealth(state: GameState): GameState {
  const ready = ensureHealth(state);

  if (ready.health?.lastSettledDay === ready.time.day) {
    return ready;
  }

  const settings = happinessSettings(ready.stage);
  const happinessDelta = queryHappiness(ready).healthDelta;
  const residents: ResidentHealth[] = ready.residents.map((resident) => {
    const mood = queryMealMood(ready, resident.id);
    const mealDelta = settings.mealHealth[mood];
    return {
      residentId: resident.id,
      health: clampScore(residentHealth(ready, resident.id) + happinessDelta + mealDelta),
    };
  });

  return {
    ...ready,
    health: {
      lastSettledDay: ready.time.day,
      residents,
    },
  };
}
