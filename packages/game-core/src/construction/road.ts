import type { GameState } from '../time/types';
import { forestryBlocksCell } from '../forestry/query';
import { inspectCell } from '../world/grid';
import type { GridCoord } from '../world/types';
import type { RoadCheck } from './types';

/**
 * Single-cell road check. It does not use a facility footprint or rotation.
 * Natural elements do not affect the result. A road does not change walkability;
 * walkability stays on the terrain cell.
 */
export function canPlaceRoad(state: GameState, cell: GridCoord): RoadCheck {
  const inspected = inspectCell(state.world, state.construction, cell.x, cell.y);
  const requested = { x: cell.x, y: cell.y };

  if (!inspected.inBounds) {
    return { ok: false, reason: 'out-of-bounds', cell: requested };
  }

  if (!inspected.buildable) {
    return { ok: false, reason: 'not-buildable', cell: requested };
  }

  if (inspected.occupied || forestryBlocksCell(state, cell.x, cell.y)) {
    return { ok: false, reason: 'occupied', cell: requested };
  }

  return { ok: true, cell: requested };
}
