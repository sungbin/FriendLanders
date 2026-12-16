import type { CommandResult, GameState } from '../time/types';
import { isWalkable } from '../world/query';
import type { GridCoord } from '../world/types';
import { beginJourney } from './move';
import { findPath } from './path';
import type { Resident } from './types';

/**
 * Retargeting while a segment is underway is a provisional implementation policy.
 * The current segment keeps its cells, full duration, and remaining time.
 * A missing next route leaves the existing movement command unchanged.
 */
export function setDestination(
  state: GameState,
  residentId: string,
  cell: GridCoord,
): CommandResult {
  const index = state.residents.findIndex((resident) => resident.id === residentId);
  const resident = index < 0 ? undefined : state.residents[index];

  if (resident === undefined) {
    return { ok: false, state, reason: 'unknown-resident' };
  }

  if (!isWalkable(state, cell)) {
    return { ok: false, state, reason: 'not-walkable' };
  }

  const destination = { x: cell.x, y: cell.y };

  if (resident.status === 'idle') {
    if (sameCell(resident.cell, destination)) {
      return { ok: true, state };
    }

    const path = findPath(state, resident.cell, destination);

    if (path === null) {
      return { ok: false, state, reason: 'no-path' };
    }

    return replaceResident(state, index, beginJourney(resident, path, state));
  }

  const next = resident.nextCell;

  if (sameCell(resident.cell, destination) || (next !== null && sameCell(next, destination))) {
    if (resident.path.length === 0) {
      return { ok: true, state };
    }

    return replaceResident(state, index, { ...resident, path: [] });
  }

  if (next === null) {
    return { ok: false, state, reason: 'no-path' };
  }

  const path = findPath(state, next, destination);

  if (path === null) {
    return { ok: false, state, reason: 'no-path' };
  }

  return replaceResident(state, index, {
    ...resident,
    path: path.map((step) => ({ x: step.x, y: step.y })),
  });
}

/** Drop cells after the segment already underway. The current segment keeps its duration. */
export function clearQueuedPath(state: GameState, residentId: string): GameState {
  const index = state.residents.findIndex((resident) => resident.id === residentId);
  const resident = index < 0 ? undefined : state.residents[index];

  if (resident === undefined || resident.path.length === 0) {
    return state;
  }

  return {
    ...state,
    residents: state.residents.map((current, currentIndex) =>
      currentIndex === index ? { ...current, path: [] } : current,
    ),
  };
}

function replaceResident(state: GameState, index: number, resident: Resident): CommandResult {
  return {
    ok: true,
    state: {
      ...state,
      residents: state.residents.map((current, currentIndex) =>
        currentIndex === index ? resident : current,
      ),
    },
  };
}

function sameCell(left: GridCoord, right: GridCoord): boolean {
  return left.x === right.x && left.y === right.y;
}
