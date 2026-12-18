import { holdsMealTask } from '../food/progress';
import { dayPhase } from '../labor/schedule';
import type { Resident } from '../resident/types';
import type { GameState } from '../time/types';
import type { LifeActivity, LifePose, ResidentLife } from './types';

/** True when the current journey already ends on this cell, so the step must not restart. */
export function walkKeepsDestination(resident: Resident, cell: { x: number; y: number }): boolean {
  if (resident.status !== 'moving' || resident.nextCell === null) {
    return false;
  }

  const last = resident.path[resident.path.length - 1] ?? resident.nextCell;
  return last.x === cell.x && last.y === cell.y;
}

/**
 * Idle residents can take a job.
 * A wander, or a walk that no longer belongs to a job, can be retargeted.
 * Someone already carrying or walking a job keeps that path.
 */
export function freeToAssign(state: GameState, resident: Resident): boolean {
  if (resident.status === 'idle') {
    return true;
  }

  if (isCarrying(state, resident.id) || holdsWork(state, resident.id)) {
    return false;
  }

  const kind = residentLife(state, resident.id)?.kind;
  return kind === 'wander' || kind === 'none' || kind === undefined;
}

export function residentLife(state: GameState, residentId: string): ResidentLife | undefined {
  return state.life.residents.find((record) => record.residentId === residentId);
}

export function residentActivity(state: GameState, resident: Resident): LifeActivity {
  const life = residentLife(state, resident.id);

  if (life?.kind === 'indoor-sleep') {
    return 'indoor-sleep';
  }

  if (life?.kind === 'outdoor-sleep') {
    return 'outdoor-sleep';
  }

  if (holdsMealTask(state, resident.id)) {
    return 'eating';
  }

  if (holdsWork(state, resident.id) || isCarrying(state, resident.id)) {
    return 'working';
  }

  if (life?.kind === 'return') {
    return 'returning';
  }

  if (life?.kind === 'wander') {
    return 'wandering';
  }

  if (
    dayPhase(state.stage, state.time.minuteOfDay) === 'sleep' &&
    resident.homeFacilityId !== null &&
    resident.status === 'moving'
  ) {
    return 'returning';
  }

  return 'idle';
}

/** Instruction for the view. It does not itself hide a mesh. */
export function residentPose(state: GameState, resident: Resident): LifePose {
  const activity = residentActivity(state, resident);

  if (activity === 'indoor-sleep') {
    return 'hidden';
  }

  if (activity === 'outdoor-sleep') {
    return 'outdoor-sleep';
  }

  if (resident.status === 'moving') {
    return 'walk';
  }

  return 'idle';
}

export function holdsWork(state: GameState, residentId: string): boolean {
  return (
    state.logistics.activities.some((activity) => activity.residentId === residentId) ||
    state.logistics.recoveryHauls.some((haul) => haul.residentId === residentId) ||
    state.forestry.tasks.some((task) => task.residentId === residentId) ||
    state.agriculture.tasks.some((task) => task.residentId === residentId) ||
    state.production.tasks.some((task) => task.residentId === residentId) ||
    state.constructionProgress.tasks.some((task) => task.residentId === residentId) ||
    (state.nursery?.tasks.some((task) => task.residentId === residentId) ?? false)
  );
}

export function isCarrying(state: GameState, residentId: string): boolean {
  return (
    state.logistics.carries.some((carry) => carry.residentId === residentId) ||
    state.forestry.carries.some((carry) => carry.residentId === residentId) ||
    state.agriculture.carries.some((carry) => carry.residentId === residentId) ||
    state.production.carries.some((carry) => carry.residentId === residentId) ||
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId) ||
    (state.nursery?.carries.some((carry) => carry.residentId === residentId) ?? false)
  );
}
