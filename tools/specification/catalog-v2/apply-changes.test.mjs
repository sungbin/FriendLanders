import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { applyChanges } from './apply-changes.mjs';
import { testMap } from './test-map.mjs';
import { generate } from '../requirements-map.mjs';
test('preview, conflict, apply, version isolation and linked cases', (t) => {
  const project = mkdtempSync(join(tmpdir(), 'map-test-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const root = join(project, 'specifications');
  cpSync(fileURLToPath(new URL('../../../specifications/', import.meta.url)), root, {
    recursive: true,
  });
  const model = generate(root, join(project, 'generated/requirements-map.html'));
  const map = testMap(root, model);
  const source = 'test-catalog-v2/fg-09/cases.json';
  const read = (name) => readFileSync(join(root, name), 'utf8');
  const c = map.items.find((x) => x.legacy === 'TC-A03');
  const n = model.nodes.find((x) => x.id === 'UR-09-020');
  const edit = {
    id: n.id,
    source: n.path,
    line: n.line,
    field: 'text',
    before: n.text,
    after: n.text + ' | 검토',
  };
  const action = {
    id: c.id,
    source,
    version: c.version,
    field: 'action',
    before: c.action,
    after: c.action + ' 수정',
  };
  const title = { ...action, field: 'title', before: c.title, after: c.title + ' 수정' };
  const before = read(n.path),
    original = read(source);
  const changes = [edit, title, action];
  const preview = applyChanges(project, changes);
  assert.equal(preview.affected.length, map.links[n.id].length);
  assert.equal(read(n.path), before);
  assert.equal(read(source), original);
  for (const bad of [
    { ...title, before: 'stale' },
    { ...action, version: 99 },
    { ...title, source: '../outside' },
    edit,
  ])
    assert.throws(() => applyChanges(project, [edit, bad], true));
  assert.equal(read(n.path), before);
  assert.equal(read(source), original);
  assert.deepEqual(applyChanges(project, changes, true), preview);
  const updated = JSON.parse(readFileSync(join(project, 'generated/traceability.json'), 'utf8'));
  assert.equal(updated.nodes.find((a) => a.id === n.id).text, edit.after);
  const next = testMap(root, updated);
  assert.equal(next.items.length, map.items.length);
  assert.equal(
    next.items.filter((item) => item.group === 'FG-09').length,
    map.items.filter((item) => item.group === 'FG-09').length,
  );
  assert.equal(
    next.items.filter((item) => item.group === 'FG-04').length,
    map.items.filter((item) => item.group === 'FG-04').length,
  );
  assert.deepEqual(next.impact, preview);
  const current = next.items.find((a) => a.id === c.id);
  assert.equal(current.version, c.version + 1);
  assert.equal(current.action, action.after);
  assert.equal(current.title, title.after);
  assert.equal(current.status, 'NOT_RUN');
  assert.equal(
    JSON.parse(read(source)).find((x) => x.id === c.id && x.version === c.version).title,
    c.title,
  );
  assert.throws(() => applyChanges(project, changes, true));
});
test('edits the owning catalog and retires stale impact in other catalogs', (t) => {
  const project = mkdtempSync(join(tmpdir(), 'map-groups-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const root = join(project, 'specifications');
  cpSync(fileURLToPath(new URL('../../../specifications/', import.meta.url)), root, {
    recursive: true,
    // This test supplies its own FG-14 fixture. Do not copy the live catalog into its slot.
    filter: (_, dest) => dest !== join(root, 'test-catalog-v2/fg-14'),
  });
  const dir = join(root, 'test-catalog-v2/fg-14');
  mkdirSync(dir);
  const title = '지도 연결 확인';
  writeFileSync(
    join(dir, 'cases.json'),
    JSON.stringify([
      {
        id: 'CASE-FG14-MAP',
        version: 1,
        state: 'READY',
        title,
        level: 'L1',
        purpose: ['HAPPY'],
        target: ['LOGIC'],
        requirements: [{ id: 'UR-09-020', coverage: 'PARTIAL', scope: '다중 FG' }],
        defectRefs: [],
        action: '임시 카탈로그에서 연결만 확인한다.',
        bindings: [
          { bindingId: 'main', assertionRefs: [{ assertionId: 'ASSERT-FG14-MAP', version: 1 }] },
        ],
      },
    ]),
  );
  for (const name of ['seeds', 'defects', 'results']) writeFileSync(join(dir, name + '.json'), '[]');
  writeFileSync(
    join(dir, 'assertions.json'),
    JSON.stringify([{ id: 'ASSERT-FG14-MAP', version: 1, rule: { kind: 'MANUAL', expected: '연결' } }]),
  );
  const stale = join(root, 'test-catalog-v2/fg-09/impact.json');
  writeFileSync(
    stale,
    JSON.stringify({ changed: ['OLD.title'], affected: [{ id: 'CASE-FG09-A01', reasons: ['old'] }] }),
  );
  const fg09 = readFileSync(join(root, 'test-catalog-v2/fg-09/cases.json'), 'utf8');
  const results = readFileSync(join(root, 'test-catalog-v2/fg-09/results.json'), 'utf8');
  const edit = {
    id: 'CASE-FG14-MAP',
    source: 'test-catalog-v2/fg-14/cases.json',
    version: 1,
    field: 'title',
    before: title,
    after: title + ' 수정',
  };
  const preview = applyChanges(project, [edit]);
  assert.equal(readFileSync(join(root, 'test-catalog-v2/fg-09/cases.json'), 'utf8'), fg09);
  assert.equal(existsSync(stale), true);
  assert.deepEqual(applyChanges(project, [edit], true), preview);
  assert.equal(readFileSync(join(root, 'test-catalog-v2/fg-09/cases.json'), 'utf8'), fg09);
  assert.equal(readFileSync(join(root, 'test-catalog-v2/fg-09/results.json'), 'utf8'), results);
  assert.equal(existsSync(stale), false);
  const cases = JSON.parse(readFileSync(join(dir, 'cases.json'), 'utf8'));
  assert.equal(cases.length, 2);
  assert.equal(cases.find((item) => item.version === 1).title, title);
  assert.equal(cases.find((item) => item.version === 2).title, edit.after);
  assert.equal(readFileSync(join(dir, 'results.json'), 'utf8'), '[]');
  const impact = JSON.parse(readFileSync(join(dir, 'impact.json'), 'utf8'));
  assert.deepEqual(
    impact.affected.map((item) => item.id),
    ['CASE-FG14-MAP'],
  );
  assert.throws(() => applyChanges(project, [{ ...edit, source: 'test-catalog-v2/fg-09/cases.json' }], true));
  assert.equal(readFileSync(join(root, 'test-catalog-v2/fg-09/cases.json'), 'utf8'), fg09);
  const model = generate(root, join(project, 'generated/requirements-map.html'));
  const requirement = model.nodes.find((item) => item.id === 'UR-09-020');
  const fg14 = readFileSync(join(dir, 'cases.json'), 'utf8');
  applyChanges(
    project,
    [
      {
        id: requirement.id,
        source: requirement.path,
        line: requirement.line,
        field: 'text',
        before: requirement.text,
        after: requirement.text + ' | 검토',
      },
    ],
    true,
  );
  assert.equal(readFileSync(join(dir, 'cases.json'), 'utf8'), fg14);
  assert.equal(readFileSync(join(root, 'test-catalog-v2/fg-09/cases.json'), 'utf8'), fg09);
  assert.equal(readFileSync(join(root, 'test-catalog-v2/fg-09/results.json'), 'utf8'), results);
  const shared = JSON.parse(readFileSync(join(root, 'test-catalog-v2/fg-09/impact.json'), 'utf8'));
  const own = JSON.parse(readFileSync(join(dir, 'impact.json'), 'utf8'));
  assert.equal(
    shared.affected.some((item) => item.id === 'CASE-FG14-MAP'),
    false,
  );
  assert.deepEqual(
    own.affected.map((item) => item.id),
    ['CASE-FG14-MAP'],
  );
  assert.ok(shared.affected.length > 0);
});
