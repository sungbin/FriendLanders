import { expect, it } from 'vitest';
import { advance, createPlay } from 'game-core';
import { reachable, blocked as barrier } from '../apps/web-game/src/dev/harness/seeds/fg09-route';

function haul(blocked: boolean) {
  const plan = blocked ? barrier : reachable;
  let s = plan.setup(createPlay(plan.createStage(), { playId: plan.id }));
  return () => {
    const step = advance(s, plan.stepMs);
    if (!step.ok) throw Error(step.reason);
    s = step.state;
    return plan.sample(s);
  };
}
it('delivers a plank only after crossing a reachable route', () => {
  const tick = haul(false);
  const visited = new Set<number>();
  for (let i = 0; i < 600; i++) {
    const { cell, carry, stock } = tick();
    if (carry) visited.add(cell.x);
    if (stock) {
      expect(visited.has(7)).toBe(true);
      expect(Math.abs(cell.x - 12) + Math.abs(cell.y - 4)).toBeLessThanOrEqual(1);
      return;
    }
  }
  throw Error('no delivery');
});
it('never delivers through an impassable terrain barrier', () => {
  const tick = haul(true);
  for (let i = 0; i < 600; i++) {
    const v = tick();
    expect(v.cell.x).toBeLessThan(7);
    expect(v.stock).toBe(0);
    expect(v.total).toBe(1);
    expect(v.available).toBe(0);
  }
});
it('keeps carried plank out of both endpoints until deposit', () => {
  const tick = haul(false);
  let moving = 0;
  for (let i = 0; i < 600; i++) {
    const v = tick();
    expect(v.total).toBe(1);
    expect(v.source + v.carry + v.stock).toBe(1);
    if (v.carry) {
      expect([v.source, v.stock, v.available]).toEqual([0, 0, 0]);
      moving++;
    }
    if (v.stock) {
      expect(moving).toBeGreaterThan(1);
      expect(v.available).toBe(1);
      return;
    }
  }
  throw Error('no deposit');
});

it('rejects remote delivery and double counting in the recorded trace', () => {
  const tick = haul(false);
  const trace = Array.from({ length: reachable.steps }, tick);
  const moving = trace.findIndex((v) => v.carry === 1);
  expect(moving).toBeGreaterThanOrEqual(0);
  expect(barrier.checks.barrier(trace).pass).toBe(false);
  expect(
    reachable.checks.exclusive(trace.map((v, i) => (i === moving ? { ...v, source: 1 } : v))).pass,
  ).toBe(false);
  expect(reachable.checks.delivery(trace.map((v) => ({ ...v, cell: { x: 3, y: 3 } }))).pass).toBe(
    false,
  );
});
