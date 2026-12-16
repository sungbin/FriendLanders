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
  governanceSources = sources.filter((s) =>
    s.path.endsWith('cat-03-governance-system-requirements.md'),
  ),
  heroSources = sources.filter((s) => s.path.endsWith('cat-03-heroes-system-requirements.md'));
const run = (fn) =>
  attachSR(
    base,
    sources.map((s) => ({ ...s, text: fn(s.text) })),
  );
const urPriorityCell = /\| UR-01-001\s+\|\s+CORE\s+\|/;
const has = (m, code) => m.issues.some((i) => i.code === code);
test('CAT-02: sixteen SRs, thirty-seven links, all seven CORE FG-01 URs; existing F–UR unchanged', () => {
  const m = attachSR(base, cat02Sources);
  assert.deepEqual(m.edges, base.edges);
  assert.deepEqual(m.stats, base.stats);
  assert.equal(m.srStats.activeSR, 16);
  assert.equal(m.srStats.edges, 37);
  assert.equal(m.srStats.linkedCoreUR, 29);
  assert.equal(
    new Set(m.srEdges.filter((e) => e.target.startsWith('UR-01-')).map((e) => e.target)).size,
    7,
  );
  assert.ok(!m.srEdges.some((e) => e.target === 'UR-01-007'));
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
        run((s) => s.replace(urPriorityCell, '| ' + id + ' | CORE |')),
        'INVALID_SR_UR_REFERENCE',
      ),
    );
});
test('duplicated references and unsupported status detected', () => {
  assert.ok(
    has(
      run((s) => s.replace(urPriorityCell, '| UR-01-001, UR-01-001 | CORE |')),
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
  const m = run((s) => s.replace(urPriorityCell, '| UR-01-001 | DEFERRED |'));
  assert.ok(has(m, 'SR_PRIORITY_CONFLICT'));
  assert.equal(m.stats.edges, 296);
});
test('unlinked CORE UR warning only for explicitly reviewed FG', () => {
  const strip = (s) => s.replace(/^\| SR-01-006 .*\r?\n/m, '');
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
  const m = attachSR(
    base,
    sources.map((s) =>
      s.path.endsWith('cat-02-system-requirements.md')
        ? {
            ...s,
            text: insert(
              s.text
                .replace(/^\| SR-01-006 .*\r?\n/m, '')
                .replace('SR review: draft', 'SR review: reviewed'),
            ),
          }
        : s,
    ),
  );
  assert.equal(m.srStats.directUR, 1);
  assert.ok(!has(m, 'UNLINKED_CORE_UR'));
  assert.ok(has(run(insert), 'INVALID_SR_DIRECT'));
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
    writeFileSync(file, readFileSync(file, 'utf8').replace(urPriorityCell, '| UR-99-999 | CORE |'));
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
  assert.equal(core.length, 22);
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
    ['SR-14-004', 'UR-12-017'],
    ['SR-16-001', 'UR-01-003'],
    ['SR-10-004', 'UR-17-040'],
  ])
    assert.ok(m.srEdges.some((e) => e.source === source && e.target === target));
  assert.deepEqual(
    m.nodes.filter((n) => n.type !== 'SR'),
    base.nodes,
  );
  assert.deepEqual(m.edges, base.edges);
});

test('CAT-03 core city operations: 45 SRs cover all 95 CORE URs across six FGs', () => {
  const m = attachSR(base, operationsSources);
  const groups = new Set(['FG-03', 'FG-04', 'FG-06', 'FG-07', 'FG-08', 'FG-09']);
  const core = base.nodes.filter(
    (n) => n.type === 'UR' && !n.withdrawn && groups.has(n.group) && n.priority === 'CORE',
  );
  const linked = new Set(m.srEdges.map((e) => e.target));
  assert.equal(core.length, 95);
  assert.equal(m.srStats.activeSR, 45);
  assert.equal(m.srStats.edges, 169);
  for (const u of core) assert.ok(linked.has(u.id), `${u.id} is not linked`);
  for (const id of ['UR-03-007', 'UR-06-009', 'UR-09-007', 'UR-09-008'])
    assert.ok(!linked.has(id), `${id} is DEFERRED`);
  assert.deepEqual(m.edges, base.edges);
  assert.equal(m.stats.errors, 0);
});

test('CAT-03 resident simulation: 22 SRs cover all 44 CORE URs across FG-05/10/11', () => {
  const m = attachSR(base, residentSources);
  const groups = new Set(['FG-05', 'FG-10', 'FG-11']);
  const core = base.nodes.filter(
    (n) => n.type === 'UR' && !n.withdrawn && groups.has(n.group) && n.priority === 'CORE',
  );
  const linked = new Set(m.srEdges.map((e) => e.target));
  assert.equal(core.length, 44);
  assert.equal(m.srStats.activeSR, 22);
  assert.equal(m.srStats.edges, 64);
  for (const u of core) assert.ok(linked.has(u.id), `${u.id} is not linked`);
  for (const id of ['UR-10-016', 'UR-11-007']) assert.ok(!linked.has(id), `${id} is DEFERRED`);
  assert.ok(m.srEdges.some((e) => e.source === 'SR-05-003' && e.target === 'UR-17-037'));
  assert.ok(m.srEdges.some((e) => e.source === 'SR-05-006' && e.target === 'UR-17-016'));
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

test('CAT-03 governance: 10 SRs cover 14 CORE FG-12 URs and the hero food-exemption link', () => {
  const m = attachSR(base, governanceSources);
  assert.equal(m.srStats.activeSR, 10);
  assert.equal(m.srStats.edges, 15);
  for (const id of [
    'UR-12-001',
    'UR-12-002',
    'UR-12-003',
    'UR-12-004',
    'UR-12-005',
    'UR-12-006',
    'UR-12-007',
    'UR-12-008',
    'UR-12-009',
    'UR-12-010',
    'UR-12-011',
    'UR-12-012',
    'UR-12-013',
    'UR-12-015',
    'UR-17-043',
  ])
    assert.ok(
      m.srEdges.some((e) => e.target === id),
      `${id} is not linked`,
    );
  assert.ok(!m.srEdges.some((e) => e.target === 'UR-12-014'), 'UR-12-014 is DEFERRED');
  assert.equal(m.stats.errors, 0);
});

test('CAT-03 heroes: 11 SRs cover 18 CORE hero URs without including deferred features', () => {
  const m = attachSR(base, heroSources);
  assert.equal(m.srStats.activeSR, 11);
  assert.equal(m.srStats.edges, 18);
  for (const id of [
    'UR-17-001',
    'UR-17-002',
    'UR-17-003',
    'UR-17-005',
    'UR-17-009',
    'UR-17-010',
    'UR-17-012',
    'UR-17-013',
    'UR-17-021',
    'UR-17-022',
    'UR-17-023',
    'UR-17-024',
    'UR-17-025',
    'UR-17-026',
    'UR-17-028',
    'UR-17-035',
    'UR-17-036',
    'UR-17-045',
  ])
    assert.ok(
      m.srEdges.some((e) => e.target === id),
      `${id} is not linked`,
    );
  for (const id of ['UR-17-008', 'UR-17-011', 'UR-17-029', 'UR-17-031', 'UR-17-032', 'UR-17-044'])
    assert.ok(!m.srEdges.some((e) => e.target === id), `${id} is DEFERRED`);
  assert.equal(m.stats.errors, 0);
});

test('FG-12 and FG-17 CORE UR coverage is complete across new and existing SR files', () => {
  const m = attachSR(base, sources),
    groups = new Set(['FG-12', 'FG-17']),
    core = base.nodes.filter(
      (n) => n.type === 'UR' && !n.withdrawn && groups.has(n.group) && n.priority === 'CORE',
    ),
    linked = new Set(m.srEdges.map((e) => e.target));
  assert.equal(core.length, 48);
  for (const u of core) assert.ok(linked.has(u.id), `${u.id} is not linked`);
  for (const id of [
    'UR-12-014',
    'UR-17-008',
    'UR-17-011',
    'UR-17-029',
    'UR-17-031',
    'UR-17-032',
    'UR-17-044',
  ])
    assert.ok(!linked.has(id), `${id} is DEFERRED`);
});

test('all SR sources combine without changing the original F–UR graph', () => {
  const m = attachSR(base, sources);
  assert.equal(m.srStats.activeSR, 117);
  assert.equal(m.srStats.edges, 338);
  assert.equal(m.srStats.linkedUR, 233);
  assert.equal(m.srStats.linkedCoreUR, 233);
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
    ['SR-06-004', 'UR-12-016'],
    ['SR-06-005', 'UR-12-018'],
    ['SR-07-003', 'UR-07-009'],
    ['SR-08-001', 'UR-08-011'],
    ['SR-09-005', 'UR-06-002'],
    ['SR-09-006', 'UR-10-004'],
    ['SR-05-003', 'UR-17-037'],
    ['SR-05-006', 'UR-17-016'],
    ['SR-10-002', 'UR-09-017'],
    ['SR-10-009', 'UR-15-001'],
    ['SR-11-006', 'UR-05-009'],
    ['SR-05-002', 'UR-17-014'],
    ['SR-06-002', 'UR-17-004'],
    ['SR-06-002', 'UR-17-033'],
    ['SR-06-006', 'UR-17-034'],
    ['SR-12-002', 'UR-17-043'],
    ['SR-12-003', 'UR-12-003'],
    ['SR-12-006', 'UR-12-007'],
    ['SR-17-009', 'UR-17-035'],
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

test('CAT-01 MVP draft links all in-scope URs and no excluded URs', () => {
  const m = attachSR(base, sources);
  const excluded = new Set(['UR-13-001', 'UR-13-008', 'UR-13-009', 'UR-13-014', 'UR-13-015']);
  const linked = new Set(m.srEdges.map((e) => e.target));
  const cat01 = base.nodes.filter(
    (n) => n.type === 'UR' && !n.withdrawn && ['FG-13', 'FG-15'].includes(n.group),
  );
  assert.equal(cat01.length, 29);
  for (const u of cat01) assert.equal(linked.has(u.id), !excluded.has(u.id), u.id);
  assert.equal(
    m.nodes.filter((n) => n.type === 'SR' && ['FG-13', 'FG-15'].includes(n.group)).length,
    13,
  );
  assert.equal(m.stats.errors, 0);
});
