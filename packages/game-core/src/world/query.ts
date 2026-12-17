import type { GameState } from '../time/types';
import { inspectCell } from './grid';
import type { GridCoord } from './types';

export type CellView = {
  x: number;
  y: number;
  terrainKind: string;
  buildable: boolean;
  walkable: boolean;
  occupied: boolean;
  naturalElementIds: readonly string[];
};

export type WorldView = {
  width: number;
  height: number;
  cellSize: number;
  cells: readonly CellView[];
  naturalElements: readonly { id: string; x: number; y: number; kind: string }[];
  facilities: GameState['construction']['facilities'];
  orders: GameState['construction']['orders'];
  roads: GameState['construction']['roads'];
  roadSpeedMultiplier: number;
};

function copyCoord(cell: GridCoord): GridCoord {
  return { x: cell.x, y: cell.y };
}

export function queryWorld(state: GameState): WorldView {
  const cells: CellView[] = [];

  for (let y = 0; y < state.world.height; y += 1) {
    for (let x = 0; x < state.world.width; x += 1) {
      const inspected = inspectCell(state.world, state.construction, x, y);
      cells.push({
        x,
        y,
        terrainKind: inspected.terrainKind,
        buildable: inspected.buildable,
        walkable: inspected.walkable,
        occupied: inspected.occupied,
        naturalElementIds: inspected.naturalElementIds,
      });
    }
  }

  return {
    width: state.world.width,
    height: state.world.height,
    cellSize: state.world.cellSize,
    cells,
    naturalElements: state.world.naturalElements.map((element) => ({ ...element })),
    facilities: state.construction.facilities.map((facility) => ({
      ...facility,
      anchor: copyCoord(facility.anchor),
      cells: facility.cells.map(copyCoord),
    })),
    orders: state.construction.orders.map((order) => ({
      ...order,
      anchor: copyCoord(order.anchor),
      cells: order.cells.map(copyCoord),
    })),
    roads: state.construction.roads.map((road) => ({ ...road })),
    roadSpeedMultiplier: state.stage.roadSpeedMultiplier,
  };
}

export function isWalkable(state: GameState, cell: GridCoord): boolean {
  const inspected = inspectCell(state.world, state.construction, cell.x, cell.y);

  if (!inspected.inBounds || !inspected.walkable) {
    return false;
  }

  const covered = (occupied: GridCoord): boolean => occupied.x === cell.x && occupied.y === cell.y;

  return (
    !state.construction.facilities.some((facility) => facility.cells.some(covered)) &&
    !state.construction.orders.some((order) => order.cells.some(covered))
  );
}
