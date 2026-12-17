import { describe, expect, it } from 'vitest';
import { footprint, jobs, logistics, worker } from './six-plan';

describe('showcaseVillage=6', () => {
  it.each([
    [0, 1, 1],
    [1, 2, 1],
    [2, 3, 3],
    [3, 2, 2],
    [4, 2, 3],
  ] as const)('rotates footprint %i without losing cells', (index, w, h) => {
    for (let n = 0; n < 4; n++) expect(footprint(index, n)).toEqual(n % 2 === 0 ? [w, h] : [h, w]);
  });
  it('dresses and releases every adult worker without persisting props', () => {
    jobs.forEach(([role, , , prop], i) => {
      expect(worker(i, 0.05)).toMatchObject({ outfit: null, heldProp: null });
      expect(worker(i, 0.3)).toMatchObject({ figure: 'man', outfit: role, heldProp: prop });
      expect(worker(i, 0.75)).toMatchObject({
        figure: 'woman',
        outfit: role,
        heldProp: role === 'farmer' ? 'sickle' : prop,
      });
      expect(worker(i, 0.96)).toMatchObject({ outfit: null, heldProp: null });
    });
  });
  it('keeps eight logs through both transfer markers, including backwards scrubbing', () => {
    for (let tick = 240; tick >= 0; tick--) {
      const { source, held, target } = logistics(tick / 240);
      expect(source + held + target).toBe(8);
      expect(held).toBe(tick >= 18 && tick < 166 ? 2 : 0);
    }
    expect(logistics(1)).toMatchObject({ source: 6, target: 2, held: 0 });
  });
});
