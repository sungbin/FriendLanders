import { expect, it } from 'vitest';
import { createPlay } from 'game-core';
import {
  buffer,
  queue,
  interrupt,
  recovery,
} from '../apps/web-game/src/dev/harness/seeds/fg09-hauls';
it.each([buffer, queue, interrupt, recovery])('creates isolated haul worlds %#', (seed) => {
  const a = createPlay(seed.createStage(), { playId: 'a' });
  const b = createPlay(seed.createStage(), { playId: 'b' });
  expect(a.production.outputBuffer).toEqual(b.production.outputBuffer);
  expect(a.production.outputBuffer).not.toBe(b.production.outputBuffer);
  expect(a.economy.inboundReservations).toHaveLength(0);
  expect(a.economy.storage[0]?.slots[0]?.capacityVolume).toBe(1);
});
