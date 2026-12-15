import { describe, expect, it } from 'vitest';

import { gridToWorld, worldToGrid } from './grid-coordinates';

describe('grid and Babylon coordinates', () => {
  it('keeps east on +x and north on +z, and inverts the mouse mapping', () => {
    const cellSize = 1;

    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const world = gridToWorld(x, y, cellSize);

        expect(world.y).toBe(0);
        expect(worldToGrid(world.x, world.z, cellSize)).toEqual({ x, y });
        expect(worldToGrid(x * cellSize, y * cellSize, cellSize)).toEqual({ x, y });
        expect(
          worldToGrid((x + 1) * cellSize - 0.001, (y + 1) * cellSize - 0.001, cellSize),
        ).toEqual({
          x,
          y,
        });
      }
    }

    const origin = gridToWorld(0, 0, cellSize);
    const east = gridToWorld(1, 0, cellSize);
    const north = gridToWorld(0, 1, cellSize);

    expect(east.x).toBeGreaterThan(origin.x);
    expect(east.z).toBe(origin.z);
    expect(north.z).toBeGreaterThan(origin.z);
    expect(north.x).toBe(origin.x);
    expect(worldToGrid(Number.NaN, 0, cellSize)).toBeNull();
  });
});
