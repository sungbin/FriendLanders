import { holdsMealTask } from '../food/progress';
import { dayPhase } from '../labor/schedule';
import { findPath } from '../resident/path';
import { setDestination } from '../resident/commands';
import { stopAt } from '../resident/move';
import type { Resident } from '../resident/types';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { homeApproach } from './assign';

/** Starts a home walk during rest when the path back from 23:00 says it is time. */
export function departHome(state: GameState): GameState {
  if (dayPhase(state.stage, state.time.minuteOfDay) !== 'rest') {
    return state;
  }

  let current = state;

  for (const resident of state.residents) {
    if (!canDepart(current, resident)) {
      continue;
    }

    const approach = homeApproach(current, resident.id);

    if (approach === null || sameCell(resident.cell, approach) || headsTo(resident, approach)) {
      continue;
    }

    const path = findPath(current, resident.cell, approach);

    if (path === null) {
      continue;
    }

    const depart = departureMinute(current, path.length);

    if (current.time.minuteOfDay < depart) {
      continue;
    }

    const walked = setDestination(current, resident.id, approach);
    current = walked.ok ? walked.state : current;
  }

  return current;
}

/** Stops a home walk. Sleep does not keep autonomous movement going. */
export function stopHomeWalkers(state: GameState): GameState {
  let current = state;

  for (const resident of state.residents) {
    const approach = homeApproach(current, resident.id);

    if (approach === null || !headsTo(resident, approach)) {
      continue;
    }

    current = {
      ...current,
      residents: current.residents.map((item) =>
        item.id === resident.id ? stopAt(item, item.cell.x, item.cell.y) : item,
      ),
    };
  }

  return current;
}

function canDepart(state: GameState, resident: Resident): boolean {
  return (
    resident.homeFacilityId !== null &&
    resident.status === 'idle' &&
    !isCarrying(state, resident.id) &&
    !holdsWork(state, resident.id) &&
    !holdsMealTask(state, resident.id)
  );
}

function departureMinute(state: GameState, cells: number): number {
  const travel = cells * state.stage.gameMinutesPerCell;
  // The minute that assigns the path is not walked, and a step still open at
  // 23:00 is dropped. Reserve that minute so a trip that fits before sleep
  // finishes on the approach cell. Trips that cannot finish even from 17:00
  // stay clamped there.
  const aimed = state.stage.sleepStartMinute - travel - 1;
  return aimed < state.stage.workEndMinute ? state.stage.workEndMinute : aimed;
}

function headsTo(resident: Resident, cell: GridCoord): boolean {
  const last = resident.path[resident.path.length - 1] ?? resident.nextCell;
  return last !== undefined && last !== null && sameCell(last, cell);
}

function sameCell(left: GridCoord, right: GridCoord): boolean {
  return left.x === right.x && left.y === right.y;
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
