import { it, expect } from 'vitest';
import { pack, visible, goods } from './packing';
const row = (resourceId: string, quantity: number) => ({
  role: 'stored' as const,
  resourceId,
  quantity,
});
it('compacts physical quantities across slot boundaries', () => {
  expect(pack([row('carrot', 5), row('wheat', 5)])).toEqual([
    [
      { id: 'carrot', count: 5 },
      { id: 'wheat', count: 5 },
    ],
  ]);
  expect(pack([row('wheat', 15), row('carrot', 15)]).map(visible)).toEqual([
    ['carrot'],
    ['carrot', 'wheat'],
    ['wheat'],
  ]);
  expect(pack([row('wood', 240)])).toHaveLength(24);
  expect(pack([row('apple', 40), row('apple', 45)])).toHaveLength(9);
});
it('selects the largest two materials without changing the counted quantity', () => {
  const layers = pack([row('apple', 4), row('wheat', 3), row('carrot', 3)]);
  expect(visible(layers[0]!)).toEqual(['carrot', 'apple']);
  expect(layers.flat()).toHaveLength(3);
});
it('excludes input/output and zero on-hand rows', () => {
  expect(
    pack([
      { ...row('wood', 4), role: 'input' },
      { ...row('wood', 8), role: 'output' },
      row('wood', 0),
    ]),
  ).toEqual([]);
});
it('keeps all tiers dense on every withdrawal from full to empty', () => {
  for (let remaining = 240; remaining >= 0; remaining--) {
    const lines = goods.map((g, i) => row(g, Math.max(0, Math.min(40, remaining - 40 * i))));
    const layers = pack(lines);
    expect(layers).toHaveLength(Math.ceil(remaining / 10));
    expect(layers.flat().reduce((v, x) => v + x.count, 0)).toBe(remaining);
    expect(
      layers.every(
        (layer, i) => layer.reduce((v, x) => v + x.count, 0) === Math.min(10, remaining - i * 10),
      ),
    ).toBe(true);
  }
});

it.each([120, 241, 300, 480, 997])(
  'divides capacity %i across the same six bays without losing the remainder',
  (capacity) => {
    for (const q of [1, Math.floor(capacity / 6), capacity - 1, capacity]) {
      const layers = pack([row('wood', q)], capacity);
      expect(layers.flat().reduce((n, x) => n + x.count, 0)).toBe(q);
      expect(layers.length).toBeLessThanOrEqual(24);
      expect(layers.length).toBe(Math.ceil((q * 24) / capacity));
      if (q === capacity) expect(layers).toHaveLength(24);
    }
  },
);
it('uses stored volume for resources whose unit size exceeds one', () => {
  expect(pack([{ ...row('wood', 10), storedVolume: 30 }], 120)).toHaveLength(6);
});
