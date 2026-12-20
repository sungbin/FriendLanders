import type { TerrainGlyph } from './types';

export type TerrainPaint = {
  width: number;
  height: number;
  set: (x: number, y: number, glyph: TerrainGlyph) => void;
  fill: (x0: number, y0: number, x1: number, y1: number, glyph: TerrainGlyph) => void;
};

export const TERRAIN_FLAGS = {
  '.': { kind: 'ground', buildable: true, walkable: true },
  '~': { kind: 'water', buildable: false, walkable: false },
  '=': { kind: 'restricted', buildable: false, walkable: true },
} as const;

export function paintRows(
  width: number,
  height: number,
  paint: (canvas: TerrainPaint) => void,
): string[] {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError('Map width and height must be positive integers.');
  }

  const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => '.'));
  const set = (x: number, y: number, glyph: TerrainGlyph): void => {
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= width ||
      y >= height
    ) {
      throw new RangeError(`Terrain paint (${x}, ${y}) is outside ${width}×${height}.`);
    }
    grid[y]![x] = glyph;
  };

  paint({
    width,
    height,
    set,
    fill: (x0, y0, x1, y1, glyph) => {
      const left = Math.min(x0, x1);
      const right = Math.max(x0, x1);
      const bottom = Math.min(y0, y1);
      const top = Math.max(y0, y1);
      for (let y = bottom; y <= top; y += 1) {
        for (let x = left; x <= right; x += 1) set(x, y, glyph);
      }
    },
  });

  return grid.map((row) => row.join(''));
}

export function parseTerrainRows(
  rows: readonly string[],
  width: number,
  height: number,
): { kind: string; buildable: boolean; walkable: boolean }[] {
  if (rows.length !== height) {
    throw new RangeError(`Terrain must contain ${height} rows.`);
  }

  const terrain: { kind: string; buildable: boolean; walkable: boolean }[] = [];
  for (const [y, row] of rows.entries()) {
    if (row.length !== width) {
      throw new RangeError(`Terrain row ${y} must contain ${width} cells.`);
    }
    for (const glyph of row) {
      const cell = TERRAIN_FLAGS[glyph as TerrainGlyph];
      if (cell === undefined) {
        throw new RangeError(`Unknown terrain glyph '${glyph}'.`);
      }
      terrain.push({ ...cell });
    }
  }
  return terrain;
}
