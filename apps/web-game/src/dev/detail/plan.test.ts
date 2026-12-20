import { it, expect } from 'vitest';
import { resolveScenario } from '../harness/gate';
import { stoneScene } from '../harness/seeds/detail-001';
import { sample, validate, duration, loopTime } from './plan';
const plan = stoneScene.scene;
it('opens only the detail viewer in development', () => {
  const url = '?scenario=SCENE-001';
  expect(resolveScenario(url, true)).toMatchObject({
    kind: 'scene',
    scene: { world: null, scene: plan },
  });
  expect(resolveScenario(url, false).kind).toBe('play');
  expect(resolveScenario('?scenario=SCENE-008', true).kind).toBe('scene');
});
it('matches the four clip intervals including slider endpoints', () => {
  validate(plan);
  expect(duration(plan)).toBe(12);
  expect([0, 1.99, 2, 5.99, 6, 7.99, 8, 12].map((t) => sample(plan, t).index)).toEqual([
    0, 0, 1, 1, 2, 2, 3, 3,
  ]);
  expect(sample(plan, 4).progress).toBe(0.5);
  expect(sample(plan, 12).progress).toBe(1);
});
it('moves a single stone and restores its binding on backwards seek', () => {
  expect(
    [0, 1, 6.99, 7, 12, 4, 0.99].map(
      (t) => sample(plan, t).attached.get('stone')?.object ?? 'mine',
    ),
  ).toEqual(['mine', 'worker', 'worker', 'store', 'store', 'worker', 'mine']);
});
it('reports invalid object references and times', () => {
  expect(() => validate({ ...plan, objects: [...plan.objects, plan.objects[0]!] })).toThrow(
    'Duplicate',
  );
  expect(() => validate({ ...plan, timeline: [{ ...plan.timeline[0]!, seconds: 0 }] })).toThrow(
    'duration',
  );
  expect(() =>
    validate({
      ...plan,
      transfers: [{ id: 'missing', at: 1, target: { object: 'worker', sockets: ['grip-L'] } }],
    }),
  ).toThrow('Unknown');
  expect(() => validate({ ...plan, transfers: [...plan.transfers].reverse() })).toThrow('transfer');
});

it('wraps only the selected clip or the whole timeline even at high speed', () => {
  expect(loopTime(5.9, 0.2, 2, 6)).toBeCloseTo(2.1);
  expect(loopTime(11, 1, 0, 12)).toBe(0);
  expect(loopTime(6, 5, 6, 8)).toBe(7);
});
