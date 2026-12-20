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

/** Empty sleep keeps the previous 08:00 food judgment used by duty fixtures. */
export function foodWakeMinute(stage: StageDefinition): number {
  return stage.sleepStartMinute === stage.sleepEndMinute ? 8 * 60 : stage.sleepEndMinute;
}

/** Empty sleep keeps the previous 23:00 meal cutoff used by duty fixtures. */
export function foodNightMinute(stage: StageDefinition): number {
  return stage.sleepStartMinute === stage.sleepEndMinute ? 23 * 60 : stage.sleepStartMinute;
}

export function mealWindowOpen(stage: StageDefinition, minuteOfDay: number): boolean {
  if (stage.sleepStartMinute === stage.sleepEndMinute) {
    return minuteOfDay >= 8 * 60 && minuteOfDay < 23 * 60;
  }

  return !inMinuteWindow(minuteOfDay, stage.sleepStartMinute, stage.sleepEndMinute);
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

export function environmentPhase(stage: StageDefinition, minute: number): 'day' | 'night' {
  const { start, end } = stage.daylight ?? { start: 360, end: 1140 };
  return inMinuteWindow(minute, start, end) ? 'day' : 'night';
}
export function facilityPhase(state: GameState, id: string): DayPhase {
  const {
    stage,
    time: { minuteOfDay: t },
  } = state;
  const site = state.construction.facilities.find((f) => f.id === id);
  const shift = stage.laborCatalog.find((job) => job.facilityKind === site?.kind)?.shift;
  if (!shift) return dayPhase(stage, t);
  if (inMinuteWindow(t, shift.start, shift.end)) return 'work';
  return inMinuteWindow(t, stage.sleepStartMinute, stage.sleepEndMinute) ? 'sleep' : 'rest';
}
export function residentPhase(state: GameState, id: string): DayPhase {
  const job = state.labor.facilities.find((f) => f.generalAssignedIds.includes(id));
  return job ? facilityPhase(state, job.facilityId) : dayPhase(state.stage, state.time.minuteOfDay);
}
export function anyShift(state: GameState): boolean {
  return (
    laborAllowed(state) ||
    state.labor.facilities.some((f) => facilityPhase(state, f.facilityId) === 'work')
  );
}
