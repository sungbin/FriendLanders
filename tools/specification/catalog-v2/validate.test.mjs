import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, summary, validate } from './validate.mjs';
const original = load();
const invalid = (name, change, pattern) =>
  test(name, () => {
    const d = structuredClone(original);
    change(d);
    assert.throws(() => validate(d), pattern);
  });
invalid(
  'browser probe cannot reference a world seed',
  (d) => {
    d.assertions[0].rule = { kind: 'BROWSER', probe: 'camera' };
  },
  /isolated binding/,
);
invalid(
  'unknown browser probe is not executable',
  (d) => {
    d.assertions[0].rule = { kind: 'BROWSER', probe: 'other' };
  },
  /required|const|enum/,
);
test('catalog and both environments', () => {
  validate(original);
  assert(original.seeds.some((s) => s.world === null));
  assert(original.seeds.some((s) => s.world !== null));
});
invalid('duplicate version', (d) => d.cases.push({ ...d.cases[0], title: 'copy' }), /Duplicate/);
invalid(
  'broken requirement',
  (d) => (d.cases[0].requirements[0].id = 'UR-99-999'),
  /Unknown requirement/,
);
invalid('unknown seed revision', (d) => (d.cases[0].bindings[0].seedVersion = 999), /Missing SEED/);
invalid(
  'missing seed version',
  (d) => delete d.cases[0].bindings[0].seedVersion,
  /dependencies|required together/,
);
invalid(
  'orphan assertion',
  (d) => (d.cases[0].bindings[0].assertionRefs[0].version = 999),
  /Missing ASSERT/,
);
invalid('unknown defect', (d) => (d.cases[2].defectRefs = ['DEF-0000']), /Unknown defect/);
invalid(
  'regression without evidence source',
  (d) => (d.cases[2].defectRefs = []),
  /Missing defectRef/,
);
invalid(
  'world assertion on scene',
  (d) => (d.cases[0].bindings[0].seedId = 'SCENE-001'),
  /Expected world/,
);
invalid('unknown scene segment', (d) => (d.assertions[2].rule.cutId = 'gone'), /Missing scene cut/);
invalid(
  'unknown object',
  (d) => (d.seeds[1].scene.transfers[0].target.object = 'ghost'),
  /Invalid transfer/,
);
invalid('time outside scene', (d) => (d.seeds[1].scene.transfers[1].at = 100), /Transfer time/);
invalid('duplicated title in result', (d) => (d.results[0].title = 'copy'), /additionalProperties/);
invalid('missing manual observation', (d) => d.results[1].outcomes.pop(), /Outcome set/);
invalid(
  'pass without evidence',
  (d) => (d.results[0].outcomes[0].evidence = []),
  /Missing evidence/,
);
invalid('wrong run binding', (d) => (d.results[0].bindingId = 'carry'), /Missing binding/);
invalid('foreign case version', (d) => (d.results[0].caseVersion = 999), /Missing CASE/);
test('manual check is not inferred from automatic pass', () => {
  assert.equal(summary(original.results[1]), 'NOT_RUN');
  assert.equal(summary({ outcomes: [{ verdict: 'NOT_RUN' }, { verdict: 'FAIL' }] }), 'FAIL');
});
test('historical runs resolve to original case revision', () => {
  const d = structuredClone(original);
  d.cases.push({ ...d.cases[0], version: 2, title: 'revised' });
  validate(d);
  assert.equal(d.results[0].caseVersion, 1);
});

test('one core test can bind without a scene or world', () => {
  const d = structuredClone(original);
  d.assertions.push({
    id: 'ASSERT-UNIT',
    version: 1,
    rule: {
      kind: 'VITEST',
      file: 'packages/game-core/src/economy/inbound-reservation.test.ts',
      testName:
        'inbound storage reservation > reserves space without changing stored or total quantity',
    },
  });
  d.cases.push({
    id: 'CASE-UNIT',
    version: 1,
    state: 'READY',
    title: '빈 슬롯 예약',
    level: 'L1',
    target: ['LOGIC'],
    purpose: ['HAPPY'],
    requirements: [],
    defectRefs: [],
    action: '빈 슬롯에 입고 공간 예약',
    bindings: [{ bindingId: 'unit', assertionRefs: [{ assertionId: 'ASSERT-UNIT', version: 1 }] }],
  });
  validate(d);
});

test('Vitest accepts dotted test filenames but rejects traversal and empty suffixes', () => {
  const data = structuredClone(original);
  const rule = { kind: 'VITEST', file: 'apps/web-game/src/application/town-balance.product.test.ts', testName: 'product defaults' };
  data.assertions.push({ id: 'ASSERT-DOTTED', version: 1, rule });
  validate(data);
  for (const file of ['apps/../bad.test.ts', 'tests/a..b.test.ts', 'tests/a.b/other.test.ts']) {
    rule.file = file;
    assert.throws(() => validate(data));
  }
});
