import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildFull, loadSources } from './traceability.mjs';
import { attachSR, loadSR } from './system-requirements.mjs';
const root = fileURLToPath(new URL('../../specifications/', import.meta.url)),
  base = buildFull(loadSources(root)),
  sources = loadSR(root),
  cat02Sources = sources.filter((s) => s.path.endsWith('cat-02-system-requirements.md')),
  operationsSources = sources.filter((s) =>
    s.path.endsWith('cat-03-operations-system-requirements.md'),
  ),
  residentSources = sources.filter((s) =>
    s.path.endsWith('cat-03-residents-system-requirements.md'),
  ),
  expertiseSources = sources.filter((s) =>
    s.path.endsWith('cat-03-expertise-system-requirements.md'),
  );
const run = (fn) =>
  attachSR(
    base,
    sources.map((s) => ({ ...s, text: fn(s.text) })),
  );
const has = (m, code) => m.issues.some((i) => i.code === code);
test('CAT-02: eighteen SRs, forty-one links, all seven CORE FG-01 URs; existing F–UR unchanged', () => {
  const m = attachSR(base, cat02Sources);
  assert.deepEqual(m.edges, base.edges);
  assert.deepEqual(m.stats, base.stats);
  assert.equal(m.srStats.activeSR, 18);
  assert.equal(m.srStats.edges, 41);
  assert.equal(m.srStats.linkedCoreUR, 31);
  assert.equal(
    new Set(m.srEdges.filter((e) => e.target.startsWith('UR-01-')).map((e) => e.target)).size,
    7,
  );
  assert.ok(!m.srEdges.some((e) => e.target === 'UR-01-007'));
});
test('sleep visibility and night restrictions refine the resident life requirements', () => {
  const m = attachSR(base, sources);
  for (const [source, target] of [
    ['SR-14-006', 'UR-14-010'],
    ['SR-14-006', 'UR-14-004'],
    ['SR-14-006', 'UR-10-018'],
    ['SR-06-004', 'UR-10-018'],
    ['SR-06-005', 'UR-10-018'],
  ]) {
    assert.ok(
      m.srEdges.some((e) => e.source === source && e.target === target),
      source + ' -> ' + target,
    );
  }
});
test('SR can be absent while UR remains valid', () => {
  const m = attachSR(base, []);
  assert.equal(m.srStats.activeSR, 0);
  assert.deepEqual(m.stats, base.stats);
});
test('SR ID duplicate and invalid syntax detected', () => {
  assert.ok(
    has(
      run((s) => s.replace('| SR-01-002 |', '| SR-01-001 |')),
      'DUPLICATE_SR_ID',
    ),
  );
  assert.ok(
    has(
      run((s) => s.replace('| SR-01-002 |', '| SR-01-2 |')),
      'INVALID_SR_ID',
    ),
  );
});
test('unknown and withdrawn UR references rejected', () => {
  for (const id of ['UR-99-999', 'UR-15-003'])
    assert.ok(
      has(
        run((s) => s.replace(/\| UR-01-001\s+\| CORE/, '| ' + id + ' | CORE')),
        'INVALID_SR_UR_REFERENCE',
      ),
    );
});
test('duplicated references and unsupported status detected', () => {
  assert.ok(
    has(
      run((s) => s.replace(/\| UR-01-001\s+\| CORE/, '| UR-01-001, UR-01-001 | CORE')),
      'DUPLICATE_SR_REFERENCE',
    ),
  );
  assert.ok(
    has(
      run((s) => s.replace('Draft; 1배속 기준 하루 60초', 'Unknown')),
      'INVALID_SR_STATUS',
    ),
  );
});
test('priority conflict warns without altering existing F–UR counts', () => {
  const m = run((s) => s.replace(/\| UR-01-001\s+\| CORE/, '| UR-01-001 | DEFERRED'));
  assert.ok(has(m, 'SR_PRIORITY_CONFLICT'));
  assert.equal(m.stats.edges, 248);
});
test('unlinked CORE UR warning only for explicitly reviewed FG', () => {
  const strip = (s) => s.replace(/^\| SR-01-006 .*\n/m, '');
  assert.ok(!has(run(strip), 'UNLINKED_CORE_UR'));
  assert.ok(
    has(
      run((s) => strip(s).replace('SR review: draft', 'SR review: reviewed')),
      'UNLINKED_CORE_UR',
    ),
  );
});
test('DIRECT decision with reason prevents warning, linked DIRECT is rejected', () => {
  const table =
    '\n| UR | SR 처리 | 근거 |\n| --- | --- | --- |\n| UR-01-006 | DIRECT | 기존 UR 직접 사용 |\n';
  const insert = (s) => s.replace('\n## FG-02', table + '\n## FG-02');
  const cat02 = (fn) =>
    attachSR(
      base,
      sources.map((s) =>
        s.path.endsWith('cat-02-system-requirements.md') ? { ...s, text: fn(s.text) } : s,
      ),
    );
  const m = cat02((s) =>
    insert(s.replace(/^\| SR-01-006 .*\n/m, '').replace('SR review: draft', 'SR review: reviewed')),
  );
  assert.equal(m.srStats.directUR, 1);
  assert.ok(!has(m, 'UNLINKED_CORE_UR'));
  assert.ok(has(cat02(insert), 'INVALID_SR_DIRECT'));
});
test('malformed definition table or missing review status fails', () => {
  assert.ok(
    has(
      run((s) => s.replace(/\| 시스템 요구사항\s+\|/, '| 잘못된 제목 |')),
      'UNSUPPORTED_SR_TABLE',
    ),
  );
  assert.ok(
    has(
      run((s) => s.replace('- SR review: draft', '')),
      'MISSING_SR_REVIEW',
    ),
  );
});

import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate } from './requirements-map.mjs';
test('invalid SR reference remains navigable in regenerated diagnostic map', () => {
  const temp = mkdtempSync(join(tmpdir(), 'fl-sr-'));
  try {
    const spec = join(temp, 'specifications');
    cpSync(root, spec, { recursive: true });
    const file = join(spec, '03-system-requirements', 'cat-02-system-requirements.md');
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace(/\| UR-01-001\s+\| CORE/, '| UR-99-999 | CORE'),
    );
    const data = generate(spec, join(temp, 'generated', 'requirements-map.html'));
    assert.equal(data.stats.errors, 1);
    assert.equal(data.diagnostic.partial, true);
    assert.equal(
      data.issues.find((i) => i.code === 'INVALID_SR_UR_REFERENCE').targetId,
      'SR-01-001',
    );
    assert.ok(!data.srEdges.some((e) => e.target === 'UR-99-999'));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('all CAT-02 CORE URs are linked; no CAT-02 DEFERRED or withdrawn UR is linked', () => {
  const m = attachSR(base, cat02Sources),
    links = new Set(m.srEdges.map((e) => e.target));
  const groups = new Set(['FG-01', 'FG-02', 'FG-14', 'FG-16']);
  const urs = base.nodes.filter((n) => n.type === 'UR' && groups.has(n.group));
  const core = urs.filter((n) => !n.withdrawn && n.priority === 'CORE');
  assert.equal(core.length, 24);
  for (const u of core) assert.ok(links.has(u.id), u.id);
  for (const u of urs.filter((n) => n.withdrawn || n.priority === 'DEFERRED'))
    assert.ok(!links.has(u.id), u.id);
  assert.equal(m.srStats.reviewedFG, 0);
  assert.deepEqual(Object.keys(m.srReview).sort(), [...groups].sort());
});
test('cross-FG foundation references are explicit and retain existing source data', () => {
  const m = attachSR(base, sources);
  for (const [source, target] of [
    ['SR-02-002', 'UR-04-004'],
    ['SR-02-003', 'UR-04-016'],
    ['SR-14-002', 'UR-03-010'],
    ['SR-16-001', 'UR-01-003'],
  ])
    assert.ok(m.srEdges.some((e) => e.source === source && e.target === target));
  assert.deepEqual(
    m.nodes.filter((n) => n.type !== 'SR'),
    base.nodes,
  );
  assert.deepEqual(m.edges, base.edges);
});

test('CAT-03 core city operations: 43 SRs cover all 94 CORE URs across six FGs', () => {
  const m = attachSR(base, operationsSources);
  const groups = new Set(['FG-03', 'FG-04', 'FG-06', 'FG-07', 'FG-08', 'FG-09']);
  const core = base.nodes.filter(
    (n) => n.type === 'UR' && !n.withdrawn && groups.has(n.group) && n.priority === 'CORE',
  );
  const linked = new Set(m.srEdges.map((e) => e.target));
  assert.equal(core.length, 94);
  assert.equal(m.srStats.activeSR, 43);
  assert.equal(m.srStats.edges, 170);
  for (const u of core) assert.ok(linked.has(u.id), `${u.id} is not linked`);
  for (const id of ['UR-03-007', 'UR-06-009', 'UR-09-007', 'UR-09-008'])
    assert.ok(!linked.has(id), `${id} is DEFERRED`);
  assert.deepEqual(m.edges, base.edges);
  assert.equal(m.stats.errors, 0);
});

test('CAT-03 resident simulation: 23 SRs cover all 43 CORE URs across FG-05/10/11', () => {
  const m = attachSR(base, residentSources);
  const groups = new Set(['FG-05', 'FG-10', 'FG-11']);
  const core = base.nodes.filter(
    (n) => n.type === 'UR' && !n.withdrawn && groups.has(n.group) && n.priority === 'CORE',
  );
  const linked = new Set(m.srEdges.map((e) => e.target));
  assert.equal(core.length, 43);
  assert.equal(m.srStats.activeSR, 23);
  assert.equal(m.srStats.edges, 55);
  for (const u of core) assert.ok(linked.has(u.id), `${u.id} is not linked`);
  for (const id of ['UR-10-016', 'UR-11-007']) assert.ok(!linked.has(id), `${id} is DEFERRED`);
  assert.ok(m.srEdges.some((e) => e.source === 'SR-10-002' && e.target === 'UR-09-017'));
  assert.ok(m.srEdges.some((e) => e.source === 'SR-10-009' && e.target === 'UR-15-001'));
  assert.ok(m.srEdges.some((e) => e.source === 'SR-11-006' && e.target === 'UR-05-009'));
  assert.deepEqual(
    m.nodes.filter((n) => n.type !== 'SR'),
    base.nodes,
  );
  assert.deepEqual(m.edges, base.edges);
  assert.equal(m.stats.errors, 0);
});

test('FG-20 expertise: 15 SRs cover all 16 CORE URs, including the new decisions', () => {
  const m = attachSR(base, expertiseSources);
  const core = base.nodes.filter(
    (n) => n.type === 'UR' && !n.withdrawn && n.group === 'FG-20' && n.priority === 'CORE',
  );
  const linked = new Set(m.srEdges.map((e) => e.target));
  assert.equal(core.length, 16);
  assert.equal(m.srStats.activeSR, 15);
  assert.equal(m.srStats.edges, 30);
  for (const u of core) assert.ok(linked.has(u.id), `${u.id} is not linked`);
  for (const id of ['UR-20-014', 'UR-20-015', 'UR-20-016', 'UR-20-017', 'UR-20-018'])
    assert.ok(linked.has(id), `${id} is not linked`);
  for (const id of ['SR-20-011', 'SR-20-012', 'SR-20-013', 'SR-20-014', 'SR-20-015'])
    assert.ok(
      m.nodes.some((n) => n.id === id),
      `${id} is missing`,
    );
  assert.equal(
    base.nodes.some((n) => n.group === 'FG-12' || n.group === 'FG-17'),
    false,
  );
  assert.equal(m.stats.errors, 0);
});

test('all SR sources combine without changing the original F–UR graph', () => {
  const m = attachSR(base, sources);
  assert.equal(m.srStats.activeSR, 112);
  assert.equal(m.srStats.edges, 323);
  assert.equal(m.srStats.linkedUR, 197);
  assert.equal(m.srStats.linkedCoreUR, 197);
  assert.deepEqual(
    m.nodes.filter((n) => n.type !== 'SR'),
    base.nodes,
  );
  assert.deepEqual(m.edges, base.edges);
  assert.equal(m.stats.errors, 0);
});

test('CAT-03 operational cross-FG responsibilities remain explicit', () => {
  const m = attachSR(base, loadSR(root));
  for (const [source, target] of [
    ['SR-03-003', 'UR-09-006'],
    ['SR-04-004', 'UR-03-010'],
    ['SR-04-005', 'UR-09-009'],
    ['SR-04-006', 'UR-09-013'],
    ['SR-07-003', 'UR-07-009'],
    ['SR-08-001', 'UR-08-011'],
    ['SR-09-005', 'UR-06-002'],
    ['SR-09-006', 'UR-10-004'],
    ['SR-10-002', 'UR-09-017'],
    ['SR-10-009', 'UR-15-001'],
    ['SR-11-006', 'UR-05-009'],
    ['SR-20-011', 'UR-20-014'],
    ['SR-20-015', 'UR-20-018'],
  ])
    assert.ok(
      m.srEdges.some((e) => e.source === source && e.target === target),
      `${source} -> ${target}`,
    );
  assert.deepEqual(
    m.nodes.filter((n) => n.type !== 'SR'),
    base.nodes,
  );
});
