import { describe, expect, it } from 'vitest';

import { roadRoute, type RouteCell } from './road-route';

function openExcept(blocked: readonly RouteCell[]) {
  const walls = new Set(blocked.map((cell) => cell.x + ',' + cell.y));
  return (cell: RouteCell) =>
    cell.x >= 0 && cell.y >= 0 && cell.x < 12 && cell.y < 12 && !walls.has(cell.x + ',' + cell.y);
}

describe('roadRoute', () => {
  it('keeps the longer elbow when the ground is open', () => {
    expect(roadRoute({ x: 0, y: 0 }, { x: 3, y: 1 }, openExcept([]))).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 1 },
    ]);
  });

  it('uses the other elbow when the first corner is blocked', () => {
    const blocked = [{ x: 2, y: 2 }];
    expect(roadRoute({ x: 0, y: 2 }, { x: 2, y: 0 }, openExcept(blocked))).toEqual([
      { x: 0, y: 2 },
      { x: 0, y: 1 },
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
  });

  it('walks around a square block when both elbows cross it', () => {
    const field = [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 1, y: 2 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 2, y: 2 },
    ];
    const path = roadRoute({ x: 0, y: 1 }, { x: 3, y: 1 }, openExcept(field));
    expect(path[0]).toEqual({ x: 0, y: 1 });
    expect(path[path.length - 1]).toEqual({ x: 3, y: 1 });
    expect(path.some((cell) => field.some((plot) => plot.x === cell.x && plot.y === cell.y))).toBe(
      false,
    );
    expect(path.length).toBeGreaterThan(4);
  });
});
