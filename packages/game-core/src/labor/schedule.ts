import { holdsMealTask } from '../food/progress';
import { assignHaulResident } from '../logistics/inbound-queue';
import { stopAt } from '../resident/move';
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
 * Rest keeps an acquired carry walking toward its deposit.
 * An unacquired haul releases the worker and keeps the task, reservation, and FIFO sequence.
 * Labor facility assignment is left untouched.
 */
export function releaseRestOccupancy(state: GameState): GameState {
  if (dayPhase(state.stage, state.time.minuteOfDay) !== 'rest') {
    return state;
  }

  let current = state;

  for (const resident of state.residents) {
    if (isCarrying(current, resident.id) || !holdsWork(current, resident.id)) {
      continue;
    }

    current = releaseUnacquired(current, resident.id);

    if (!holdsMealTask(current, resident.id)) {
      current = stopMoving(current, resident.id);
    }
  }

  return current;
}

/** Sleep stops carry walks as well as unfinished work. Home walks are stopped by the caller. */
export function suspendForSleep(state: GameState): GameState {
  if (dayPhase(state.stage, state.time.minuteOfDay) !== 'sleep') {
    return state;
  }

  let current = state;

  for (const resident of state.residents) {
    if (isCarrying(current, resident.id)) {
      current = stopMoving(current, resident.id);
      continue;
    }

    if (!holdsWork(current, resident.id)) {
      continue;
    }

    current = releaseUnacquired(current, resident.id);

    if (!holdsMealTask(current, resident.id)) {
      current = stopMoving(current, resident.id);
    }
  }

  return current;
}

function holdsWork(state: GameState, residentId: string): boolean {
  return (
    state.logistics.activities.some((activity) => activity.residentId === residentId) ||
    state.logistics.recoveryHauls.some((haul) => haul.residentId === residentId) ||
    state.forestry.tasks.some((task) => task.residentId === residentId) ||
    state.agriculture.tasks.some((task) => task.residentId === residentId) ||
    state.production.tasks.some((task) => task.residentId === residentId) ||
    state.constructionProgress.tasks.some((task) => task.residentId === residentId)
  );
}

function isCarrying(state: GameState, residentId: string): boolean {
  return (
    state.logistics.carries.some((carry) => carry.residentId === residentId) ||
    state.forestry.carries.some((carry) => carry.residentId === residentId) ||
    state.agriculture.carries.some((carry) => carry.residentId === residentId) ||
    state.production.carries.some((carry) => carry.residentId === residentId) ||
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId)
  );
}

function releaseUnacquired(state: GameState, residentId: string): GameState {
  const haulIds = new Set<string>();

  for (const activity of state.logistics.activities) {
    if (activity.residentId === residentId) {
      haulIds.add(activity.id);
    }
  }

  for (const task of state.forestry.tasks) {
    if (task.residentId === residentId) {
      haulIds.add(task.id);
    }
  }

  for (const task of state.agriculture.tasks) {
    if (task.residentId === residentId && task.haulTaskId !== null) {
      haulIds.add(task.haulTaskId);
    }
  }

  for (const task of state.production.tasks) {
    if (task.residentId === residentId) {
      haulIds.add(task.id);
    }
  }

  for (const haul of state.logistics.recoveryHauls) {
    if (haul.residentId === residentId) {
      haulIds.add(haul.id);
    }
  }

  let current = state;

  for (const haulId of haulIds) {
    current = assignHaulResident(current, haulId, null);
  }

  return {
    ...current,
    logistics: {
      ...current.logistics,
      activities: current.logistics.activities.map((activity) =>
        haulIds.has(activity.id) &&
        activity.residentId === null &&
        activity.phase !== 'to-storage' &&
        activity.phase !== 'awaiting-storage'
          ? { ...activity, phase: 'awaiting-capacity' }
          : activity,
      ),
      recoveryHauls: current.logistics.recoveryHauls.map((haul) =>
        haulIds.has(haul.id) && haul.residentId === null && haul.phase !== 'to-storage'
          ? { ...haul, phase: 'awaiting-capacity', approachX: null, approachY: null }
          : haul,
      ),
    },
    agriculture: {
      ...current.agriculture,
      tasks: current.agriculture.tasks.map((task) =>
        task.residentId === residentId && task.haulTaskId === null
          ? { ...task, residentId: null }
          : task,
      ),
    },
    constructionProgress: {
      ...current.constructionProgress,
      tasks: current.constructionProgress.tasks.filter((task) => task.residentId !== residentId),
    },
  };
}

function stopMoving(state: GameState, residentId: string): GameState {
  const resident = state.residents.find((item) => item.id === residentId);

  if (
    resident === undefined ||
    (resident.status === 'idle' && resident.nextCell === null && resident.path.length === 0)
  ) {
    return state;
  }

  return {
    ...state,
    residents: state.residents.map((item) =>
      item.id === residentId ? stopAt(item, item.cell.x, item.cell.y) : item,
    ),
  };
}
