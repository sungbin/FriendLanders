import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readCatalog,
  readMvpClassification,
  enrich,
  diagnosticMap,
  generate,
} from './requirements-map.mjs';
const sample = `| ID | 상위 범주 | 분류 기준 | FG 수 |
| --- | --- | --- | --- |
| CAT-01 | 게임 진행 | 진행 | 2 |

| ID | Feature Group | Category | 하위 분류 | 주요 분석 대상 |
| --- | --- | --- | --- | --- |
| FG-13 | 게임 진행 관리 | CAT-01 | — | 목표 |
| FG-15 | 게임 상태 관리 | CAT-01 | — | 저장 |
`;
test('reads CAT and named FG from catalog, including source line', () => {
  const c = readCatalog(sample);
  assert.equal(c.categories.length, 1);
  assert.equal(c.groups[0].name, '게임 진행 관리');
  assert.equal(c.groups[0].line, 7);
  assert.equal(c.groups[0].category, 'CAT-01');
});
test('rejects duplicate catalog IDs', () =>
  assert.throws(() => readCatalog(sample.replace('FG-15', 'FG-13')), /Invalid catalog row/));
test('rejects unknown CAT references', () =>
  assert.throws(
    () => readCatalog(sample.replace('CAT-01 | — | 저장', 'CAT-02 | — | 저장')),
    /unknown category/,
  ));
test('rejects mismatched category counts', () =>
  assert.throws(() => readCatalog(sample.replace('진행 | 2', '진행 | 3')), /declared FG count/));
test('distinguishes imported and pending FG, leaves model unchanged', () => {
  const m = { nodes: [{ id: 'F-13-01', type: 'F', group: 'FG-13' }] };
  const c = enrich(m, readCatalog(sample));
  assert.equal(c.catalog.groups[0].imported, true);
  assert.equal(c.catalog.groups[1].imported, false);
  assert.equal(m.catalog, undefined);
});
test('rejects undefined FG on parsed nodes', () =>
  assert.throws(
    () => enrich({ nodes: [{ id: 'F-99-01', type: 'F', group: 'FG-99' }] }, readCatalog(sample)),
    /unknown FG/,
  ));
const mvpSample = `| UR | 기존 Priority | MVP 범위 | 원본 문구 및 검토 참고 |
| --- | --- | --- | --- |
| UR-13-001 | CORE | MVP-IN | 단일 스테이지 시작 |
| UR-13-002 | DEFERRED | MVP-OUT | 향후 기능 |
| UR-13-003 | CORE | MVP-REVIEW | 검토 필요 |
`;
test('reads complete MVP classification and computes counts', () => {
  const r = readMvpClassification(mvpSample, ['UR-13-001', 'UR-13-002', 'UR-13-003']);
  assert.equal(r.map.get('UR-13-001'), 'MVP-IN');
  assert.deepEqual(r.stats, { 'MVP-IN': 1, 'MVP-OUT': 1, 'MVP-REVIEW': 1 });
});
test('MVP classification rejects missing, unknown, duplicate, and invalid scope rows', () => {
  assert.throws(
    () => readMvpClassification(mvpSample, ['UR-13-001', 'UR-13-002', 'UR-13-003', 'UR-13-004']),
    /missing classification UR-13-004/,
  );
  assert.throws(() => readMvpClassification(mvpSample, ['UR-13-001']), /non-active UR UR-13-002/);
  assert.throws(
    () =>
      readMvpClassification(mvpSample.replace('MVP-IN |', 'MVP-YES |'), [
        'UR-13-001',
        'UR-13-002',
        'UR-13-003',
      ]),
    /invalid MVP scope/,
  );
  assert.throws(
    () =>
      readMvpClassification(mvpSample.replace('| UR-13-002 |', '| UR-13-001 |'), [
        'UR-13-001',
        'UR-13-002',
        'UR-13-003',
      ]),
    /duplicate classification/,
  );
});

import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const cat = readCatalog(sample);
const feature = { id: 'F-13-01', type: 'F', group: 'FG-13', path: 'feature.md', line: 4 };
const ur = { id: 'UR-13-001', type: 'UR', group: 'FG-13', path: 'ur.md', line: 6 };
const issue = (path, line, severity = 'error') => ({
  path,
  line,
  severity,
  code: 'TEST',
  message: 'test',
});
const fixture = (nodes, issues, edges = []) => ({
  nodes,
  issues,
  edges,
  stats: { errors: issues.filter((i) => i.severity === 'error').length },
});
test('diagnostics resolve exact source locations, not IDs in messages', () => {
  const m = fixture(
    [feature, ur],
    [issue('feature.md', 4, 'warning'), issue('ur.md', 6), issue('ur.md', 1)],
  );
  const d = diagnosticMap(m, cat);
  assert.deepEqual(
    d.issues.map((i) => i.targetId),
    ['F-13-01', 'UR-13-001', null],
  );
  assert.equal(m.issues[0].targetId, undefined);
});
test('diagnostic map attaches MVP scope to UR nodes without mutating source', () => {
  const m = fixture([feature, ur], []);
  const d = diagnosticMap(m, cat, new Map([['UR-13-001', 'MVP-IN']]));
  assert.equal(d.nodes.find((n) => n.type === 'UR').mvpScope, 'MVP-IN');
  assert.equal(m.nodes[1].mvpScope, undefined);
});
test('ambiguous duplicate IDs cannot navigate; invalid nodes and edges excluded', () => {
  const duplicate = { ...feature, line: 7 };
  const invalid = { ...ur, id: 'UR-99-001', group: 'FG-99' };
  const m = fixture(
    [feature, duplicate, ur, invalid],
    [issue('feature.md', 7), issue('ur.md', 6)],
    [{ source: ur.id, target: feature.id, type: 'refines' }],
  );
  const d = diagnosticMap(m, cat);
  assert.equal(d.issues[0].targetId, null);
  assert.equal(d.issues[1].targetId, null);
  assert.equal(d.nodes.length, 1);
  assert.equal(d.edges.length, 0);
  assert.equal(d.diagnostic.excludedNodes, 3);
  assert.equal(m.nodes.length, 4);
});
test('valid generation and validation-error generation both write a fresh map', () => {
  const temp = mkdtempSync(join(tmpdir(), 'friendlanders-map-'));
  try {
    const root = join(temp, 'specifications'),
      out = join(temp, 'generated', 'requirements-map.html');
    cpSync(fileURLToPath(new URL('../../specifications/', import.meta.url)), root, {
      recursive: true,
    });
    const first = generate(root, out);
    assert.equal(first.stats.errors, 0);
    assert.ok(first.issues.every((i) => i.targetId));
    assert.deepEqual(first.mvpStats, { 'MVP-IN': 227, 'MVP-OUT': 49, 'MVP-REVIEW': 3 });
    assert.ok(readFileSync(out, 'utf8').includes('id="mvpfilter"'));
    assert.ok(readFileSync(out, 'utf8').includes('TC-A01'));
    assert.equal(first.testStats.targetUR, 6);
    assert.equal(first.testStats.coveredUR, 6);
    assert.equal(first.testStats.targetSR, 13);
    assert.equal(first.testStats.coveredSR, 13);
    assert.equal(first.testStats.failedTC, 0);
    assert.equal(first.testStats.blockedTC, 0);
    assert.equal(first.testStats.notRunTC, 13);
    assert.ok(existsSync(join(temp, 'generated', 'inbound-storage-coverage.md')));
    assert.equal(first.nodes.find((n) => n.id === 'UR-17-045').mvpScope, 'MVP-IN');
    const explorer = join(temp, 'generated', 'traceability.html'),
      previous = readFileSync(explorer, 'utf8');
    const path = join(root, '02-user-requirements', 'cat-01-user-requirements.md');
    writeFileSync(
      path,
      readFileSync(path, 'utf8').replace(/\| (?:CORE|DEFERRED|TBD)\s+\|/, '| INVALID |'),
    );
    const failed = generate(root, out);
    assert.equal(failed.stats.errors, 1);
    assert.equal(failed.diagnostic.partial, true);
    assert.equal(failed.issues.find((i) => i.code === 'INVALID_PRIORITY').targetId, 'UR-13-001');
    assert.ok(readFileSync(out, 'utf8').includes('INVALID_PRIORITY'));
    assert.equal(readFileSync(explorer, 'utf8'), previous);
    assert.ok(existsSync(join(temp, 'generated', 'traceability.json')));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
