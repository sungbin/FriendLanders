import { it, expect } from 'vitest';
import {
  advance,
  createPlay,
  requestOutputTransfer,
  setWorkerTarget,
  setLaborEligibility,
  consumeStored,
  storedQuantity,
  totalQuantity,
  availableForNewSupply,
  queryFoodResident,
  placeFacility,
  type GameState,
  type StageDefinition,
} from 'game-core';
import { edibleSupply } from '../packages/game-core/src/food/sources';
import { queue, interrupt, recovery } from '../apps/web-game/src/dev/harness/seeds/fg09-hauls';

const slot = { facilityId: 'storage-1', slotId: 'storage-1:slot-1' };
function ok(r: { ok: boolean; state: GameState }) {
  expect(r.ok).toBe(true);
  return r.state;
}
const play = (def: StageDefinition) => createPlay(def, { playId: 'phase9' });
const tick = (s: GameState, ms = 100) => ok(advance(s, ms));
function until(s: GameState, match: (s: GameState) => boolean) {
  for (let i = 0; i < 300 && !match(s); i++) s = tick(s);
  expect(match(s)).toBe(true);
  return s;
}
const staff = (s: GameState, n: number) =>
  ok(setWorkerTarget(requestOutputTransfer(s, 'mill-' + n), 'mill-' + n, 1));
const load = (s: GameState, id: string) =>
  s.production.outputBuffer.find((b) => b.facilityId === id)?.quantity ?? 0;
it('B02 keeps blocked output and allows independent production', () => {
  const def = queue.createStage();
  for (const producer of [false, true]) {
    let s = staff(
      play({
        ...def,
        initialStorage: [],
        initialOutputBuffer: def.initialOutputBuffer.slice(0, producer ? 1 : 2),
      }),
      1,
    );
    s = until(s, (x) => x.production.carries.length === 1);
    const held = s.economy.inboundReservations;
    expect(held).toHaveLength(1);
    if (producer)
      s = {
        ...s,
        production: {
          ...s.production,
          inputStock: [{ facilityId: 'mill-2', resourceId: 'wood', quantity: 1 }],
        },
      };
    s = staff(s, 2);
    s = until(s, (x) => x.economy.inboundWaits.length > 0);
    expect(s.economy.inboundReservations).toEqual(held);
    expect(storedQuantity(s, 'plank')).toBe(0);
    expect(
      s.production.tasks.find((t) => t.id === s.economy.inboundWaits[0]?.haulTaskId)?.facilityId,
    ).toBe('mill-2');
    expect(load(s, 'mill-2')).toBe(1);
    expect(s.production.carries.map((c) => c.facilityId)).toEqual(['mill-1']);
    expect(s.production.inputStock).toEqual([]);
    expect(totalQuantity(s, 'plank')).toBe(2);
  }
});
it('S02 awards released capacity by wait order across worker IDs', () => {
  const d = queue.createStage();
  for (const order of [
    [1, 2],
    [2, 1],
  ] as const) {
    let s = play({
      ...d,
      initialStorage: [],
      initialOutputBuffer: d.initialOutputBuffer.map((b) => ({ ...b, quantity: 2 })),
    });
    if (order[0] === 2) s = ok(setLaborEligibility(s, 'resident-1', false));
    s = staff(requestOutputTransfer(s, 'mill-' + order[0]), order[0]);
    s = until(s, (x) => x.production.carries.length === 1);
    expect(s.production.carries[0]?.residentId).toBe('resident-' + order[0]);
    s = until(s, (x) => storedQuantity(x, 'plank') === 1);
    s = until(s, (x) => x.economy.inboundWaits.length === 1);
    const first = s.economy.inboundWaits[0]!;
    if (order[0] === 2) s = ok(setLaborEligibility(s, 'resident-1', true));
    s = staff(s, order[1]);
    s = until(s, (x) => x.economy.inboundWaits.length === 2);
    const second = s.economy.inboundWaits.find((w) => w.haulTaskId !== first.haulTaskId)!;
    expect(second.waitingSequence).toBeGreaterThan(first.waitingSequence);
    s = ok(consumeStored(s, { ...slot, resourceId: 'plank', quantity: 1 }));
    s = until(s, (x) => x.economy.inboundReservations.length > 0);
    expect(s.economy.inboundReservations.map((h) => h.haulTaskId)).toEqual([first.haulTaskId]);
    expect(s.production.tasks.find((t) => t.id === first.haulTaskId)?.residentId).toBe(
      'resident-' + order[0],
    );
    expect(s.economy.inboundWaits.map((w) => w.haulTaskId)).toEqual([second.haulTaskId]);
  }
});
it('F01 excludes hungry carrier and unrecovered food from edible supply', () => {
  const d = interrupt.createStage();
  const food = { resourceId: 'food', quantity: 1 };
  let s = play({
    ...d,
    storageCatalog: d.storageCatalog.map((x) => ({ ...x, allowedResourceIds: ['food'] })),
    productionCatalog: d.productionCatalog.map((x) => ({ ...x, outputs: [food] })),
    initialOutputBuffer: [{ ...food, facilityId: 'mill-1' }],
  });
  expect(edibleSupply(s)).toBe(1);
  s = until(staff(s, 1), (x) => x.production.carries.length === 1);
  s = {
    ...s,
    food: {
      ...s.food,
      residents: s.food.residents.map((r) => ({
        ...r,
        hungryAt: 0,
        lastMealAt: 1,
        supplyMark: null,
      })),
    },
    economy: { ...s.economy, recoveries: [{ ...food, id: 'pile', x: 1, y: 2 }] },
  };
  expect(queryFoodResident(s, 'resident-1')?.status).toBe('hungry');
  const task = s.production.tasks[0]!;
  expect(s.economy.inboundReservations.map((h) => h.haulTaskId)).toEqual([task.id]);
  expect(edibleSupply(s)).toBe(0);
  const t = tick(s, 1);
  expect(t.food.residents[0]?.lastMealAt).toBe(1);
  expect(t.food.tasks).toEqual([]);
  expect(t.production.carries).toEqual(s.production.carries);
  expect(t.production.tasks.some((x) => x.id === task.id)).toBe(true);
  expect(t.economy.inboundReservations).toEqual(s.economy.inboundReservations);
  expect(t.economy.recoveries).toEqual(s.economy.recoveries);
  expect(edibleSupply(t)).toBe(0);
});
function death(site: boolean) {
  let s = play({ ...recovery.createStage(), initialOutputBuffer: [] });
  const residentId = 'resident-1';
  const cell = s.residents[0]!.cell;
  const goods = { residentId, resourceId: 'wood', quantity: 1 };
  const dest = { storageId: 'storage-1', approach: { x: 2, y: 2 } };
  if (site) {
    s = ok(placeFacility(s, { kind: 'mill', anchor: { x: 6, y: 6 }, rotation: 0 }));
    const orderId = s.construction.orders[0]!.id;
    s = {
      ...s,
      constructionProgress: {
        ...s.constructionProgress,
        carries: [{ ...goods, orderId }],
        tasks: [{ ...dest, orderId, residentId, phase: 'to-site', resourceId: 'wood' }],
      },
    };
  } else {
    s = {
      ...s,
      production: {
        ...s.production,
        carries: [{ ...goods, facilityId: 'mill-1', direction: 'input' }],
        tasks: [
          {
            ...dest,
            id: 'input-1',
            facilityId: 'mill-1',
            direction: 'input',
            residentId,
            phase: 'to-facility',
            resourceId: 'wood',
          },
        ],
      },
    };
  }
  expect(totalQuantity(s, 'wood')).toBe(1);
  expect(s.economy.inboundReservations).toEqual([]);
  s = tick(
    {
      ...s,
      time: { ...s.time, day: 4, minuteOfDay: 479, accumulatorUnits: 0n, accumulatorFraction: 0 },
      food: {
        ...s.food,
        residents: s.food.residents.map((r) => ({
          ...r,
          lastMealAt: r.residentId === residentId ? 0 : 4800,
        })),
      },
    },
    42,
  );
  expect(s.residents.some((r) => r.id === residentId)).toBe(false);
  expect(s.economy.recoveries).toEqual([
    expect.objectContaining({ ...cell, quantity: 1, resourceId: 'wood' }),
  ]);
  let pickups = 0,
    carrying = false;
  for (let i = 0; i < 300; i++) {
    const stored = storedQuantity(s, 'wood');
    expect(totalQuantity(s, 'wood')).toBe(1);
    expect(availableForNewSupply(s, 'wood')).toBe(stored);
    expect(s.economy.reservations).toEqual([]);
    expect(s.constructionProgress.siteStock).toEqual([]);
    expect(s.production.inputStock).toEqual([]);
    for (const mod of [s.production, s.constructionProgress]) {
      expect(mod.carries).toEqual([]);
      expect(mod.tasks.some((t) => t.residentId === residentId)).toBe(false);
    }
    expect(s.economy.recoveries.length + s.logistics.carries.length + stored).toBe(1);
    if (stored === 1) break;
    if (s.logistics.carries.length) {
      if (!carrying) pickups++;
      expect(s.logistics.carries[0]).toMatchObject({ ...goods, residentId: 'resident-2' });
      const haul = s.logistics.recoveryHauls.find((h) => h.residentId === 'resident-2');
      expect(haul).toBeDefined();
      expect(s.economy.inboundReservations.map((h) => h.haulTaskId)).toEqual([haul?.id]);
    }
    carrying = s.logistics.carries.length === 1;
    s = tick(s);
  }
  expect(pickups).toBe(1);
  expect(storedQuantity(s, 'wood')).toBe(1);
  expect(s.economy.inboundReservations).toEqual([]);
}
it('C08 recovers construction material exactly once', () => death(true));
it('C09 recovers production input exactly once', () => death(false));
