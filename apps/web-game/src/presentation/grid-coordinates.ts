/**
 * Grid +x is east and Babylon +x.
 * Grid +y is north and Babylon +z.
 * Babylon +y is up and is not a grid axis.
 *
 * Cell (x, y) covers world x in [x * cellSize, (x + 1) * cellSize)
 * and world z in [y * cellSize, (y + 1) * cellSize).
 * gridToWorld returns the center of that cell. worldToGrid is the inverse.
 */
export type WorldPoint = {
  x: number;
  y: number;
  z: number;
};

export function gridToWorld(x: number, y: number, cellSize: number): WorldPoint {
  return {
    x: (x + 0.5) * cellSize,
    y: 0,
    z: (y + 0.5) * cellSize,
  };
}

export function worldToGrid(
  worldX: number,
  worldZ: number,
  cellSize: number,
): { x: number; y: number } | null {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldZ) || !(cellSize > 0)) {
    return null;
  }

  return {
    x: Math.floor(worldX / cellSize),
    y: Math.floor(worldZ / cellSize),
  };
}
