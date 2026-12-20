import { advance, createPlay } from 'game-core';
import { expect, it } from 'vitest';
import { detour, type DetourTrace } from '../apps/web-game/src/dev/harness/seeds/fg02-detour';

function traceOf(): DetourTrace {
  let state = detour.setup(createPlay(detour.createStage(), { playId: detour.id }));
  const trace = [detour.sample(state)];
  for (let i = 0; i < detour.steps; i += 1) {
    const step = advance(state, detour.stepMs);
    if (!step.ok) throw Error(step.reason);
    state = step.state;
    trace.push(detour.sample(state));
  }
  return trace;
}

it('walks around water and arrives without entering it', () => {
  const first = traceOf();
  const second = traceOf();
  expect(second).toEqual(first);
  expect(detour.checks.around(first).pass, detour.checks.around(first).actual).toBe(true);
});

it('rejects a trace that steps onto the water', () => {
  const trace = traceOf();
  const forged = trace.map((row, index) => (index === 1 ? { ...row, x: 2, y: 1, nextX: null, nextY: null } : row));
  expect(detour.checks.around(forged).pass).toBe(false);
});
