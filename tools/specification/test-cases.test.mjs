import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { attachRelations } from './relationships.mjs';
import { attachSR, loadSR } from './system-requirements.mjs';
import { parseTestCaseDocument } from './test-cases.mjs';
import { attachTestCases } from './test-cases.mjs';
import { buildFull, loadSources } from './traceability.mjs';

const text = readFileSync(
  new URL('../../specifications/07-test-cases/fg-09-inbound-storage.md', import.meta.url),
  'utf8',
);

test('inbound test cases keep unique ids and recorded results', () => {
  const parsed = parseTestCaseDocument(text);
  assert.deepEqual(parsed.issues, []);
  const ids = parsed.cases.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.some((id) => /^TC-\d{3}$/.test(id)));
  assert.equal(parsed.cases.find((item) => item.id === 'TC-S02').status, 'Not Run');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-B04').status, 'Not Run');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-B05').status, 'Not Run');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-B07').status, 'Pass');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-B08').status, 'Pass');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-B09').status, 'Pass');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-S05').status, 'Not Run');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-C07').status, 'Not Run');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-C08').status, 'Not Run');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-C09').status, 'Not Run');
  assert.equal(parsed.cases.find((item) => item.id === 'TC-S07').status, 'Not Run');
  assert.match(parsed.cases.find((item) => item.id === 'TC-B04').actual, /이전 실행 Pass/);
  assert.equal(parsed.cases.filter((item) => item.status === 'Not Run').length, 13);
  assert.deepEqual(
    parsed.targets.map((item) => item.id),
    [
      'UR-09-018',
      'UR-09-019',
      'UR-09-020',
      'SR-09-007',
      'SR-09-008',
      'SR-09-009',
      'SR-09-010',
      'UR-09-021',
      'UR-09-022',
      'UR-10-019',
      'SR-09-011',
      'SR-09-012',
      'SR-09-013',
      'SR-09-014',
      'SR-09-015',
      'SR-09-016',
      'SR-09-017',
      'SR-10-002',
      'SR-03-003',
    ],
  );
});

test('a duplicated test case id is rejected', () => {
  const parsed = parseTestCaseDocument(text.replace('| TC-A02 |', '| TC-A01 |'));
  assert.ok(parsed.issues.some((item) => item.code === 'DUPLICATE_TEST_CASE'));
});

test('inbound verification edges resolve to active UR and SR', () => {
  const root = fileURLToPath(new URL('../../specifications/', import.meta.url));
  const model = attachTestCases(
    attachSR(attachRelations(buildFull(loadSources(root)), root), loadSR(root)),
    root,
  );
  const extra = model.issues.filter(
    (item) => item.path.includes('07-test-cases') || item.code.includes('TEST'),
  );
  assert.deepEqual(extra, []);
  assert.equal(model.testStats.uncoveredUR, 0);
  assert.equal(model.testStats.uncoveredSR, 0);
  assert.equal(model.testStats.failedTC, 0);
  assert.equal(model.testStats.blockedTC, 0);
  assert.ok(model.verifies.some((edge) => edge.source === 'UR-09-020' && edge.target === 'TC-A01'));
  assert.ok(model.verifies.some((edge) => edge.source === 'SR-09-010' && edge.target === 'TC-D06'));
  assert.equal(model.stats.errors, 0);
});
