import type { ConstructionState } from '../construction/types';
import type { CellInspection, GridCoord, Rotation, WorldState } from './types';

/**
 * Clockwise rotation of a footprint offset when looking down.
 * The anchor is relative (0, 0) and stays on the mouse cell.
 *
 * 0°:   (dx, dy) -> (dx, dy)
 * 90°:  (dx, dy) -> (dy, -dx)
 * 180°: (dx, dy) -> (-dx, -dy)
 * 270°: (dx, dy) -> (-dy, dx)
 */
export function rotateOffset(dx: number, dy: number, rotation: Rotation): GridCoord {
  switch (rotation) {
    case 0:
      return { x: dx, y: dy };
    case 90:
      return { x: dy, y: -dx };
    case 180:
      return { x: -dx, y: -dy };
    case 270:
      return { x: -dy, y: dx };
    default: {
      const unknown: never = rotation;
      return unknown;
    }
  }
}

/** Inverse of rotateOffset. A door-edge cell has local y 0. */
export function unrotateOffset(dx: number, dy: number, rotation: Rotation): GridCoord {
  switch (rotation) {
    case 0:
      return { x: dx, y: dy };
    case 90:
      return { x: -dy, y: dx };
    case 180:
      return { x: -dx, y: -dy };
    case 270:
      return { x: dy, y: -dx };
    default: {
      const unknown: never = rotation;
      return unknown;
    }
  }
}

/**
 * Cells directly outside the door.
 * The authored entrance is the building's local south edge, before placement rotation.
 */
export function doorFrontCells(
  anchor: GridCoord,
  rotation: Rotation,
  cells: readonly GridCoord[],
): GridCoord[] {
  const square = squareSize(anchor, cells);

  if (square !== null) {
    return squareDoor(anchor, rotation, square);
  }

  const outward = rotateOffset(0, -1, rotation);
  const fronts: GridCoord[] = [];
  const seen = new Set<string>();

  for (const cell of cells) {
    const local = unrotateOffset(cell.x - anchor.x, cell.y - anchor.y, rotation);

    if (local.y !== 0) {
      continue;
    }

    const front = { x: cell.x + outward.x, y: cell.y + outward.y };
    const key = `${front.x}:${front.y}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    fronts.push(front);
  }

  return fronts;
}

/**
 * Unrotated offsets run dx inside each dy, and always include (0, 0).
 * A square keeps that block at every turn. Only the door moves.
 */
export function footprintCells(
  anchor: GridCoord,
  width: number,
  depth: number,
  rotation: Rotation,
): GridCoord[] {
  const cells: GridCoord[] = [];

  for (let dy = 0; dy < depth; dy += 1) {
    for (let dx = 0; dx < width; dx += 1) {
      const offset = width === depth ? { x: dx, y: dy } : rotateOffset(dx, dy, rotation);
      cells.push({ x: anchor.x + offset.x, y: anchor.y + offset.y });
    }
  }

  return cells;
}

function squareSize(anchor: GridCoord, cells: readonly GridCoord[]): number | null {
  const size = Math.sqrt(cells.length);

  if (!Number.isInteger(size) || size < 1) {
    return null;
  }

  const seen = new Set(cells.map((cell) => `${cell.x}:${cell.y}`));

  if (seen.size !== cells.length) {
    return null;
  }

  for (let dy = 0; dy < size; dy += 1) {
    for (let dx = 0; dx < size; dx += 1) {
      if (!seen.has(`${anchor.x + dx}:${anchor.y + dy}`)) {
        return null;
      }
    }
  }

  return size;
}

function squareDoor(anchor: GridCoord, rotation: Rotation, size: number): GridCoord[] {
  if (rotation === 0 || rotation === 180) {
    const y = rotation === 0 ? anchor.y - 1 : anchor.y + size;
    return Array.from({ length: size }, (_, dx) => ({ x: anchor.x + dx, y }));
  }

  const x = rotation === 90 ? anchor.x - 1 : anchor.x + size;
  return Array.from({ length: size }, (_, dy) => ({ x, y: anchor.y + dy }));
}

function covers(cells: readonly GridCoord[], x: number, y: number): boolean {
  return cells.some((cell) => cell.x === x && cell.y === y);
}

export function isOccupied(construction: ConstructionState, x: number, y: number): boolean {
  return (
    construction.facilities.some((facility) => covers(facility.cells, x, y)) ||
    construction.orders.some((order) => covers(order.cells, x, y)) ||
    construction.roads.some((road) => road.x === x && road.y === y)
  );
}

export function inspectCell(
  world: WorldState,
  construction: ConstructionState,
  x: number,
  y: number,
): CellInspection {
  const inBounds =
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < world.width &&
    y < world.height;
  const naturalElementIds = world.naturalElements
    .filter((element) => element.x === x && element.y === y)
    .map((element) => element.id);

  if (!inBounds) {
    return {
      inBounds: false,
      buildable: false,
      walkable: false,
      occupied: false,
      terrainKind: '',
      naturalElementIds,
    };
  }

  const terrain = world.terrain[y * world.width + x];

  if (terrain === undefined) {
    return {
      inBounds: false,
      buildable: false,
      walkable: false,
      occupied: false,
      terrainKind: '',
      naturalElementIds,
    };
  }

  return {
    inBounds: true,
    buildable: terrain.buildable,
    walkable: terrain.walkable,
    occupied: isOccupied(construction, x, y),
    terrainKind: terrain.kind,
    naturalElementIds,
  };
}
