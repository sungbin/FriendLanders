import { stepDurationUnits } from '../resident/duration';
import { findPath } from '../resident/path';
import type { GameState } from '../time/types';
import { doorFrontCells } from '../world/grid';
import { isWalkable } from '../world/query';
import type { GridCoord, Rotation } from '../world/types';

const NEIGHBORS = [
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: -1 },
] as const;

export type Approach = {
  cell: GridCoord;
  cost: bigint;
};

type DoorSite = {
  anchor: GridCoord;
  rotation: Rotation;
  cells: readonly GridCoord[];
};

/** Walk to the door side. If every door cell is blocked, use the nearest open side. */
export function approachDoor(
  state: GameState,
  from: GridCoord,
  site: DoorSite,
  metric: 'time' | 'distance' = 'time',
): Approach | null {
  const door = cheapestReachable(
    state,
    from,
    doorFrontCells(site.anchor, site.rotation, site.cells),
    metric,
  );

  if (door !== null) {
    return door;
  }

  return bestApproach(
    state,
    from,
    site.cells,
    new Set(site.cells.map((cell) => cellKey(cell.x, cell.y))),
    metric,
  );
}

function cheapestReachable(
  state: GameState,
  from: GridCoord,
  candidates: readonly GridCoord[],
  metric: 'time' | 'distance',
): Approach | null {
  let best: Approach | null = null;

  for (const cell of candidates) {
    if (!isWalkable(state, cell)) {
      continue;
    }

    if (from.x === cell.x && from.y === cell.y) {
      return { cell, cost: 0n };
    }

    const path = findPath(state, from, cell, metric);

    if (path === null) {
      continue;
    }

    let cost = 0n;

    for (const step of path) {
      cost += metric === 'distance' ? 1n : stepDurationUnits(state, step.x, step.y);
    }

    if (
      best === null ||
      cost < best.cost ||
      (cost === best.cost &&
        (cell.x < best.cell.x || (cell.x === best.cell.x && cell.y < best.cell.y)))
    ) {
      best = { cell, cost };
    }
  }

  return best;
}

/** Orthogonal neighbor outside the blocked cells, preferring the cheapest existing path. */
export function bestApproach(
  state: GameState,
  from: GridCoord,
  origins: readonly GridCoord[],
  blocked: ReadonlySet<string>,
  metric: 'time' | 'distance' = 'time',
): Approach | null {
  let best: Approach | null = null;

  for (const cell of neighborCells(origins, blocked)) {
    if (!isWalkable(state, cell)) {
      continue;
    }

    const path = findPath(state, from, cell, metric);

    if (path === null) {
      continue;
    }

    let cost = 0n;

    for (const step of path) {
      cost += metric === 'distance' ? 1n : stepDurationUnits(state, step.x, step.y);
    }

    if (
      best === null ||
      cost < best.cost ||
      (cost === best.cost &&
        (cell.x < best.cell.x || (cell.x === best.cell.x && cell.y < best.cell.y)))
    ) {
      best = { cell, cost };
    }
  }

  return best;
}

export function cellKey(x: number, y: number): string {
  return `${x}:${y}`;
}

function neighborCells(origins: readonly GridCoord[], blocked: ReadonlySet<string>): GridCoord[] {
  const seen = new Set<string>();
  const cells: GridCoord[] = [];

  for (const origin of origins) {
    for (const direction of NEIGHBORS) {
      const cell = { x: origin.x + direction.dx, y: origin.y + direction.dy };
      const key = cellKey(cell.x, cell.y);

      if (seen.has(key) || blocked.has(key)) {
        continue;
      }

      seen.add(key);
      cells.push(cell);
    }
  }

  return cells;
}
