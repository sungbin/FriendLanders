import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, cells, buildFull, loadSources } from './traceability.mjs';
const sources = [
  ['01-domain-analysis/cat-01-session-progression.md', 'feature'],
  ['02-user-requirements/cat-01-user-requirements.md', 'ur'],
].map(([path, kind]) => ({
  path,
  kind,
  text: readFileSync(new URL('../../specifications/' + path, import.meta.url), 'utf8'),
}));
const change = (i, fn) => sources.map((s, j) => (i === j ? { ...s, text: fn(s.text) } : s));
const has = (m, code) => m.issues.some((i) => i.code === code && i.severity === 'error');
test('baseline: 12 F, 25 active, 3 withdrawn, 27 edges, 0 warnings', () => {
  const m = build(sources);
  assert.deepEqual(m.stats, {
    features: 12,
    activeUR: 25,
    withdrawnUR: 3,
    edges: 27,
    coveredFeatures: 12,
    unclassified: 0,
    errors: 0,
    warnings: 0,
  });
  assert.ok(m.edges.some((e) => e.source === 'UR-15-014' && e.target === 'F-15-04'));
  assert.equal(m.edges.filter((e) => e.source === 'UR-15-002').length, 3);
  assert.ok(!m.edges.some((e) => ['UR-15-003', 'UR-15-004', 'UR-15-005'].includes(e.source)));
});
test('duplicate active or withdrawn ID', () =>
  assert.ok(
    has(build(change(1, (s) => s.replace('| UR-15-003 |', '| UR-15-001 |'))), 'DUPLICATE_ID'),
  ));
test('duplicate F ID', () =>
  assert.ok(has(build(change(0, (s) => s.replace('| F-13-02 |', '| F-13-01 |'))), 'DUPLICATE_ID')));
test('dangling reference', () =>
  assert.ok(
    has(build(change(1, (s) => s.replace('F-13-02 | CORE', 'F-99-99 | CORE'))), 'UNKNOWN_FEATURE'),
  ));
test('missing reference', () =>
  assert.ok(
    has(build(change(1, (s) => s.replace('F-13-02 | CORE', ' | CORE'))), 'MISSING_FEATURE'),
  ));
test('invalid priority', () =>
  assert.ok(
    has(build(change(1, (s) => s.replace(/\| CORE\s+\|/, '| HIGH |'))), 'INVALID_PRIORITY'),
  ));
test('duplicate reference', () =>
  assert.ok(
    has(
      build(change(1, (s) => s.replace('F-13-02 | CORE', 'F-13-02, F-13-02 | CORE'))),
      'DUPLICATE_REFERENCE',
    ),
  ));
test('invalid ID', () =>
  assert.ok(has(build(change(1, (s) => s.replace('| UR-13-001 |', '| UR-13-1 |'))), 'INVALID_ID')));
test('missing table cannot pass silently', () =>
  assert.ok(has(build(change(0, () => '# empty')), 'NO_DEFINITIONS')));
test('code fence examples are ignored', () =>
  assert.deepEqual(
    build(change(0, (s) => s + '\n```md\n' + s + '\n```\n')).stats,
    build(sources).stats,
  ));
test('escaped pipe is retained as cell content', () =>
  assert.deepEqual(cells('| ID | A \\| B |'), ['ID', 'A | B']));
test('invalid column count', () =>
  assert.ok(
    has(build(change(1, (s) => s.replace('F-13-02 | CORE     |', 'F-13-02 |'))), 'COLUMN_COUNT'),
  ));

const full = loadSources(fileURLToPath(new URL('../../specifications/', import.meta.url)));
test('full snapshot: 90 F, 230 active, 4 withdrawn, 242 edges, 2 warnings', () => {
  const m = buildFull(full);
  assert.deepEqual(m.stats, {
    features: 90,
    activeUR: 230,
    withdrawnUR: 4,
    edges: 242,
    coveredFeatures: 88,
    unclassified: 0,
    errors: 0,
    warnings: 2,
  });
  assert.equal(new Set(m.nodes.filter((n) => n.type === 'F').map((n) => n.group)).size, 18);
  assert.equal(
    new Set(m.nodes.filter((n) => n.type === 'UR' && !n.withdrawn).map((n) => n.group)).size,
    18,
  );
  assert.ok(
    m.nodes.filter((n) => n.withdrawn).every((n) => !m.edges.some((e) => e.source === n.id)),
  );
});
test('full manifest detects absent source', () =>
  assert.ok(
    has(
      buildFull(full.filter((s) => !s.path.endsWith('cat-03-e-user-requirements.md'))),
      'MISSING_GROUP_DEFINITION',
    ),
  ));
test('full manifest detects absent single FG table within document', () =>
  assert.ok(
    has(
      buildFull(
        full.map((s) =>
          s.path.endsWith('world-expansion-analysis.md')
            ? { ...s, text: s.text.replace(/^\| F-19-.*\n/gm, '') }
            : s,
        ),
      ),
      'MISSING_GROUP_DEFINITION',
    ),
  ));
test('retired hero ids stay out of the active graph and expansion references remain', () => {
  const m = buildFull(full);
  assert.equal(
    m.nodes.find((n) => n.id === 'UR-17-017'),
    undefined,
  );
  assert.equal(
    m.nodes.some((n) => n.group === 'FG-12' || n.group === 'FG-17'),
    false,
  );
  assert.deepEqual(m.nodes.find((n) => n.id === 'UR-18-003').features, ['F-18-01', 'F-18-02']);
});

test('review 05 priority draft: all active UR classified, deferred scope remains separate', () => {
  const m = buildFull(full);
  const active = m.nodes.filter((n) => n.type === 'UR' && !n.withdrawn);
  assert.equal(active.filter((n) => n.priority === 'CORE').length, 194);
  assert.equal(active.filter((n) => n.priority === 'DEFERRED').length, 36);
  assert.ok(
    active
      .filter((n) => n.group === 'FG-18' || n.group === 'FG-19')
      .every((n) => n.priority === 'DEFERRED'),
  );
  assert.ok(m.nodes.filter((n) => n.withdrawn).every((n) => n.priority === null));
});
