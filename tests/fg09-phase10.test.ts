import { expect, it } from 'vitest';
import {
  advance,
  createPlay,
  requestOutputTransfer,
  setWorkerTarget,
  consumeStored,
  storedQuantity,
  totalQuantity,
  pause,
  resume,
  queryFacilityLabor,
  type GameState,
  type StageDefinition,
} from 'game-core';
import { withdrawHaulOrder } from '../packages/game-core/src/logistics/withdraw';
import { slot } from '../apps/web-game/src/dev/harness/seeds/fg09';
import { queue, interrupt, buffer } from '../apps/web-game/src/dev/harness/seeds/fg09-hauls';
type S = GameState;
function ok(r: { ok: boolean; state: S }) {
  expect(r.ok).toBe(true);
  return r.state;
}
const play = (d: StageDefinition) => {
  let s = createPlay(d, { playId: 'phase10' });
  for (const load of d.initialOutputBuffer)
    for (let i = 0; i < load.quantity; i++) s = requestOutputTransfer(s, load.facilityId);
  return s;
};
const tick = (s: S, ms = 100) => ok(advance(s, ms));
const staff = (s: S, f: string, n: number) => ok(setWorkerTarget(s, f, n));
const holds = (s: S) => s.economy.inboundReservations;
const waits = (s: S) =>
  [...s.economy.inboundWaits].sort((a, b) => a.waitingSequence - b.waitingSequence);
const stock = (s: S) => storedQuantity(s, 'plank');
const consume = (s: S, resourceId = 'plank') =>
  ok(
    consumeStored(s, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId,
      quantity: 1,
    }),
  );
function until(s: S, fn: (x: S) => boolean, check?: (x: S) => void) {
  for (let i = 0; i < 600 && !fn(s); i++) {
    check?.(s);
    s = tick(s, 50);
  }
  check?.(s);
  expect(fn(s)).toBe(true);
  return s;
}
function cleared(s: S, id: string) {
  for (const list of [holds(s), waits(s)])
    expect(list.some((x) => x.haulTaskId === id)).toBe(false);
  for (const list of [s.logistics.activities, s.production.tasks, s.logistics.hauls])
    expect(list.some((x) => x.id === id)).toBe(false);
}
function withdraw(s: S, id: string) {
  const next = ok(withdrawHaulOrder(s, id));
  cleared(next, id);
  expect(withdrawHaulOrder(next, id)).toMatchObject({ ok: false, reason: 'unknown-haul' });
  return next;
}
for (const local of [true, false]) {
  const kind = local ? 'buffer' : 'warehouse',
    f = local ? 'gather-1' : 'mill-1',
    resource = local ? 'wood' : 'plank',
    dest = local ? f : 'storage-1';
  const cargo = (s: S) => (local ? s.logistics.carries : s.production.carries);
  const tasks = (s: S) => (local ? s.logistics.activities : s.production.tasks);
  const source = (s: S) =>
    local ? s.logistics.sources[0]?.quantity : s.production.outputBuffer[0]?.quantity;
  function start() {
    const d = slot.createStage();
    const stage = local
      ? {
          ...d,
          storageCatalog: [
            {
              facilityKind: 'test-gather',
              slotCount: 1,
              slotCapacityVolume: 1,
              allowedResourceIds: ['wood'],
            },
          ],
        }
      : interrupt.createStage();
    const s = until(staff(play(stage), f, 1), (x) =>
      local ? holds(x).length === 1 : tasks(x).length === 1,
    );
    expect(cargo(s)).toHaveLength(0);
    expect(holds(s)).toHaveLength(local ? 1 : 0);
    if (local) expect(holds(s)[0]?.destinationFacilityId).toBe(dest);
    return s;
  }
  function stop(s: S) {
    const t = staff(s, f, 0);
    expect(queryFacilityLabor(t, f)?.generalTarget).toBe(0);
    expect(holds(t)).toEqual(holds(s));
    expect(cargo(t)).toEqual(cargo(s));
    expect(source(t)).toBe(source(s));
    return t;
  }
  function cancel() {
    const s = start(),
      id = tasks(s)[0]!.id;
    const t = withdraw(stop(s), id);
    for (const x of [t, tick(t, 20000)]) {
      cleared(x, id);
      expect(source(x)).toBe(local ? 4 : 1);
      expect(cargo(x)).toHaveLength(0);
      expect(storedQuantity(x, resource)).toBe(0);
      expect(
        x.behavior?.activeUnits.filter((u) => u.kind === 'wu-13' || u.kind === 'wu-04') ?? [],
      ).toHaveLength(0);
    }
    return { t, id };
  }
  it('C01 ' + kind + ' withdraws before acquisition', () => {
    const { t } = cancel();
    const b = until(staff(t, f, 1), (x) => holds(x).length === 1);
    expect(holds(b)[0]?.destinationFacilityId).toBe(dest);
  });
  it('E07 ' + kind + ' separates staffing from termination', () => {
    const a = start();
    const b = until(start(), (x) => cargo(x).length === 1);
    for (const s of [a, b]) {
      const end = tick(stop(s), 20000);
      expect(storedQuantity(end, resource)).toBe(1);
      expect(totalQuantity(end, resource)).toBe(1);
      expect(cargo(end)).toHaveLength(0);
      expect(holds(end)).toHaveLength(0);
    }
    const dropped = withdraw(stop(b), tasks(b)[0]!.id);
    expect(cargo(dropped)).toHaveLength(0);
    expect(dropped.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: resource, quantity: 1 }),
    ]);
    expect(totalQuantity(dropped, resource)).toBe(1);
    expect(storedQuantity(dropped, resource)).toBe(0);
  });
  it('S04 ' + kind + ' reuses released space and rejects mismatched delivery', () => {
    const { t, id } = cancel();
    const b = until(staff(t, f, 1), (x) => cargo(x).length === 1);
    cleared(b, id);
    const job = tasks(b)[0]!;
    expect(holds(b)).toEqual([
      expect.objectContaining({ haulTaskId: job.id, destinationFacilityId: dest, quantity: 1 }),
    ]);
    const broken = local
      ? {
          ...b,
          logistics: {
            ...b.logistics,
            carries: b.logistics.carries.map((c) => ({ ...c, quantity: 2 })),
          },
        }
      : {
          ...b,
          production: {
            ...b.production,
            carries: b.production.carries.map((c) => ({ ...c, quantity: 2 })),
          },
        };
    const end = tick(broken, 20000);
    expect(storedQuantity(end, resource)).toBe(0);
    expect(holds(end)).toEqual(holds(b));
    expect(cargo(end)).toEqual(cargo(broken));
    expect(end.residents[0]?.cell).toEqual(tasks(end)[0]?.approach);
  });
}
it('S01 independent buffers compete then deliver in two rounds', () => {
  let s = staff(
    staff(play({ ...queue.createStage(), initialStorage: [] }), 'mill-1', 1),
    'mill-2',
    1,
  );
  let used = 0;
  function check(x: S) {
    expect(stock(x) + holds(x).length).toBeLessThanOrEqual(1);
    expect(totalQuantity(x, 'plank') + used).toBe(2);
  }
  s = until(s, (x) => holds(x).length === 1 && waits(x).length === 1, check);
  const a = holds(s)[0]!.haulTaskId,
    b = waits(s)[0]!.haulTaskId;
  expect(a).not.toBe(b);
  const winner = s.production.tasks.find((t) => t.id === a)!,
    loser = s.production.tasks.find((t) => t.id === b)!;
  expect(winner.facilityId).not.toBe(loser.facilityId);
  expect(s.production.carries).toEqual([
    expect.objectContaining({ facilityId: winner.facilityId, quantity: 1 }),
  ]);
  s = until(s, (x) => stock(x) === 1, check);
  expect(s.production.outputBuffer).toEqual([
    expect.objectContaining({ facilityId: loser.facilityId, quantity: 1 }),
  ]);
  expect(waits(s)[0]?.haulTaskId).toBe(b);
  s = consume(s);
  used++;
  s = until(s, (x) => holds(x).length === 1, check);
  expect(holds(s)[0]?.haulTaskId).toBe(b);
  s = until(s, (x) => stock(x) === 1, check);
  cleared(s, a);
  cleared(s, b);
  expect(s.production.carries).toEqual([]);
  expect(s.production.outputBuffer).toEqual([]);
});
it('S01 single buffer control serializes two rounds', () => {
  let s = staff(play(buffer.createStage()), 'mill-1', 2);
  for (let i = 0; i < 2; i++) {
    if (i) s = consume(s);
    s = until(
      s,
      (x) => stock(x) === 1,
      (x) => {
        expect(x.production.tasks.length).toBeLessThanOrEqual(1);
        expect(totalQuantity(x, 'plank')).toBe(4 - i);
      },
    );
    expect(s.production.outputBuffer[0]?.quantity).toBe(3 - i);
  }
});

for (const index of [0, 1]) {
  it('S05 cancels ' + (index ? 'middle' : 'head') + ' after staffing swap', () => {
    const d = queue.createStage(),
      ids = ['a', 'b', 'c', 'd'];
    const residents = ids.map((id, i) => ({ id, x: 3, y: 2 + i * 3 }));
    let s = play({
      ...d,
      residents,
      initialFood: residents.map((r) => ({ residentId: r.id, hungryAt: 100000, lastMealAt: 480 })),
      initialLaborEligibility: ids.map((residentId) => ({ residentId, eligible: true })),
      initialFacilities: [
        ...d.initialFacilities.filter((f) => f.kind === 'storage'),
        ...ids.map((id, i) => ({
          id,
          kind: 'mill',
          anchor: { x: 2, y: 2 + i * 3 },
          rotation: 0 as const,
        })),
      ],
      initialOutputBuffer: ids.map((facilityId) => ({
        facilityId,
        resourceId: 'plank',
        quantity: 1,
      })),
    });
    for (let i = 0; i < 3; i++) s = until(staff(s, ids[i]!, 1), (x) => waits(x).length === i + 1);
    const original = waits(s);
    const workers = (x: S) =>
      ids.slice(0, 3).map((id) => queryFacilityLabor(x, id)?.generalAssignedIds[0]);
    const before = workers(s);
    expect(s.production.tasks.every((t) => t.residentId === null)).toBe(true);
    s = tick(ok(pause(s)), 10000);
    expect(waits(s)).toEqual(original);
    s = ok(resume(s));
    for (const id of ['a', 'b']) s = staff(s, id, 0);
    for (const id of ['b', 'a']) s = staff(s, id, 1);
    s = tick(s);
    expect(workers(s)).toEqual([before[1], before[0], before[2]]);
    expect(waits(s)).toEqual(original);
    const cancelled = original[index]!.haulTaskId;
    const facility = s.production.tasks.find((t) => t.id === cancelled)!.facilityId;
    s = withdraw(staff(s, facility, 0), cancelled);
    const left = original.filter((w) => w.haulTaskId !== cancelled);
    expect(waits(s)).toEqual(left);
    s = until(staff(s, 'd', 1), (x) => waits(x).length === 3);
    expect(waits(s).slice(0, 2)).toEqual(left);
    const order = waits(s).map((w) => w.haulTaskId);
    expect(s.production.tasks.find((t) => t.id === order[2])?.facilityId).toBe('d');
    for (let i = 0; i < 3; i++) {
      s = consume(s, i ? 'plank' : 'stone');
      s = until(s, (x) => holds(x).length === 1);
      expect(holds(s)[0]?.haulTaskId).toBe(order[i]);
      expect(waits(s).map((w) => w.haulTaskId)).toEqual(order.slice(i + 1));
      s = until(s, (x) => stock(x) === 1);
      cleared(s, cancelled);
      cleared(s, order[i]!);
    }
    expect(s.production.outputBuffer).toEqual([
      expect.objectContaining({ facilityId: facility, quantity: 1 }),
    ]);
  });
}
