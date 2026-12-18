import type { GameState, StageDefinition } from '../time/types';

/** Derived from the clock and the stage schedule. It is not stored on a resident. */
export type DayPhase = 'work' | 'rest' | 'sleep';

/** Half-open minute span. A start later than the end crosses midnight. */
export function inMinuteWindow(minute: number, start: number, end: number): boolean {
  if (start === end) {
    return false;
  }

  if (start < end) {
    return minute >= start && minute < end;
  }

  return minute >= start || minute < end;
}

export function dayPhase(stage: StageDefinition, minuteOfDay: number): DayPhase {
  if (inMinuteWindow(minuteOfDay, stage.workStartMinute, stage.workEndMinute)) {
    return 'work';
  }

  if (inMinuteWindow(minuteOfDay, stage.sleepStartMinute, stage.sleepEndMinute)) {
    return 'sleep';
  }

  return 'rest';
}

export function laborAllowed(state: GameState): boolean {
  return dayPhase(state.stage, state.time.minuteOfDay) === 'work';
}

/**
 * I1. 17:00 does not clear a unit that already started.
 * New labor is refused by `canStartNewUnit`.
 */
export function releaseRestOccupancy(state: GameState): GameState {
  return state;
}

/**
 * I1. 23:00 does not stop a unit that already started.
 * New labor, meals, and wandering stay closed by the phase checks.
 */
export function suspendForSleep(state: GameState): GameState {
  return state;
}
