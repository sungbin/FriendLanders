import { recordPathSearch } from '../behavior/metrics';
import type { GameState } from '../time/types';
import { isWalkable } from '../world/query';
import type { GridCoord } from '../world/types';
import { stepDurationUnits } from './duration';

/**
 * Orthogonal neighbors only. Four directions are a provisional implementation value.
 * Equal travel time is not left to queue insertion order.
 * The preferred route is the lexicographically smaller direction list:
 * east, north, west, south.
 */
const DIRECTIONS = [
  { dx: 1, dy: 0, rank: 0 },
  { dx: 0, dy: 1, rank: 1 },
  { dx: -1, dy: 0, rank: 2 },
  { dx: 0, dy: -1, rank: 3 },
] as const;

type Route = {
  x: number;
  y: number;
  cost: bigint;
  ranks: number[];
  cells: GridCoord[];
};

export function isPreferredRoute(
  cost: bigint,
  ranks: readonly number[],
  otherCost: bigint,
  otherRanks: readonly number[],
): boolean {
  if (cost < otherCost) {
    return true;
  }

  if (cost > otherCost) {
    return false;
  }

  const length = Math.min(ranks.length, otherRanks.length);

  for (let index = 0; index < length; index += 1) {
    const rank = ranks[index];
    const otherRank = otherRanks[index];

    if (rank === undefined || otherRank === undefined) {
      break;
    }

    if (rank < otherRank) {
      return true;
    }

    if (rank > otherRank) {
      return false;
    }
  }

  return ranks.length < otherRanks.length;
}

/** Cells to enter after `start`. Empty when start and goal are the same. Null when no route exists. */
export function findPath(
  state: GameState,
  start: GridCoord,
  goal: GridCoord,
  metric: 'time' | 'distance' = 'time',
): GridCoord[] | null {
  recordPathSearch();

  if (start.x === goal.x && start.y === goal.y) {
    return [];
  }

  if (!isWalkable(state, goal)) {
    return null;
  }

  const best = new Map<string, { cost: bigint; ranks: number[] }>();
  const settled = new Set<string>();
  const queue: Route[] = [{ x: start.x, y: start.y, cost: 0n, ranks: [], cells: [] }];
  best.set(cellKey(start.x, start.y), { cost: 0n, ranks: [] });

  while (queue.length > 0) {
    const current = popPreferred(queue);

    if (current === undefined) {
      break;
    }

    const currentKey = cellKey(current.x, current.y);

    if (settled.has(currentKey)) {
      continue;
    }

    const known = best.get(currentKey);

    if (
      known !== undefined &&
      isPreferredRoute(known.cost, known.ranks, current.cost, current.ranks)
    ) {
      continue;
    }

    settled.add(currentKey);

    if (current.x === goal.x && current.y === goal.y) {
      return current.cells.map((cell) => ({ x: cell.x, y: cell.y }));
    }

    for (const direction of DIRECTIONS) {
      const x = current.x + direction.dx;
      const y = current.y + direction.dy;
      const key = cellKey(x, y);

      if (settled.has(key) || !isWalkable(state, { x, y })) {
        continue;
      }

      const step = metric === 'distance' ? 1n : stepDurationUnits(state, x, y);

      if (step <= 0n) {
        throw new RangeError('Road step time cannot be represented exactly.');
      }

      const cost = current.cost + step;
      const ranks = [...current.ranks, direction.rank];
      const previous = best.get(key);

      if (previous !== undefined && !isPreferredRoute(cost, ranks, previous.cost, previous.ranks)) {
        continue;
      }

      const cells = [...current.cells, { x, y }];
      best.set(key, { cost, ranks });
      queue.push({ x, y, cost, ranks, cells });
    }
  }

  return null;
}

function popPreferred(queue: Route[]): Route | undefined {
  let bestIndex = 0;
  const first = queue[0];

  if (first === undefined) {
    return undefined;
  }

  for (let index = 1; index < queue.length; index += 1) {
    const candidate = queue[index];

    if (candidate === undefined) {
      continue;
    }

    const current = queue[bestIndex];

    if (
      current !== undefined &&
      isPreferredRoute(candidate.cost, candidate.ranks, current.cost, current.ranks)
    ) {
      bestIndex = index;
    }
  }

  const chosen = queue[bestIndex];
  queue.splice(bestIndex, 1);
  return chosen;
}

function cellKey(x: number, y: number): string {
  return `${x}:${y}`;
}
