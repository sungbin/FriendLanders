import { runHauls } from './fg09-hauls.mjs';
import { get, summary } from './validate.mjs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import assert from 'node:assert/strict';

export function audit({ d, read }) {
  const old = readFileSync('specifications/07-test-cases/fg-09-inbound-storage.md', 'utf8').split(
    /\r?\n/,
  );
  const mapping = read('migration');
  const current = d.cases.filter((c) => c.version === 1 && mapping.some((m) => m.caseId === c.id));
  const refs = new Set(
    d.cases.flatMap((c) => c.bindings.flatMap((b) => b.assertionRefs.map((a) => a.assertionId))),
  );
  for (const a of d.assertions) assert(refs.has(a.id), 'Unused FG-09 assertion ' + a.id);
  assert.equal(current.length, 52);
  assert.deepEqual(
    mapping.map((m) => m.legacyId).sort(),
    old
      .filter((l) => l.split('|').length === 15)
      .map((l) => l.split('|')[1]?.trim())
      .filter((id) => /^TC-[A-Z]\d\d$/.test(id))
      .sort(),
  );
  assert.deepEqual(mapping.map((m) => m.caseId).sort(), current.map((c) => c.id).sort());
  for (const m of mapping) {
    const row = old[m.line - 1].split('|').map((t) => t.trim());
    const c = get(d.cases, m.caseId, 1);
    assert.equal(row[1], m.legacyId);
    assert.equal(row[2], c.title);
    assert.deepEqual(
      row[3].split(', '),
      c.requirements.map((r) => r.id),
    );
    assert(c.action.startsWith(row.slice(5, 8).join(' · ')), c.id);
  }
}
export function handles(seed) {
  return seed?.world?.module.endsWith('/fg09.ts') || seed?.world?.module.endsWith('/fg09-hauls.ts');
}
export async function run({ d, cases, build, recordedAt }) {
  const require = createRequire(import.meta.url);
  const { createServer } = await import(
    pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] })).href
  );
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
    resolve: { alias: { 'game-core': path.resolve('packages/game-core/src/index.ts') } },
  });
  try {
    const core = await vite.ssrLoadModule('/packages/game-core/src/index.ts');
    const facilityId = 'storage-1',
      slotId = facilityId + ':slot-1';
    const stock = (quantity, n = 1) => ({
      facilityId,
      slotId: facilityId + ':slot-' + n,
      resourceId: 'wood',
      quantity,
    });
    const reserve = (s, q = 2, h = 'haul-1', resourceId = 'wood') =>
      core.reserveInboundStorage(s, { ...stock(q), haulTaskId: h, resourceId });
    const accept = (r) => {
      assert(r.ok, r.reason);
      return r.state;
    };
    const holds = (s) => s.economy.inboundReservations;
    const slot = (s) => s.economy.storage[0].slots[0];
    const stored = (s) => core.storedQuantity(s, 'wood');
    const total = (s) => core.totalQuantity(s, 'wood');
    const cap = (s) => core.inboundCapacity(s, facilityId, slotId);
    const store = (s, q, n) => accept(core.storeResource(s, stock(q, n)));
    function observe(k, s) {
      const held = (q = 2) => accept(reserve(s, q));
      const reject = (before, fn) => {
        const snapshot = structuredClone(before);
        const r = fn(before);
        return !r.ok && isDeepStrictEqual(snapshot, r.state) && isDeepStrictEqual(snapshot, before);
      };
      if (['A01', 'A07'].includes(k)) {
        const t = held();
        return {
          typed: [slot(t).resourceId, slot(t).quantity, holds(t).length, holds(t)[0]?.quantity],
          noStock: [stored(t), total(t)],
        };
      }
      if (['A03', 'A05'].includes(k)) {
        const t = accept(reserve(held(), 2, 'haul-2'));
        return {
          pair: holds(t)
            .map((h) => [h.haulTaskId, h.resourceId, h.quantity])
            .sort(),
          full: cap(t).availableIncomingVolume,
        };
      }
      if (['A02', 'C05'].includes(k)) {
        const t = k === 'A02' ? store(s, 3) : held(3);
        const op = (x, q) => (k === 'A02' ? reserve(x, q) : core.storeResource(x, stock(q)));
        const unchanged = reject(t, (x) => op(x, 2));
        const end = accept(op(t, 1));
        return {
          limit: [
            unchanged,
            cap(end).availableIncomingVolume,
            stored(end) + cap(end).reservedIncomingVolume,
          ],
        };
      }
      if (k === 'A04') return { unchanged: reject(s, (x) => reserve(x, 5)) };
      if (k === 'A06')
        return {
          unchanged: [store(s, 2), held()]
            .map((t) => reject(t, (x) => reserve(x, 1, 'haul-2', 'food')))
            .every(Boolean),
        };
      if (k === 'A08') {
        const t = held(),
          u = accept(core.releaseInboundStorageReservation(t, holds(t)[0].reservationId));
        return {
          unlock: [
            slot(u).resourceId,
            holds(u).length,
            slot(accept(reserve(u, 1, 'haul-2', 'food'))).resourceId,
          ],
        };
      }
      if (k === 'S07') {
        const t = held();
        return {
          unchanged: reject(t, (x) => reserve(x)),
          single: [holds(t).length, stored(t), t.logistics.sources[0].quantity],
        };
      }
      if (k === 'E01') return { source: [s.logistics.sources[0].quantity, total(s)] };
      if (k === 'E03') {
        const t = store(s, 2),
          u = accept(core.consumeStored(t, stock(1)));
        return { consume: [stored(t), total(t), stored(u), total(u)] };
      }
      if (k === 'E04') {
        const t = store(store(s, 2), 3, 2);
        return { sum: [...t.economy.storage[0].slots.map((a) => a.quantity), total(t)] };
      }
      if (k === 'E05') {
        const t = accept(reserve(store(s, 3), 1));
        return {
          supply: [
            core.availableForNewSupply(t, 'wood'),
            core.availableForNewSupply(
              {
                ...t,
                economy: {
                  ...t.economy,
                  reservations: [{ id: 'out', resourceId: 'wood', quantity: 1 }],
                },
              },
              'wood',
            ),
          ],
        };
      }
      assert(['C06', 'D01', 'D03', 'D04', 'D05', 'D06'].includes(k));
      const t = held();
      const commit = (x, quantity = 2) =>
        core.commitInboundStorage(x, {
          reservationId: k === 'D04' ? 'missing' : holds(t)[0].reservationId,
          haulTaskId: k === 'C06' ? 'haul-2' : 'haul-1',
          quantity,
        });
      if (['C06', 'D04', 'D05'].includes(k))
        return { unchanged: reject(t, (x) => commit(x, k === 'D05' ? 1 : 2)) };
      const unchanged = k === 'D06' ? reject(t, (x) => commit(x, 1)) : undefined;
      const u = accept(commit(t));
      if (k === 'D03') return { unchanged: reject(u, (x) => commit(x)) };
      return { committed: [stored(u), holds(u).length], unchanged };
    }
    const expected = {
      typed: ['wood', 0, 1, 2],
      noStock: [0, 0],
      pair: [
        ['haul-1', 'wood', 2],
        ['haul-2', 'wood', 2],
      ],
      full: 0,
      limit: [true, 0, 4],
      unchanged: true,
      unlock: [null, 0, 'food'],
      single: [1, 0, 4],
      source: [4, 0],
      consume: [2, 2, 1, 1],
      sum: [2, 3, 5],
      supply: [3, 2],
      committed: [2, 0],
    };
    async function execute(c) {
      const b = c.bindings[0],
        seed = get(d.seeds, b.seedId, b.seedVersion);
      const plan = (await vite.ssrLoadModule('/' + seed.world.module))[seed.world.export];
      const s = core.createPlay(plan.createStage(), { playId: seed.id });
      assert.deepEqual([stored(s), holds(s).length, cap(s).availableIncomingVolume], [0, 0, 4]);
      const values = observe(c.id.slice(-3), s);
      const outcomes = b.assertionRefs.map(({ assertionId, version }) => {
        const { checkId, kind } = get(d.assertions, assertionId, version).rule;
        if (kind === 'MANUAL')
          return {
            assertionId,
            actual: 'Carry 입고 전후 수동 확인 필요',
            verdict: 'NOT_RUN',
            evidence: [],
          };
        assert(Object.hasOwn(expected, checkId) && Object.hasOwn(values, checkId), assertionId);
        const actual = JSON.stringify({ [checkId]: values[checkId], expected: expected[checkId] });
        return {
          assertionId,
          actual,
          verdict: isDeepStrictEqual(values[checkId], expected[checkId]) ? 'PASS' : 'FAIL',
          evidence: ['tools/specification/catalog-v2/fg-09-adapter.mjs#' + checkId],
        };
      });
      return {
        id: 'RUN-' + c.id.slice(5) + '-' + Date.parse(recordedAt),
        caseId: c.id,
        caseVersion: c.version,
        bindingId: b.bindingId,
        recordedAt,
        build,
        outcomes,
      };
    }

    const auto = cases.flatMap((c) =>
      c.bindings.filter((b) => b.seedId === 'SEED-FG09-SLOT').map((b) => ({ ...c, bindings: [b] })),
    );
    const runs = [];
    for (const c of auto) runs.push(await execute(c));
    for (const c of [...auto].reverse())
      assert.deepEqual(
        await execute(c),
        runs.find((r) => r.caseId === c.id && r.bindingId === c.bindings[0].bindingId),
      );

    runs.push(...(await runHauls({ core, vite, d, cases, recordedAt, build })));
    // Negative control: perturb one common criterion, then one case-specific criterion.
    for (const [name, ids] of [
      ['pair', ['A03', 'A05']],
      ['full', ['A03']],
    ]) {
      const saved = expected[name];
      expected[name] = null;
      const affected = [];
      for (const c of auto) if (summary(await execute(c)) === 'FAIL') affected.push(c.id.slice(-3));
      expected[name] = saved;
      assert.deepEqual(
        [...new Set(affected)].sort(),
        ids.filter((id) => auto.some((c) => c.id.endsWith(id))),
      );
    }

    return runs;
  } finally {
    await vite.close();
  }
}
