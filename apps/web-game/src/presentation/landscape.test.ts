import { describe, it, expect } from 'vitest';
import { landscapeData } from './landscape';
describe('decorative mountain belt', () => {
  it('keeps all geometry outside the playable ground and repeats the same layout', () => {
    const view = { width: 8, height: 6, cells: [] };
    const a = landscapeData(view),
      b = landscapeData(view);
    const coords = a.positions!;
    expect(coords.length).toBeGreaterThan(0);
    expect(coords.every((v, i) => Number.isFinite(v) && v === b.positions![i])).toBe(true);
    expect(a.colors!.length).toBe((coords.length / 3) * 4);
    let top = 0;
    for (let i = 0; i < coords.length; i += 3) {
      const x = coords[i]!,
        z = coords[i + 2]!;
      if (x > 0 && x < view.width && z > 0 && z < view.height) throw Error('playable cell covered');
      top = Math.max(top, coords[i + 1]!);
    }
    expect(top).toBeGreaterThan(4);
  });
});
