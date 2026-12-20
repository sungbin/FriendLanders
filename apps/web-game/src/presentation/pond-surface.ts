import type { WorldView } from 'game-core';
// Samples on shared edges depend only on the two incident cells.
// A diagonal tie leaves dry ground between disconnected pools.
type Point = [number, number, number];
function clip(poly: Point[], limit: number, above: boolean) {
  const out: Point[] = [];
  for (const [i, a] of poly.entries()) {
    const b = poly[(i + 1) % poly.length]!;
    const inside = (p: Point) => (above ? p[2] >= limit : p[2] < limit);
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) {
      const t = (limit - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, limit]);
    }
  }
  return out;
}
export function pondSurface(view: Pick<WorldView, 'cells' | 'width' | 'height'>) {
  const wet = new Set(
    view.cells.filter((c) => c.terrainKind === 'water').map((c) => c.y * view.width + c.x),
  );
  const water = (x: number, y: number) =>
    Number(x >= 0 && x < view.width && y >= 0 && y < view.height && wet.has(y * view.width + x));
  const bands = [0.4, 0.46, 0.51, 0.61, 0.8, 2].map((limit) => ({
    limit,
    positions: [] as number[],
  }));
  for (const { x, y } of view.cells) {
    const w = water(x, y);
    const center: Point = [x + 0.5, y + 0.5, w];
    const edge = (dx: number, dy: number): Point => {
      const a = water(x + dx, y),
        b = water(x, y + dy),
        d = water(x + dx, y + dy);
      const value =
        dx && dy ? (w === d && a === b && w !== a ? 0.28 : (w + a + b + d) / 4) : (w + d) / 2;
      return [x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5, value];
    };
    const ring = [
      edge(-1, -1),
      edge(0, -1),
      edge(1, -1),
      edge(1, 0),
      edge(1, 1),
      edge(0, 1),
      edge(-1, 1),
      edge(-1, 0),
    ];
    if (!w && ring.every((p) => p[2] < 0.4)) continue;
    for (const [i, p] of ring.entries()) {
      let poly = [center, p, ring[(i + 1) % 8]!];
      for (const { limit, positions } of bands) {
        const part = clip(poly, limit, false);
        for (let j = 2; j < part.length; j++)
          for (const [u, v] of [part[0]!, part[j - 1]!, part[j]!]) positions.push(u, 0, v);
        poly = clip(poly, limit, true);
        if (!poly.length) break;
      }
    }
  }
  return bands;
}
