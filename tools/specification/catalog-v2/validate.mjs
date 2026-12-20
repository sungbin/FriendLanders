import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const Ajv = require(require.resolve('ajv', { paths: [require.resolve('eslint')] }));
export const root = fileURLToPath(new URL('../../../', import.meta.url));
export const base = 'specifications/test-catalog-v2/';
const json = (p) => JSON.parse(readFileSync(path.join(root, p), 'utf8').replace(/^\uFEFF/, ''));
const schema = new Ajv({ allErrors: true }).compile(json(base + 'catalog.schema.json'));
export const load = () =>
  Object.fromEntries(
    ['cases', 'seeds', 'assertions', 'defects', 'results'].map((k) => [
      k,
      json(base + 'examples/' + k + '.json'),
    ]),
  );
const reqs = new Set(json('generated/traceability.json').nodes.map((n) => n.id));
const index = (rows, key = (x) => x.id) => {
  const m = new Map();
  for (const x of rows) {
    const id = key(x);
    assert(!m.has(id), 'Duplicate ' + id);
    m.set(id, x);
  }
  return m;
};
export function get(rows, id, version) {
  const item = rows.find((r) => r.id === id && r.version === version);
  assert(item, 'Missing ' + id + ' v' + version);
  return item;
}
export function summary(run) {
  return ['FAIL', 'TIMEOUT', 'BLOCKED', 'UNOBSERVABLE', 'NOT_RUN', 'PASS'].find((x) =>
    run.outcomes.some((o) => o.verdict === x),
  );
}
export function validate(d) {
  if (!schema(d)) throw Error(JSON.stringify(schema.errors.slice(0, 5)));
  for (const rows of [d.cases, d.seeds, d.assertions]) index(rows, (x) => x.id + '@' + x.version);
  const defects = index(d.defects);
  index(d.results);
  for (const issue of d.defects)
    if (['FIXED', 'VERIFIED'].includes(issue.status)) assert(issue.fixRef, 'Missing fix reference');
  for (const seed of d.seeds) {
    if (seed.world !== null) continue;
    const { objects, timeline, transfers } = seed.scene;
    const all = index(objects);
    index(timeline);
    const checkPoint = (p) => {
      if (p?.object) assert(all.has(p.object), 'Missing anchor ' + p.object);
    };
    for (const o of objects) checkPoint(o.at);
    for (const c of timeline)
      for (const [actor, m] of Object.entries(c.motions)) {
        assert(all.has(actor), 'Missing actor ' + actor);
        for (const a of [m.from, m.to, m.face, ...(m.via ?? [])]) checkPoint(a);
      }
    const duration = timeline.reduce((n, c) => n + c.seconds, 0);
    let last = 0;
    for (const e of transfers) {
      assert(e.at >= last && e.at <= duration, 'Transfer time');
      assert(
        all.has(e.id) && all.has(e.target.object) && e.id !== e.target.object,
        'Invalid transfer target',
      );
      last = e.at;
    }
  }
  for (const c of d.cases) {
    assert(c.state !== 'READY' || c.bindings.length, 'Ready case requires a binding');
    assert(!c.purpose.includes('REGRESSION') || c.defectRefs.length, 'Missing defectRef');
    for (const id of c.defectRefs) assert(defects.has(id), 'Unknown defect ' + id);
    index(c.requirements);
    for (const { id } of c.requirements) assert(reqs.has(id), 'Unknown requirement ' + id);
    index(c.bindings, (x) => x.bindingId);
    for (const b of c.bindings) {
      assert.equal(!!b.seedId, !!b.seedVersion, 'Seed id and version required together');
      const seed = b.seedId ? get(d.seeds, b.seedId, b.seedVersion) : null;
      index(b.assertionRefs, (x) => x.assertionId);
      for (const a of b.assertionRefs) {
        const r = get(d.assertions, a.assertionId, a.version).rule;
        if (r.kind === 'BROWSER')
          assert(!seed && b.assertionRefs.length === 1, 'Browser requires an isolated binding');
        if (r.kind === 'WORLD_CHECK' || r.kind === 'WALKABLE_SAMPLES')
          assert(seed?.world, 'Expected world');
        if (r.cutId) {
          const cut = seed?.scene?.timeline.find((t) => t.id === r.cutId);
          assert(cut, 'Missing scene cut ' + r.cutId);
          if (r.kind === 'SCENE_BINDING') {
            assert(Object.hasOwn(cut.motions, r.actorId), 'Missing actor in cut');
            assert(
              seed.scene.objects.some((o) => o.id === r.propId),
              'Missing prop',
            );
          }
        }
      }
    }
  }
  for (const run of d.results) {
    const c = get(d.cases, run.caseId, run.caseVersion);
    const b = c.bindings.find((x) => x.bindingId === run.bindingId);
    assert(b, 'Missing binding ' + run.bindingId);
    assert(c.state !== 'DRAFT', 'Draft case cannot have recorded results');
    const got = index(run.outcomes, (o) => o.assertionId);
    assert.deepEqual(
      [...got.keys()].sort(),
      b.assertionRefs.map((x) => x.assertionId).sort(),
      'Outcome set mismatch',
    );
    for (const o of run.outcomes)
      if (['PASS', 'FAIL'].includes(o.verdict)) assert(o.evidence.length, 'Missing evidence');
  }
  return d;
}
if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const d = validate(load());
  console.log(
    'Catalog valid',
    Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.length])),
  );
  for (const r of d.results) console.log(r.id, summary(r));
}
