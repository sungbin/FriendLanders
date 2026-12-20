import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { testMap } from './test-map.mjs';
import { currentCases, caseStatus } from './status.mjs';
import { generate } from '../requirements-map.mjs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../../specifications/', import.meta.url));
function readCatalogJson(folder, file) {
  return JSON.parse(readFileSync(join(folder, file), 'utf8').replace(/^\uFEFF/, ''));
}
function ownedTally(fg, specsRoot = root) {
  const folder = join(specsRoot, 'test-catalog-v2', fg);
  const cases = currentCases(readCatalogJson(folder, 'cases.json'));
  const results = readCatalogJson(folder, 'results.json');
  const counts = {};
  let bindings = 0;
  const ids = [];
  for (const row of cases) {
    ids.push(row.id);
    const votes = [];
    for (const binding of row.bindings ?? []) {
      bindings += 1;
      const run = results
        .filter(
          (result) =>
            result.caseId === row.id &&
            result.caseVersion === row.version &&
            result.bindingId === binding.bindingId,
        )
        .sort((left, right) => Date.parse(right.recordedAt) - Date.parse(left.recordedAt))[0];
      for (const ref of binding.assertionRefs ?? []) {
        const outcome = run?.outcomes?.find((item) => item.assertionId === ref.assertionId);
        votes.push(outcome?.verdict ?? 'NOT_RUN');
      }
    }
    const status = caseStatus(votes);
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return { total: cases.length, bindings, counts, ids };
}
function assertOwnedSummary(map, fgId, fgFolder, specsRoot = root) {
  const owned = ownedTally(fgFolder, specsRoot);
  assert.equal(map.summaries[fgId].present, true);
  assert.equal(map.summaries[fgId].total, owned.total);
  assert.equal(map.summaries[fgId].counts.PASS ?? 0, owned.counts.PASS ?? 0);
  assert.equal(map.summaries[fgId].counts.NOT_RUN ?? 0, owned.counts.NOT_RUN ?? 0);
  assert.equal(map.links[fgId].length, owned.total);
  assert.equal(new Set(owned.ids).size, owned.ids.length);
  for (const id of owned.ids) assert.equal(map.items.find((item) => item.id === id)?.group, fgId);
}
const model = {
  stats: { errors: 1 },
  nodes: [],
  edges: [{ source: 'UR-09-020', target: 'F-09-03' }],
  srEdges: [{ source: 'SR-09-007', target: 'UR-09-020' }],
};
const { items, links } = testMap(root, model);
test('one entry per case even with several paths', () => {
  assert.equal(links['FG-09'].length, ownedTally('fg-09').total);
  for (const rows of Object.values(links))
    assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  const a = links['UR-09-020'].find((r) => r.id === 'CASE-FG09-A01');
  assert(a.via.includes('SR-09-007') && a.primary);
  assert(links['F-09-03'].find((r) => r.id === a.id).primary);
});
test('only indirect cases are marked separately', () => {
  const indirect = testMap(root, {
    ...model,
    srEdges: [{ source: 'SR-09-012', target: 'UR-09-020' }],
  });
  for (const id of ['UR-09-020', 'F-09-03'])
    assert.equal(indirect.links[id].find((r) => r.id === 'CASE-FG09-R01').primary, false);
});
test('shared assertion is resolved per binding', () => {
  for (const id of ['TC-A03', 'TC-A05'])
    assert(
      items
        .find((c) => c.legacy === id)
        .bindings[0].checks.some((a) => a.id === 'ASSERT-FG09-PAIR'),
    );
  assert.equal(items.find((c) => c.legacy === 'TC-C01').bindings.length, 2);
});
test('owned catalogs stay separate when a case cites another FG requirement', () => {
  const map = testMap(root, {
    stats: { errors: 1 },
    nodes: [],
    edges: [],
    srEdges: [],
    catalog: { groups: [{ id: 'FG-01' }, { id: 'FG-09' }, { id: 'FG-04' }] },
  });
  assertOwnedSummary(map, 'FG-09', 'fg-09');
  assert.equal(map.summaries['FG-09'].passRate, 100);
  assertOwnedSummary(map, 'FG-04', 'fg-04');
  assert.equal(map.summaries['FG-04'].counts.NOT_RUN, 1);
  assertOwnedSummary(map, 'FG-01', 'fg-01');
  assert.equal(map.summaries['FG-01'].counts.NOT_RUN, 1);
  assert.equal(
    map.summaries['FG-01'].passRate,
    Math.round((ownedTally('fg-01').counts.PASS / ownedTally('fg-01').total) * 100),
  );
  for (const [id, probe] of [
    ['01-CLOCK-DOM', 'hud'],
    ['04-ORDER-DOM', 'order'],
    ['16-CAMERA-DOM', 'camera'],
  ]) {
    const item = map.items.find((c) => c.id === 'CASE-FG' + id);
    assert.equal(item.status, 'PASS');
    assert.equal(item.bindings[0].checks[0].rule.probe, probe);
    assert.ok(
      item.bindings[0].checks[0].outcome.evidence.includes(
        'tools/specification/town-browser.mjs#' + probe,
      ),
    );
  }
  assert.ok(map.links['SR-05-007'].some((r) => r.id === 'CASE-FG05-DEATH-RELIEF' && r.direct));
  assert.equal(map.items.find((c) => c.id === 'CASE-FG04-LAST-WORKSHOP').bindings.length, 3);
  const cross = map.links['UR-09-013'].map((row) => row.id).sort();
  assert.deepEqual(cross, [
    'CASE-FG04-ORDER-DOM',
    'CASE-FG04-SCENE',
    'CASE-FG04-STORAGE',
    'CASE-FG04-UI-ORDER',
  ]);
  assert.equal(
    map.links['FG-09'].some((row) => row.id.startsWith('CASE-FG04-')),
    false,
  );
  assert.equal(map.diagnostics.filter((item) => item.severity === 'error').length, 0);
  assert.deepEqual(
    [...new Set(map.items.map((item) => item.path))].sort(),
    readdirSync(join(root, 'test-catalog-v2'))
      .filter((name) => /^fg-\d{2}$/.test(name))
      .sort()
      .map((name) => 'test-catalog-v2/' + name + '/cases.json'),
  );
  assertOwnedSummary(map, 'FG-07', 'fg-07');
  const integrated = map.items.filter((c) => c.id.startsWith('CASE-FG07-V11-'));
  assert.equal(integrated.length, 4);
  assert.equal(integrated.flatMap((c) => c.bindings).length, 6);
  assert.ok(integrated.every((c) => c.group === 'FG-07' && c.status === 'PASS'));
  for (const id of ['SR-01-006', 'SR-06-007', 'SR-07-002', 'SR-09-008'])
    assert.ok(map.links[id].some((r) => r.direct && integrated.some((c) => c.id === r.id)));
  for (const binding of integrated.flatMap((c) => c.bindings)) {
    assert.equal(binding.checks.length, 2);
    for (const check of binding.checks)
      assert.ok(
        check.outcome.evidence.some((line) =>
          line.startsWith('?showcaseVillage=11&mode=' + binding.bindingId + '&frame='),
        ),
      );
  }
  assert.equal(map.summaries['FG-07'].counts.NOT_RUN ?? 0, 0);
  assertOwnedSummary(map, 'FG-02', 'fg-02');
  assert.equal(map.summaries['FG-02'].counts.NOT_RUN, 1);
  assertOwnedSummary(map, 'FG-03', 'fg-03');
  assertOwnedSummary(map, 'FG-06', 'fg-06');
  assertOwnedSummary(map, 'FG-05', 'fg-05');
  assertOwnedSummary(map, 'FG-08', 'fg-08');
  const ownedIds = map.items.map((item) => item.group + ':' + item.id);
  assert.equal(new Set(map.items.map((item) => item.id)).size, map.items.length);
  assert.equal(new Set(ownedIds).size, ownedIds.length);
});
function writeCatalog(folder, name, data) {
  const dir = join(folder, 'test-catalog-v2', name);
  mkdirSync(dir, { recursive: true });
  for (const key of ['cases', 'seeds', 'assertions', 'defects', 'results'])
    writeFileSync(join(dir, key + '.json'), JSON.stringify(data[key] ?? []));
  return dir;
}
const node = (id, type, group) => ({ id, type, group, withdrawn: false });
test('multiple catalogs keep direct and indirect links unique and diagnose bad refs', () => {
  const folder = mkdtempSync(join(tmpdir(), 'catalog-map-'));
  try {
    const base = {
      state: 'READY',
      level: 'L1',
      purpose: ['HAPPY'],
      target: ['LOGIC'],
      defectRefs: [],
      bindings: [
        { bindingId: 'main', assertionRefs: [{ assertionId: 'ASSERT-FG14-A', version: 1 }] },
      ],
    };
    writeCatalog(folder, 'fg-14', {
      cases: [
        {
          ...base,
          id: 'CASE-FG14-A',
          version: 1,
          title: '직접 UR',
          action: 'UR을 직접 확인한다.',
          requirements: [{ id: 'UR-14-001', coverage: 'PARTIAL', scope: '일부' }],
        },
        {
          ...base,
          id: 'CASE-FG14-B',
          version: 1,
          title: 'SR 경유',
          action: 'SR만 참조한다.',
          requirements: [{ id: 'SR-14-001', coverage: 'REFERENCE', scope: '배경' }],
        },
        {
          ...base,
          id: 'CASE-FG14-C',
          version: 1,
          title: '기능 직접',
          action: 'Feature를 직접 확인한다.',
          requirements: [
            { id: 'F-14-01', coverage: 'DIRECT', scope: '기능' },
            { id: 'UR-14-001', coverage: 'DIRECT', scope: '요구' },
          ],
        },
        {
          ...base,
          id: 'CASE-FG14-OLD',
          version: 1,
          title: '이전',
          action: '이전 절차',
          requirements: [{ id: 'UR-14-001', coverage: 'PARTIAL', scope: '이전' }],
        },
        {
          ...base,
          id: 'CASE-FG14-OLD',
          version: 2,
          title: '현재',
          action: '바뀐 절차',
          requirements: [{ id: 'UR-14-001', coverage: 'PARTIAL', scope: '현재' }],
        },
      ],
      assertions: [
        {
          id: 'ASSERT-FG14-A',
          version: 1,
          rule: { kind: 'VITEST', file: 'fixture.test.ts', testName: 'fixture' },
        },
      ],
      results: [
        {
          id: 'RUN-OLD',
          caseId: 'CASE-FG14-OLD',
          caseVersion: 1,
          bindingId: 'main',
          recordedAt: '2026-01-01T00:00:00.000Z',
          build: 'old',
          outcomes: [
            { assertionId: 'ASSERT-FG14-A', verdict: 'PASS', actual: 'ok', evidence: ['e'] },
          ],
        },
      ],
    });
    writeCatalog(folder, 'fg-15', {
      cases: [
        {
          ...base,
          id: 'CASE-FG14-A',
          version: 1,
          title: '중복',
          action: '다른 카탈로그의 ID',
          requirements: [{ id: 'UR-14-001', coverage: 'DIRECT', scope: '중복' }],
        },
        {
          id: 'CASE-FG15-BAD',
          version: 1,
          state: 'READY',
          title: '잘못된 참조',
          level: 'L1',
          purpose: ['REGRESSION'],
          target: ['GRAPHIC'],
          requirements: [{ id: 'UR-15-999', coverage: 'DIRECT', scope: '없는 요구사항' }],
          defectRefs: ['DEF-FG15-MISSING'],
          action: '없는 시드와 판정을 참조한다.',
          bindings: [
            {
              bindingId: 'main',
              seedId: 'SEED-FG15-MISSING',
              seedVersion: 1,
              assertionRefs: [{ assertionId: 'ASSERT-FG15-MISSING', version: 1 }],
            },
          ],
        },
      ],
    });
    writeCatalog(folder, 'fg-16', {});
    mkdirSync(join(folder, 'test-catalog-v2', 'fg-17'), { recursive: true });
    writeFileSync(join(folder, 'test-catalog-v2', 'fg-17', 'cases.json'), '{');
    const map = testMap(folder, {
      stats: { errors: 0 },
      nodes: [
        node('F-14-01', 'F', 'FG-14'),
        node('UR-14-001', 'UR', 'FG-14'),
        node('UR-14-002', 'UR', 'FG-14'),
        node('UR-14-003', 'UR', 'FG-14'),
        node('SR-14-001', 'SR', 'FG-14'),
      ],
      edges: [
        { source: 'UR-14-001', target: 'F-14-01' },
        { source: 'UR-14-002', target: 'F-14-01' },
      ],
      srEdges: [{ source: 'SR-14-001', target: 'UR-14-002' }],
      catalog: { groups: [{ id: 'FG-98' }, { id: 'FG-14' }, { id: 'FG-16' }] },
    });
    assert.equal(map.summaries['FG-14'].total, 4);
    assert.equal(map.summaries['FG-16'].empty, true);
    assert.equal(map.summaries['FG-16'].passRate, null);
    assert.equal(map.summaries['FG-98'].present, false);
    assert.equal(map.summaries['FG-98'].passRate, null);
    assert.equal(map.summaries['FG-17'].failed, true);
    assert.equal(map.links['F-14-01'].length, 4);
    assert.equal(new Set(map.links['F-14-01'].map((row) => row.id)).size, 4);
    assert.equal(map.summaries['F-14-01'].direct, 1);
    assert.equal(map.summaries['F-14-01'].link, 'DIRECT');
    assert.equal(map.links['UR-14-001'].filter((row) => row.id === 'CASE-FG14-A').length, 1);
    assert.equal(map.links['UR-14-002'].find((row) => row.id === 'CASE-FG14-B').primary, false);
    assert.equal(map.links['UR-14-002'].find((row) => row.id === 'CASE-FG14-B').direct, false);
    assert.equal(map.summaries['UR-14-002'].link, 'INDIRECT');
    assert.equal(map.summaries['UR-14-003'].link, 'NONE');
    assert.ok(map.summaries['FG-14'].uncovered.includes('UR-14-003'));
    const stale = map.items.find((item) => item.id === 'CASE-FG14-OLD');
    assert.equal(stale.version, 2);
    assert.equal(stale.status, 'NOT_RUN');
    assert.equal(stale.stale, true);
    assert.equal(stale.actionReview, 'PENDING');
    const bad = map.items.find((item) => item.id === 'CASE-FG15-BAD');
    assert.equal(bad.status, 'UNOBSERVABLE');
    assert.notEqual(bad.status, 'PASS');
    for (const code of [
      'DUPLICATE_ID',
      'UNKNOWN_REQUIREMENT',
      'UNKNOWN_SEED',
      'UNKNOWN_ASSERTION',
      'UNKNOWN_DEFECT',
      'CATALOG_READ',
    ])
      assert.ok(
        map.diagnostics.some((item) => item.code === code),
        code,
      );
    assert.equal(
      map.diagnostics.some((item) => item.code === 'STALE_RESULT' && item.severity === 'info'),
      true,
    );
    assert.equal(
      map.diagnostics.some((item) => item.code === 'UNLISTED_GROUP'),
      true,
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
test('generated map embeds every discovered catalog without dropping FG-09', () => {
  const project = mkdtempSync(join(tmpdir(), 'catalog-html-'));
  try {
    const specs = join(project, 'specifications');
    cpSync(fileURLToPath(new URL('../../../specifications/', import.meta.url)), specs, {
      recursive: true,
    });
    writeCatalog(specs, 'fg-14', {
      cases: [
        {
          id: 'CASE-FG14-MAP',
          version: 1,
          state: 'READY',
          title: '다른 FG 연결',
          level: 'L1',
          purpose: ['HAPPY'],
          target: ['LOGIC'],
          requirements: [{ id: 'UR-09-020', coverage: 'PARTIAL', scope: '다중 FG' }],
          defectRefs: [],
          action: '요구사항 연결만 확인한다.',
          bindings: [
            { bindingId: 'main', assertionRefs: [{ assertionId: 'ASSERT-FG14-MAP', version: 1 }] },
          ],
        },
      ],
      assertions: [
        { id: 'ASSERT-FG14-MAP', version: 1, rule: { kind: 'MANUAL', expected: '연결' } },
      ],
    });
    writeCatalog(specs, 'fg-16', {});
    const data = generate(specs, join(project, 'generated/requirements-map.html'));
    assertOwnedSummary(data.tests, 'FG-09', 'fg-09', specs);
    assert.equal(data.tests.summaries['FG-14'].total, 1);
    assert.equal(data.tests.summaries['FG-16'].empty, true);
    assertOwnedSummary(data.tests, 'FG-01', 'fg-01', specs);
    assert.equal(data.tests.summaries['FG-01'].counts.NOT_RUN, 1);
    assertOwnedSummary(data.tests, 'FG-03', 'fg-03', specs);
    assertOwnedSummary(data.tests, 'FG-06', 'fg-06', specs);
    assertOwnedSummary(data.tests, 'FG-05', 'fg-05', specs);
    assert.equal(data.tests.links['FG-09'].length, ownedTally('fg-09', specs).total);
    const summary = data.tests.summaries['FG-09'];
    assert.equal(
      summary.relatedTotal,
      ownedTally('fg-09', specs).total + new Set(summary.externalIds).size,
    );
    assert.equal(summary.externalIds.filter((id) => id === 'CASE-FG04-UI-ORDER').length, 1);
    assert(summary.externalIds.includes('CASE-FG14-MAP'));
    assert.equal(summary.externalCounts.NOT_RUN, 2);
    assert(summary.externalIds.includes('CASE-FG04-ORDER-DOM'));
    assert.equal(data.tests.summaries['UR-09-013'].external, 6);
    const external = data.tests.links['F-09-02']
      .map((r) => r.id)
      .filter((id) => !id.startsWith('CASE-FG09-'));
    assert.deepEqual(
      external.sort(),
      [
        'CASE-FG03-VOLUME',
        'CASE-FG03-MIX',
        'CASE-FG03-ALLOW',
        'CASE-FG04-HAUL',
        'CASE-FG04-STORAGE',
        'CASE-FG04-HOLD',
        'CASE-FG04-SCENE',
        'CASE-FG04-UI-ORDER',
        'CASE-FG04-ORDER-DOM',
      ].sort(),
    );
    assert.equal(data.tests.summaries['F-09-02'].external, external.length);
    const linked = data.tests.links['UR-09-020'].map((row) => row.id);
    assert.equal(linked.filter((id) => id === 'CASE-FG14-MAP').length, 1);
    assert.equal(new Set(linked).size, linked.length);
    const html = readFileSync(join(project, 'generated/requirements-map.html'), 'utf8');
    assert.match(html, /CASE-FG14-MAP/);
    assert.match(html, /관련 TC/);
    assert.match(html, /요구사항 충족률이 아닙니다/);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
