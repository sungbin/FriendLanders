import type { CommandResult, GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { canBuildFacility } from './facility';
import { canPlaceRoad } from './road';
import type { FacilityPlacementRequest } from './types';

export function placeFacility(state: GameState, request: FacilityPlacementRequest): CommandResult {
  const check = canBuildFacility(state, request);

  if (!check.ok) {
    return { ok: false, state, reason: check.reason };
  }

  return {
    ok: true,
    state: {
      ...state,
      construction: {
        ...state.construction,
        nextOrder: state.construction.nextOrder + 1,
        orders: [
          ...state.construction.orders,
          {
            id: `order-${state.construction.nextOrder}`,
            kind: request.kind,
            anchor: { x: request.anchor.x, y: request.anchor.y },
            rotation: request.rotation,
            cells: check.cells.map((cell) => ({ x: cell.x, y: cell.y })),
            sequence: state.construction.nextOrder,
          },
        ],
      },
    },
  };
}

export function placeRoad(state: GameState, cell: GridCoord): CommandResult {
  const check = canPlaceRoad(state, cell);

  if (!check.ok) {
    return { ok: false, state, reason: check.reason };
  }

  return {
    ok: true,
    state: {
      ...state,
      construction: {
        ...state.construction,
        nextRoad: state.construction.nextRoad + 1,
        roads: [
          ...state.construction.roads,
          {
            id: `road-${state.construction.nextRoad}`,
            x: check.cell.x,
            y: check.cell.y,
          },
        ],
      },
    },
  };
}
