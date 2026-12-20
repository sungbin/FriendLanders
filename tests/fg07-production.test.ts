import { advance, createPlay } from 'game-core';
import { expect, it } from 'vitest';
import {
  cycle,
  stay,
  type ProductionTrace,
} from '../apps/web-game/src/dev/harness/seeds/fg07-production';

function traceOf(plan: typeof cycle | typeof stay): ProductionTrace {
  let state = plan.setup(createPlay(plan.createStage(), { playId: plan.id }));
  const trace = [plan.sample(state)];
  for (let i = 0; i < plan.steps; i += 1) {
    const step = advance(state, plan.stepMs);
    if (!step.ok) throw Error(step.reason);
    state = step.state;
    trace.push(plan.sample(state));
  }
  return trace;
}

it('turns one stored wood into a plank in the output buffer over game time', () => {
  const first = traceOf(cycle);
  const second = traceOf(cycle);
  expect(second).toEqual(first);
  expect(cycle.checks.made(first).pass, cycle.checks.made(first).actual).toBe(true);
  expect(cycle.checks.conserved(first).pass).toBe(true);
  expect(cycle.checks.resumed(first).pass, cycle.checks.resumed(first).actual).toBe(true);
});

it('rejects a buffer reading that did not consume wood', () => {
  const trace = traceOf(cycle);
  const ready = trace.findIndex((row) => row.buffer === 1);
  expect(ready).toBeGreaterThan(0);
  const forged = trace.map((row, index) => (index === ready ? { ...row, wood: 2, plank: 0 } : row));
  expect(cycle.checks.made(forged).pass).toBe(false);
  const overflow = trace.map((row, index) => (index === ready ? { ...row, buffer: 2 } : row));
  expect(cycle.checks.conserved(overflow).pass).toBe(false);
  const unreserved = trace.map((row) => ({ ...row, reserved: 0 }));
  expect(cycle.checks.resumed(unreserved).pass).toBe(false);
  const skipped = trace.map((row) =>
    row.work === 1 && row.plank === 1 ? { ...row, work: 0 } : row,
  );
  expect(cycle.checks.resumed(skipped).pass).toBe(false);
});

it('does not start another cycle when storage cannot accept the plank', () => {
  const first = traceOf(stay);
  const second = traceOf(stay);
  expect(second).toEqual(first);
  expect(stay.checks.stayed(first).pass, stay.checks.stayed(first).actual).toBe(true);
  const restarted = first.map((row, index) =>
    index === first.length - 1 ? { ...row, work: 1, plank: 2, wood: 1 } : row,
  );
  expect(stay.checks.stayed(restarted).pass).toBe(false);
});
