import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { init, groups, openCatalog, execute, append, resultsFor, checkIds } from './run.mjs';
import { caseStatus } from './status.mjs';

function pilot(t) {
  const root = mkdtempSync(join(tmpdir(), 'fg14-pilot-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const dir = join(root, 'fg-14');
  init('fg-14', root);
  assert.throws(() => init('fg-14', root), /EEXIST/);
  const write = (k, v) => writeFileSync(join(dir, k + '.json'), JSON.stringify(v));
  const standard = readFileSync(
    new URL('../../../specifications/test-catalog-v2/STANDARD.md', import.meta.url),
    'utf8',
  );
  const [[tc], assertions] = [...standard.matchAll(/~~~json\s*([\s\S]*?)~~~/g)].map((match) =>
    JSON.parse(match[1]),
  );
  write('cases', [tc]);
  write('assertions', assertions);
  return { root, write, tc, read: (k) => JSON.parse(readFileSync(join(dir, k + '.json'), 'utf8')) };
}
test('independent FG runs a real HUD test and appends only fresh results', async (t) => {
  const { root, write, read, tc } = pilot(t);
  assert.deepEqual(groups(root), ['fg-14']);
  const group = await openCatalog('fg-14', root);
  assert.equal(group.adapter, null);
  const report = await execute(group, { caseId: tc.id });
  assert.equal(report.counts.PASS, 1);
  assert.deepEqual(read('results'), []);
  append(group, report.runs);
  assert.deepEqual(read('results'), report.runs);
  assert.throws(() => append(group, report.runs), /changed/);
  const next = { ...tc, version: 2, action: '새 절차' };
  write('cases', [next, tc]);
  const blocked = await execute(await openCatalog('fg-14', root));
  assert.equal(blocked.counts.BLOCKED, 1);
  assert.equal(blocked.runs[0].caseVersion, 2);
  write('reviewed-actions', { [tc.id]: 2 });
  const latest = await openCatalog('fg-14', root);
  const rerun = await execute(latest);
  assert.equal(rerun.counts.PASS, 1);
  append(latest, rerun.runs);
  assert.deepEqual(
    read('results').map((r) => r.caseVersion),
    [1, 2],
  );
});
test('latest draft or retired case never falls back to an old ready case', async (t) => {
  const { root, write, tc } = pilot(t);
  write('cases', [
    tc,
    { ...tc, version: 2, state: 'DRAFT' },
    { ...tc, id: 'CASE-OLD', state: 'RETIRED' },
  ]);
  const group = await openCatalog('fg-14', root);
  const report = await execute(group);
  assert.equal(report.excluded, 2);
  assert.equal(report.runs.length, 0);
  await assert.rejects(execute(group, { caseId: tc.id }), /No READY/);
});
test('manual remains unobserved, missing and duplicate binding results are rejected', async (t) => {
  const { root, write, tc } = pilot(t);
  write('assertions', [
    { id: 'ASSERT-FG14-HUD', version: 1, rule: { kind: 'MANUAL', expected: '수량 확인' } },
  ]);
  const { runs, counts } = await execute(await openCatalog('fg-14', root));
  assert.equal(counts.NOT_RUN, 1);
  assert.throws(() => resultsFor([tc], []), /Missing binding/);
  assert.throws(() => resultsFor([tc], [runs[0], runs[0]]), /duplicate binding/);
});
test('group name and ID collisions are rejected', async (t) => {
  const { root } = pilot(t);
  await assert.rejects(openCatalog('../fg-14', root), /Expected/);
  const a = await openCatalog('fg-14', root);
  assert.throws(() => checkIds([a, { ...a, name: 'fg-15' }]), /Duplicate/);
});
test('same status policy for map and batch results', () => {
  assert.equal(caseStatus(['PASS', 'NOT_RUN']), 'PARTIAL');
  assert.equal(caseStatus(['PASS', 'TIMEOUT', 'FAIL']), 'FAIL');
  assert.equal(caseStatus(['PASS', 'BLOCKED']), 'BLOCKED');
  assert.equal(caseStatus(['UNOBSERVABLE', 'NOT_RUN']), 'UNOBSERVABLE');
  assert.equal(caseStatus([]), 'NOT_RUN');
});
test('standard world, scene and UI bindings retain visual review', async () => {
  const result = await execute(await openCatalog('examples'));
  assert.equal(result.counts.PASS, 2);
  assert.equal(result.counts.PARTIAL, 1);
  assert.equal(result.excluded, 2);
});
test('FG-09 baseline uses each of the 81 bindings once', async () => {
  const result = await execute(await openCatalog('fg-09'));
  assert.equal(result.runs.length, 81);
  assert.equal(result.runs.flatMap((r) => r.outcomes).length, 118);
  assert.equal(result.counts.PASS, 68);
});

test('independent catalog accepts sampled world and scene without an adapter', async (t) => {
  const { root, write } = pilot(t);
  const logistics = await openCatalog('fg-09');
  const examples = await openCatalog('examples');
  const route = logistics.d.cases.find((c) => c.id === 'CASE-FG09-ROUTE');
  const scene = examples.d.cases.find(
    (c) =>
      c.state === 'READY' &&
      c.bindings.some((b) => examples.d.seeds.some((s) => s.id === b.seedId && s.scene)),
  );
  const cases = [route, scene];
  const bindings = cases.flatMap((c) => c.bindings);
  write('cases', cases);
  for (const key of ['seeds', 'assertions'])
    write(
      key,
      [...logistics.d[key], ...examples.d[key]].filter((item) =>
        bindings.some((b) =>
          key === 'seeds'
            ? b.seedId === item.id
            : b.assertionRefs.some((a) => a.assertionId === item.id),
        ),
      ),
    );
  const group = await openCatalog('fg-14', root);
  assert.equal(group.adapter, null);
  const report = await execute(group);
  assert.equal(report.counts.PASS, 1);
  assert.equal(report.counts.PARTIAL, 1);
});

test('scene keeps initial socket until transfer and catches mid-cut changes', async () => {
  const { checkScene } = await import('./seed-checks.mjs');
  const group = await openCatalog('examples');
  const seed = structuredClone(group.d.seeds.find((s) => s.scene));
  const { timeline, objects, transfers } = seed.scene;
  const rule = {
    kind: 'SCENE_BINDING',
    id: 'test',
    actorId: 'worker',
    propId: 'stone',
    cutId: timeline[0].id,
    sockets: ['grip-L'],
  };
  objects.find((o) => o.id === 'stone').at = { object: 'worker', socket: 'grip-L' };
  const run = () => checkScene(seed, [rule], (file) => readFileSync(file))[0].verdict;
  assert.equal(run(), 'FAIL');
  transfers[0].target.sockets = ['grip-L'];
  assert.equal(run(), 'PASS');
  timeline[0].motions.worker.face.socket = 'absent-test-socket';
  assert.throws(run, /Missing socket/);
});

test('sampled world passes isolated production transitions with step numbers', async () => {
  const { runSampledWorld } = await import('./seed-checks.mjs');
  const core = {
    createPlay: () => 0,
    advanceWithProductionTrace: (s) => ({
      result: { ok: true, state: s + 1 },
      events: [{ kind: 'commit' }, { kind: 'pickup' }],
    }),
  };
  const plan = {
    id: 'test',
    version: 1,
    steps: 2,
    stepMs: 50,
    createStage: () => ({}),
    traceProduction: true,
    sample: (s) => s,
    checks: {
      first: (_, events) => {
        events.pop();
        return { pass: true, actual: 'observed' };
      },
      second: (samples, events) => ({
        pass:
          samples.length === 3 &&
          events.map((e) => e.step + e.kind).join(',') === '1commit,1pickup,2commit,2pickup',
        actual: 'ordered',
      }),
    },
  };
  const rows = runSampledWorld(
    core,
    plan,
    ['first', 'second'].map((id) => ({ kind: 'WORLD_CHECK', id, checkId: id })),
  );
  assert.deepEqual(
    rows.map((row) => row.verdict),
    ['PASS', 'PASS'],
  );
});
