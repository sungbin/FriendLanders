import { isDeepStrictEqual as equal } from 'node:util';
import assert from 'node:assert/strict';
import { get } from './validate.mjs';

export function observeHaul(core, start, kind, key) {
  const good = (r) => {
    assert(r.ok, r.reason);
    return r.state;
  };
  for (const item of start.production.outputBuffer)
    start = core.requestOutputTransfer(start, item.facilityId);
  let s = good(core.setWorkerTarget(start, 'mill-1', kind === 'buffer' ? 2 : 1));
  const stock = () => core.storedQuantity(s, 'plank');
  const total = () => core.totalQuantity(s, 'plank');
  const holds = () => s.economy.inboundReservations;
  const waits = () => s.economy.inboundWaits;
  const carried = () => s.production.carries;
  const load = (id) => s.production.outputBuffer.find((b) => b.facilityId === id)?.quantity ?? 0;
  const trace = [];
  function tick(ms = 100) {
    s = good(core.advance(s, ms));
    trace.push([total(), stock(), holds().length, carried().length]);
  }
  function until(fn) {
    for (let i = 0; i < 400 && !fn(); i++) tick();
    assert(fn(), 'Timeout ' + kind + ' ' + key + ' ' + JSON.stringify(trace.slice(-3)));
  }
  function claim() {
    const h = holds()[0],
      c = carried()[0];
    return [
      holds().length,
      h?.resourceId,
      h?.quantity,
      c?.resourceId,
      c?.quantity,
      s.production.tasks.some((t) => t.id === h?.haulTaskId && t.residentId === c?.residentId),
      stock(),
    ];
  }
  const common = { claim: [1, 'plank', 1, 'plank', 1, true, 0] };
  const values = {},
    expected = { ...common };
  if (kind === 'queue') {
    s = good(core.setWorkerTarget(s, 'mill-2', 1));
    until(() => waits().length === 2);
    const [first, second] = [...waits()].sort((a, b) => a.waitingSequence - b.waitingSequence);
    const task = (w) => s.production.tasks.find((t) => t.id === w.haulTaskId);
    const loser = task(second).facilityId;
    values.blocked = [
      load('mill-1'),
      load('mill-2'),
      holds().length,
      carried().length,
      first.waitingSequence < second.waitingSequence,
    ];
    expected.blocked = [1, 1, 0, 0, true];
    s = good(
      core.consumeStored(s, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'stone',
        quantity: 1,
      }),
    );
    until(() => carried().length === 1);
    values.claim = claim();
    values.fifo = [
      holds()[0]?.haulTaskId === first.haulTaskId,
      load(task(first).facilityId),
      total(),
    ];
    expected.fifo = [true, 0, 2];
    for (let i = 0; i < 25; i++) {
      tick();
      assert.equal(holds()[0]?.haulTaskId, first.haulTaskId);
      assert.equal(load(loser), 1);
    }
    values.waiting = [
      waits().some((w) => w.haulTaskId === second.haulTaskId),
      task(second)?.residentId === null,
      holds().some((h) => h.haulTaskId === second.haulTaskId),
      load(loser),
      carried().some((c) => c.facilityId === loser),
      carried().some((c) => c.residentId === 'resident-2'),
      holds().length,
      total(),
    ];
    expected.waiting = [true, true, false, 1, false, false, 1, 2];
  } else {
    if (key === 'R01') {
      s = {
        ...s,
        economy: {
          ...s.economy,
          inboundReservations: [
            {
              reservationId: 'orphan',
              haulTaskId: 'missing',
              destinationFacilityId: 'storage-1',
              destinationSlotId: 'storage-1:slot-1',
              resourceId: 'stone',
              quantity: 1,
            },
          ],
        },
      };
      tick();
      values.orphan = [
        holds().some((h) => h.haulTaskId === 'missing'),
        waits().some((w) => w.haulTaskId === 'missing'),
        carried().length,
        load('mill-1'),
        total(),
      ];
      expected.orphan = [false, false, 0, 1, 1];
    }
    until(() => carried().length === 1);
    values.claim = claim();
    const previous = holds()[0]?.haulTaskId;
    if (kind === 'buffer') {
      values.batch = [load('mill-1'), total(), trace.every(([q]) => q === 4)];
      expected.batch = [3, 4, true];
    }
    if (kind === 'interrupt') {
      const before = [carried(), holds(), stock(), total()];
      s = good(core.pause(s));
      tick(10000);
      values.pause = equal(before, [carried(), holds(), stock(), total()]);
      expected.pause = true;
      s = good(core.resume(s));
      values.full = core.inboundCapacity(
        s,
        'storage-1',
        'storage-1:slot-1',
      ).availableIncomingVolume;
      expected.full = 0;
      if (key === 'D02') {
        s = {
          ...s,
          production: { ...s.production, carries: carried().map((c) => ({ ...c, quantity: 2 })) },
        };
        tick(20000);
        const task = s.production.tasks.find((t) => t.id === previous);
        const cell = s.residents.find((r) => r.id === task?.residentId)?.cell;
        values.mismatch = [
          stock(),
          equal(holds(), before[1]),
          carried()[0]?.quantity,
          !!cell && equal(cell, task.approach),
        ];
        expected.mismatch = [0, true, 2, true];
      } else {
        until(() => stock() === 1);
        values.commit = [
          stock(),
          total(),
          carried().length,
          holds().length,
          trace.every(([q, stored, n, c]) => q === 1 && stored + n <= 1 && n === c),
        ];
        expected.commit = [1, 1, 0, 0, true];
      }
    }
    if (kind === 'recovery') {
      const id = carried()[0].residentId;
      // R02 tests contention for the public slot. Let the carrier reach its side of the map.
      if (key === 'R02')
        until(() => s.residents.find((r) => r.id === id).cell.x >= 9 && carried().length === 1);
      const cell = s.residents.find((r) => r.id === id).cell;
      const day = s.time.day + 3;
      s = {
        ...s,
        time: { ...s.time, day, minuteOfDay: 479, accumulatorUnits: 0n, accumulatorFraction: 0 },
        food: {
          ...s.food,
          residents: s.food.residents.map((r) => ({
            ...r,
            lastMealAt: r.residentId === id ? 0 : (day - 1) * s.stage.ticksPerDay + 480,
          })),
        },
      };
      tick();
      const pile = s.economy.recoveries[0];
      values.deathSite = [
        s.residents.some((r) => r.id === id),
        s.production.tasks.some((t) => t.id === previous || t.residentId === id),
        carried().length,
        holds().some((h) => h.haulTaskId === previous),
        s.economy.recoveries.length,
        pile?.resourceId,
        pile?.quantity,
        pile?.x === cell.x && pile?.y === cell.y,
        total(),
      ];
      expected.deathSite = [false, false, 0, false, 1, 'plank', 1, true, 1];
      if (key === 'R02') {
        // A later recovery competes for the already claimed single slot.
        const first = s.logistics.recoveryHauls.find((t) => t.recoveryId === pile.id)?.id;
        s = {
          ...s,
          economy: {
            ...s.economy,
            recoveries: [
              ...s.economy.recoveries,
              { id: 'later', resourceId: 'stone', quantity: 1, x: 3, y: 6 },
            ],
          },
        };
        tick();
        const later = s.logistics.recoveryHauls.find((t) => t.recoveryId === 'later')?.id;
        values.recoveryOrder = [
          !!first,
          !!later,
          holds()[0]?.haulTaskId === first && holds()[0]?.destinationFacilityId === 'storage-1',
          waits().some((w) => w.haulTaskId === later),
        ];
        expected.recoveryOrder = [true, true, true, true];
      }
      let pickups = 0,
        last = 0,
        valid = true;
      for (let i = 0; i < 400 && !stock(); i++) {
        const loads = s.logistics.carries;
        if (loads.length && !last) pickups++;
        last = loads.length;
        const goods = [...loads, ...s.economy.recoveries.filter((g) => g.resourceId === 'plank')];
        valid &&=
          total() === 1 &&
          goods.length === 1 &&
          goods[0].quantity === 1 &&
          goods[0].resourceId === 'plank' &&
          core.availableForNewSupply(s, 'plank') === 0;
        if (last)
          valid &&=
            holds().length === 1 &&
            holds()[0].haulTaskId !== previous &&
            s.logistics.recoveryHauls.some(
              (t) => t.id === holds()[0].haulTaskId && t.residentId === loads[0].residentId,
            );
        tick();
      }
      values.redeposit = [
        pickups,
        valid,
        stock(),
        total(),
        holds().length,
        s.logistics.carries.length,
        s.economy.recoveries.filter((g) => g.resourceId === 'plank').length,
      ];
      expected.redeposit = [1, true, 1, 1, 0, 0, 0];
    }
  }
  return { values, expected };
}

export async function runHauls({ core, vite, d, cases, recordedAt, build }) {
  const jobs = [];
  for (const c of cases)
    for (const b of c.bindings) {
      if (!b.seedId) continue;
      const seed = get(d.seeds, b.seedId, b.seedVersion);
      if (!seed.world.module.endsWith('/fg09-hauls.ts')) continue;
      jobs.push({ c, b, seed });
    }
  async function run({ c, b, seed }) {
    const plan = (await vite.ssrLoadModule('/' + seed.world.module))[seed.world.export];
    const start = core.createPlay(plan.createStage(), { playId: seed.id });
    const { values, expected } = observeHaul(core, start, seed.world.export, c.id.slice(-3));
    const outcomes = b.assertionRefs.map(({ assertionId, version }) => {
      const { checkId } = get(d.assertions, assertionId, version).rule;
      assert(Object.hasOwn(values, checkId) && Object.hasOwn(expected, checkId), assertionId);
      return {
        assertionId,
        verdict: equal(values[checkId], expected[checkId]) ? 'PASS' : 'FAIL',
        actual: JSON.stringify({ [checkId]: values[checkId], expected: expected[checkId] }),
        evidence: ['tools/specification/catalog-v2/fg09-hauls.mjs#' + checkId],
      };
    });
    return {
      id: ['RUN', c.id, b.bindingId.toUpperCase(), Date.parse(recordedAt)].join('-'),
      caseId: c.id,
      caseVersion: c.version,
      bindingId: b.bindingId,
      recordedAt,
      build,
      outcomes,
    };
  }
  const runs = [];
  for (const job of jobs) runs.push(await run(job));
  for (const [i, job] of [...jobs.entries()].reverse()) assert.deepEqual(await run(job), runs[i]);
  return runs;
}
