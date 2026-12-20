import { it, expect } from 'vitest';
import { villageTwelve, villageTwelveLong } from './showcase-twelve';
it('integrates orchard meals with warehouse recovery and repeat sowing', () => {
  const { frames, checks } = villageTwelve();
  expect(frames.at(-1)!.minute).toBeGreaterThanOrEqual(630);
  expect(checks).toHaveLength(7);
  expect(checks.filter(([, ok]) => !ok)).toEqual([]);
});
it('finishes the crop after stopping the order without resowing', () => {
  const { frames } = villageTwelve(true);
  expect(frames.some((f) => f.carry === 1)).toBe(true);
  expect(frames.at(-1)).toMatchObject({ stock: 1, phase: 'empty', task: 'idle', sown: null });
});
it('keeps orchard harvests, meals, and berry conservation across three days', () => {
  const { checks, day, first, successor, deliveredBySuccessor } = villageTwelveLong();
  expect(checks).toHaveLength(6);
  expect(successor).not.toBe(first);
  expect(deliveredBySuccessor).toBe(true);
  expect(day).toBeGreaterThanOrEqual(3);
  expect(checks.filter(([, ok]) => !ok)).toEqual([]);
});
