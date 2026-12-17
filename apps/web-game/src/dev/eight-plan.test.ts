import { expect, it } from 'vitest';
import { bedStage, treeStage, field, harvest, quarry, modes } from './eight-plan';
import { stockStage } from '../presentation/stock/stock-stage';
it('uses real seconds at 1x, independently of frame rate', () => {
  expect([-1, 0, 9.99, 10, 29.99, 30].map(bedStage)).toEqual([0, 1, 1, 2, 2, 3]);
  expect([-1, 0, 14.99, 15, 59.99, 60].map(treeStage)).toEqual([0, 1, 1, 2, 2, 3]);
  expect(field(0, 3, 0).map((b) => b.bed)).toEqual([0, 1, 2, 2, 3, 3]);
});
it('moves one plant per bed, including after seeking', () => {
  for (let i = 0; i < 6; i++) {
    const at = (t: number) => field(harvest(i) + t, 8, 0)[i]!;
    expect(at(0).bed).toBe(3);
    expect(at(1)).toMatchObject({ bed: 0, held: true });
    expect(at(5)).toMatchObject({ waiting: true, hole: true, held: false });
    expect(at(8)).toMatchObject({ waiting: false, hole: true, held: true });
    expect(at(10)).toMatchObject({ held: false, hole: true });
    expect(at(12)).toMatchObject({ tree: 1, hole: false });
    expect(at(27).tree).toBe(2);
    expect(at(72).tree).toBe(3);
    expect(field(36, 5, i)[i]!.held).toBe(true);
    expect(field(105, 7, i)[i]!.tree).toBe(3);
  }
  expect(field(186, 8, 0).every((p) => p.tree === 3 && p.bed === 0)).toBe(true);
});
it('conserves mined stone and bounds capacity across all scenes', () => {
  modes.forEach(([, start, end], mode) => {
    for (let n = start * 4; n <= end * 4; n++) {
      const q = quarry(n / 4, mode);
      expect(q.stock + q.held + q.delivered).toBe(q.made);
      expect(Math.min(q.stock, q.warehouse)).toBeGreaterThanOrEqual(0);
      expect(Math.max(q.stock, q.warehouse)).toBeLessThanOrEqual(8);
    }
  });
  expect([0, 4, 8, 12, 16].map((t) => stockStage(quarry(t, 1).stock, 8))).toEqual([0, 1, 2, 3, 4]);
  expect(quarry(186, 8)).toMatchObject({ stock: 0, held: 0, warehouse: 8 });
});
it('halts mining and waits for storage before collection', () => {
  expect(quarry(7, 9)).toMatchObject({ made: 2, stopped: true });
  expect(quarry(21, 9)).toMatchObject({ blocked: true, stock: 8, warehouse: 8, held: 0 });
  expect(quarry(23, 9)).toMatchObject({ blocked: false, stock: 7, warehouse: 0, held: 1 });
  expect(quarry(29, 9).warehouse).toBe(1);
  expect(field(51, 9, 0).every((p) => p.bed === 3 && !p.held)).toBe(true);
});
