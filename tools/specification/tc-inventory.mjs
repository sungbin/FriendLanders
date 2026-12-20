// Phase 1 inventory. Read project sources, never execute attached samples.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import ts from 'typescript';
const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
const out = 'docs/testing/phase-1/',
  dev = 'apps/web-game/src/dev/',
  h = dev + 'harness/',
  sd = h + 'seeds/';
const read = (p) => fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
const lines = (p) => read(p).split(/\r?\n/);
const files = (p) =>
  fs.existsSync(p)
    ? fs
        .readdirSync(p, { recursive: true })
        .map((f) => p + '/' + f.replaceAll('\\', '/'))
        .sort()
    : [];
const unique = (a) => [...new Set(a)];
const cases = [],
  seeds = [],
  scenarios = [],
  routes = [],
  tests = [],
  notes = [],
  evidence = [];
const reqs = (s) => unique(s.match(/(?:UR|SR|F)-\d+-\d+|NFR-[\w-]+/g) || []);
const ids = (s) => unique(s.match(/TC-[A-Z][A-Z0-9-]*/g) || []);
const model = JSON.parse(read('generated/traceability.json'));
const nodes = new Map(model.nodes.map((n) => [n.id, n]));
function trace(refs) {
  const urs = unique([
    ...refs.filter((x) => x.startsWith('UR-')),
    ...refs.flatMap((x) => nodes.get(x)?.urs ?? []),
  ]);
  return {
    requirements: refs,
    relatedUR: urs,
    relatedF: unique(urs.flatMap((x) => nodes.get(x)?.features ?? [])),
    unresolved: refs.filter((x) => !nodes.has(x)),
  };
}
const header = (s) =>
  s
    .split('|')
    .slice(1, -1)
    .map((v) => v.trim());
const caseDir = 'specifications/07-test-cases',
  scnDir = 'specifications/09-test-scenarios';
const reuse = new Map();
for (const s of lines(caseDir + '/README.md')) {
  if (!/^\| SCN-/.test(s)) continue;
  const [id, , fix, , old] = header(s);
  reuse.set(id, { fix, old: ids(old ?? '') });
}
for (const file of files(scnDir).filter((f) => f.endsWith('.md'))) {
  lines(file).forEach((s, i) => {
    const m =
      s.match(/^## ((?:SCN-\d\d-\d\d|LIFE-001))\s+—\s+(.+)/) ||
      s.match(/^\|\s*((?:SLEEP|AUTO)-\d+)\s*\|([^|]+)/);
    if (m) scenarios.push({ id: m[1], title: m[2].trim(), file, line: i + 1, ...reuse.get(m[1]) });
  });
}
const sets = {
  EXCEPTION:
    'A04 A06 B02 B03 B04 C05 C06 C07 C08 C09 D02 D03 D04 D05 S04 S07 S08 R01 AUTO-006 01-03-03 02-01-01 02-03-02 02-04-02 02-04-03 02-05-01 02-07-01 02-07-02 03-01-02 03-01-03 03-02-01 03-03-01 03-03-03 06-03-03 06-04-01 06-04-02 07-02-01 07-02-03',
  BOUNDARY:
    'A02 A03 A04 B08 B09 S01 SLEEP-001 SLEEP-002 SLEEP-005 SLEEP-006 01-02-04 01-02-05 02-02-03 02-02-04 02-04-04 03-05-03 03-05-04 03-06-03 03-07-01 03-07-02 03-07-03 05-01-02 05-01-03 05-03-01 05-04-02 05-05-03 06-02-01',
  RECOVERY:
    'A08 B05 C03 C04 C07 C08 C09 R01 R02 S03 S05 S08 02-02-05 02-05-01 02-06-01 02-07-01 02-07-02 06-02-02 06-03-01 06-03-02 06-03-03 06-04-01 06-05-02 07-01-02',
  INVARIANT:
    'D03 D06 E03 E04 S06 S07 SLEEP-007 SLEEP-008 01-01-03 01-02-06 02-01-04 05-04-01 06-02-03 06-04-02',
  CONCURRENCY: 'S01 S02 S05 02-01-02 02-05-01 02-05-02 06-04-02',
  PERFORMANCE: '07-03-02',
  INTERRUPTION: 'C01 C03 C04 S03 S04 E07 AUTO-004 01-02-02 02-06-01 05-02-01 05-04-02',
};
function classify(id) {
  const key = id.replace(/^TC-(SCN-)?/, '');
  const tags = Object.keys(sets).filter((k) => sets[k].split(' ').includes(key));
  if (!tags.length) tags.push('HAPPY');
  if (/^E\d\d$/.test(key) || key.startsWith('07-02-')) tags.push('COMPATIBILITY');
  return tags;
}
function targets(t, method) {
  const a = [];
  if (/Core|Harness|Runner/i.test(method)) a.push('LOGIC');
  if (
    /모델|외형|메시|그림자|애니메이션|클립|실내.*숨|시각적|렌더|카메라|재표시|비표시|화면 0|사라지지 않음/.test(
      t,
    )
  )
    a.push('GRAPHIC');
  if (/UI|버튼|화면|선택|패널|Picking|메뉴|표시|조작|안내|라벨|확인 창/.test(t)) a.push('UI');
  if (/저장 파일|브라우저 재실행|손상|저장 교체|저장 무효|저장 폐기/.test(t)) a.push('PERSISTENCE');
  if (/프레임.*측정|프레임\/시뮬레이션/.test(t)) a.push('PERFORMANCE');
  return a.length ? a : ['LOGIC'];
}
for (const file of files(caseDir).filter((f) => f.endsWith('.md'))) {
  let section = '',
    method = '';
  lines(file).forEach((s, i) => {
    if (s.startsWith('## ')) {
      section = s.slice(3);
      method = '';
    }
    if (s.startsWith('- 검증 수단:')) method = s.split(':')[1].trim();
    if (file.endsWith('execution-record.md')) {
      const [id, status, actual] = header(s);
      if (s.startsWith('| ') && id !== '구분' && !id.startsWith('-') && i > 10)
        evidence.push({ id, status, actual, file, line: i + 1, section });
      return;
    }
    if (!/^\|\s*TC-[A-Z]/.test(s)) return;
    const cells = header(s),
      [id] = cells;
    if (cells.length === 2) {
      notes.push({ id, note: cells[1], file, line: i + 1 });
      return;
    }
    const fg = file.includes('fg-09'),
      life = file.includes('p15-');
    const scn = life ? cells[2] : section.match(/SCN-\d+-\d+/)?.[0];
    const scenariosForCase = fg
      ? [...reuse].filter(([, v]) => v.old.includes(id)).map(([k]) => k)
      : scn
        ? [scn]
        : [];
    const givenWhen = fg
      ? cells.slice(4, 7).join(' · ')
      : life
        ? cells.slice(4, 6).join(' · ')
        : cells[2];
    const then = cells[fg ? 7 : life ? 6 : 3];
    const title = fg ? cells[1] : life ? then : section.split(' — ').at(-1) + ' · ' + givenWhen;
    const channel = fg ? cells[10] : life ? cells[3] : method;
    const target = targets(givenWhen + ' ' + then, fg ? 'Core' : channel);
    const purpose = classify(id);
    const level = fg
      ? ({ Unit: 'L1', Integration: 'L2', Scenario: 'L3' }[cells[3]] ?? '확인 필요')
      : id.startsWith('TC-SCN-07-03')
        ? 'L4'
        : life || /^TC-SCN-(06|07)/.test(id)
          ? 'L3'
          : 'L2';
    cases.push({
      id,
      title,
      file,
      line: i + 1,
      scenarios: scenariosForCase,
      level,
      purpose,
      target,
      channel,
      givenWhen,
      then,
      ...trace(reqs(cells[fg ? 2 : 1])),
      legacyStatus: fg ? cells[9] : life ? cells[8] : 'Not Run',
      seedRefs: [],
      testRefs: [],
    });
    if (life && cells[7] && cells[7] !== '—')
      evidence.push({ id, actual: cells[7], status: cells[8], file, line: i + 1 });
  });
}
const byId = new Map(cases.map((c) => [c.id, c]));
assert.equal(byId.size, cases.length);
for (const n of notes) byId.get(n.id).migrationNote = n.note;
const require = createRequire(import.meta.url);
const { createServer } = await import(
  pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] })).href
);
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  resolve: { alias: { 'game-core': path.resolve('packages/game-core/src/index.ts') } },
});
try {
  for (const name of ['log-001', 'log-002', 'hou-001', 'pop-001', 'resident-life', 'world-001']) {
    const file = sd + name + '.ts';
    const mod = await vite.ssrLoadModule('/' + file);
    for (const seed of mod.lifeSeeds ?? [mod.riverPlan ?? Object.values(mod)[0]]) {
      const checks = seed.checks ?? seed;
      const assertions = checks.assertions.map((a) => ({
        id: a.id,
        title: a.name,
        kind: a.kind,
        expected: a.expected,
        testCases: a.testCases,
        requirements: a.requirements,
      }));
      seeds.push({
        id: seed.id,
        title: seed.name,
        version: seed.version,
        env: 'WORLD',
        file,
        line: lines(file).findIndex((l) => l.includes("id: '" + seed.id + "'")) + 1,
        assertions,
        declared: checks.testCases,
      });
      for (const tc of unique([...checks.testCases, ...assertions.flatMap((a) => a.testCases)])) {
        const c = byId.get(tc);
        if (c)
          c.seedRefs.push({
            seedId: seed.id,
            assertionIds: assertions.filter((a) => a.testCases.includes(tc)).map((a) => a.id),
            status: tc === 'TC-A01' ? 'SCOPE_CONFLICT' : 'DECLARED',
          });
      }
    }
  }
} finally {
  await vite.close();
}

const registryPresent = fs.existsSync(h + 'registry.ts');
const detailPath = sd + 'detail-001.ts';
seeds.push({
  id: 'SCENE-001',
  title: '석재 한 개 옮기기',
  version: 1,
  env: 'SCENE',
  file: fs.existsSync(detailPath) ? detailPath : '첨부/sample_TC(detail-001).ts',
  source: '첨부본 기준',
  observations: ['운반 시 양손과 석재 위치', '내려놓기 직후 창고 위치', '되감은 뒤 석재 중복 여부'],
});
const routeFile = 'apps/web-game/src/main.ts';
const catalog = lines('docs/testing/TEST_CATALOG.md');
lines(routeFile).forEach((s, i) => {
  const m = s.match(/\.get\('(\w+(?:Scenario|Village))'\) === '(\d+)'/);
  if (!m) return;
  const id = '?' + m[1] + '=' + m[2],
    row = header(
      catalog.find((x) => x.includes('?' + m[1] + '=' + m[2] + String.fromCharCode(96))) ?? '',
    );
  routes.push({
    id,
    title: row[2] || id,
    env: /Village=(6|8)$/.test(id) ? 'SCENE' : 'WORLD',
    file: routeFile,
    line: i + 1,
    stage: row[1],
  });
});
const matches = [
  ['reserves space without changing', 'A01'],
  ['counts stored volume', 'A02'],
  ['rejects a reservation that does not fit', 'A04'],
  ['lets two hauls', 'A05'],
  ['rejects a different resource', 'A06'],
  ['keeps the resource kind', 'A07'],
  ['stores and releases', 'D01 D03 D06'],
  ['does not let a plain store', 'C05'],
  ['releases only', 'A08'],
  ['rejects a commit whose', 'C06 D05'],
  ['stores and consumes one slot', 'E03'],
  ['sums each slot', 'E04'],
  ['keeps the starting stock', 'E09'],
];
for (const file of ['apps', 'packages', 'tests']
  .flatMap(files)
  .filter((p) => p.endsWith('.test.ts') && !p.includes('/node_modules/'))) {
  const src = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  const env = file.startsWith('packages/')
    ? 'CORE'
    : file.includes('/presentation/')
      ? 'PRESENTATION'
      : file.includes('/dev/')
        ? 'DEV'
        : file.includes('/application/')
          ? 'SESSION'
          : 'WEB';
  function walk(node, scope = []) {
    if (ts.isCallExpression(node)) {
      const expr = node.expression.getText(src);
      const m = expr.match(
        /^(it|test|describe)(?:\.(?:only|skip|todo|concurrent))?(?:\.each(?:<[^>]+>)?\([\s\S]*\))?$/,
      );
      if (m && node.arguments[0]) {
        const title = node.arguments[0].getText(src).replace(/^['"\x60]|['"\x60]$/g, '');
        if (m[1] === 'describe') scope = [...scope, title];
        else {
          const line = src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1;
          const body = node.getText(src);
          const name = scope.concat(title).join(' › ');
          const ref = file + ':' + line;
          const explicit = ids(name);
          const indirect = file.includes('/economy/')
            ? matches
                .filter(([text]) => title.startsWith(text))
                .flatMap(([, keys]) => keys.split(' ').map((k) => 'TC-' + k))
            : [];
          const links = unique([...explicit, ...indirect]);
          const target = /hud|menu|panel|sheet/.test(file)
            ? ['UI']
            : /visual|figure|layout|camera|piles|resident-work|stock\/|detail\/|eight-plan|six-plan/.test(
                  file,
                )
              ? ['GRAPHIC', 'LOGIC']
              : ['LOGIC'];
          const purpose = [];
          if (
            /reject|fail|invalid|missing|unknown|illegal|refuse|blocked|orphan|breach|cannot|overflow/i.test(
              title,
            )
          )
            purpose.push('EXCEPTION');
          if (
            /recover|resume|restore|retry|replan|releases|reassign|drops a reservation/i.test(title)
          )
            purpose.push('RECOVERY');
          if (/boundary|midnight|limit|threshold|capacity|last millisecond/i.test(title))
            purpose.push('BOUNDARY');
          if (/invariant|independent|same result|determin/i.test(title)) purpose.push('INVARIANT');
          if (!purpose.length) purpose.push('REVIEW');
          const related = unique(body.match(/(?:SEED|SCENE)-[A-Z0-9-]+/g) || []);
          tests.push({
            id: ref,
            title: name,
            file,
            line,
            env,
            parameterized: expr.includes('.each'),
            target,
            purpose,
            tcCandidates: links,
            seedMentions: related,
            expectCalls: (body.match(/\bexpect\s*\(/g) || []).length,
            decision: links.length ? '대조' : '정책 연결 검토',
          });
          for (const key of links)
            byId
              .get(key)
              ?.testRefs.push({ ref, basis: explicit.includes(key) ? 'ID' : 'TITLE_CANDIDATE' });
        }
      }
    }
    ts.forEachChild(node, (c) => walk(c, scope));
  }
  walk(src);
}
for (const c of cases) {
  if (
    [
      'TC-AUTO-001',
      'TC-SCN-03-04-01',
      'TC-SCN-05-03-01',
      'TC-SCN-07-02-03',
      'TC-SCN-03-05-01',
    ].includes(c.id)
  )
    c.target = ['LOGIC'];
  if (
    ['TC-SLEEP-003', 'TC-SLEEP-005', 'TC-SLEEP-006', 'TC-LIFE-001-E', 'TC-LIFE-001-F'].includes(
      c.id,
    )
  )
    c.target = ['LOGIC', 'GRAPHIC'];
  if (c.id.startsWith('TC-SCN-06-') && !c.id.startsWith('TC-SCN-06-01'))
    c.target = unique([...c.target, 'PERSISTENCE']);
  if (c.id === 'TC-SLEEP-009') c.target = ['GRAPHIC', 'UI', 'LOGIC'];
  if (c.id === 'TC-SCN-07-03-02') c.target = ['PERFORMANCE', 'LOGIC'];
  if (c.id === 'TC-SCN-07-03-01') c.target = ['UI'];
  if (c.id === 'TC-R01') c.purpose = ['EXCEPTION', 'RECOVERY'];
  if (c.id === 'TC-S08') c.purpose = ['EXCEPTION', 'RECOVERY', 'CONCURRENCY'];
  if (c.id === 'TC-A02') for (const link of c.seedRefs) link.status = 'SCOPE_REVIEW';
  const conflict = c.seedRefs.some((x) => x.status !== 'DECLARED');
  const mixed = c.target.length > 1;
  c.decision = conflict
    ? '범위 재대조'
    : mixed
      ? '분할 검토'
      : c.testRefs.length || c.seedRefs.length
        ? '연결 검토'
        : c.requirements.length
          ? '명세 유지 후보'
          : '품질 항목 검토';
  c.reason = conflict
    ? '슬롯 단위 조건과 운반 시드 전체 흐름의 범위가 다름'
    : mixed
      ? '대상별 관찰과 증거 분리 필요'
      : c.testRefs.length || c.seedRefs.length
        ? '이름·ID 연결만으로 동일 조건을 보장하지 않음'
        : c.requirements.length
          ? '실행 근거 추가 조사 필요'
          : '제품 요구사항과 별도 집계';
}
const examples = [
  {
    id: 'DRAFT-CROSS',
    title: '주민이 유일하게 열려 있는 통로를 지난다',
    purpose: ['HAPPY'],
    target: ['LOGIC'],
    level: 'L2',
    seedRefs: [{ seedId: 'SEED-WORLD-001', assertionIds: ['WORLD001-CROSS'] }],
    then: '관찰 시 주민이 지정 통로에 도달한다. 물 타일 미진입은 별도 판정이 필요하다.',
    decision: '신규 후보',
  },
  {
    id: 'DRAFT-CARRY',
    title: '운반 중 석재가 양손 사이에 유지된다',
    purpose: ['HAPPY'],
    target: ['GRAPHIC'],
    level: 'L2',
    seedRefs: [{ seedId: 'SCENE-001', observe: '운반' }],
    then: '측면과 정면에서 물체가 손에서 분리되거나 중복되지 않는다.',
    decision: '수동 검토',
  },
  {
    id: 'DRAFT-SEEK',
    title: '되감은 시각과 선택 구간이 일치한다',
    purpose: ['BOUNDARY'],
    target: ['UI'],
    level: 'L2',
    seedRefs: [{ seedId: 'SCENE-001', observe: '운반 → 집기' }],
    then: '이전 구간으로 돌아오면 슬라이더, 시각, 활성 버튼이 함께 갱신된다.',
    decision: '수동 검토',
  },
  {
    id: 'REG-CAND-01',
    defectRef: '사용자 보고 01',
    title: '고아 노드로 인한 주민 행동 정지 재발 방지',
    purpose: ['REGRESSION', 'EXCEPTION', 'RECOVERY'],
    target: ['LOGIC'],
    level: 'L2',
    seedRefs: [],
    candidates: ['TC-R01', 'TC-S08', 'INV-LOG-001', 'INV-LOG-002', 'LOG002-INVARIANTS'],
    givenWhen:
      '원인 노드 유형과 해제 조건을 확인한 뒤 같은 주민에게 수행 가능한 다음 작업을 제공한다.',
    then: '잔여 점유가 해제되고 동일 주민이 다음 작업을 시작하고 완료한다. 무한 대기 및 이중 배정이 없다.',
    decision: '재현 조건 확인',
    reason: '기존 예약·대기 검사는 관련 후보이며 동일 결함임을 확정하지 않음',
  },
  {
    id: 'REG-CAND-02',
    defectRef: '사용자 보고 02',
    title: '목과 몸통 사이 단면 노출 재발 방지',
    purpose: ['REGRESSION'],
    target: ['GRAPHIC'],
    level: 'L2',
    seedRefs: [],
    candidates: ['SCENE-001', '?showcaseVillage=2'],
    givenWhen:
      '문제 모델과 복장 버전을 확인하고 정면·측면·후면에서 정지, 걷기, 집기와 전환 프레임을 확대한다.',
    then: '목과 몸통 사이에 배경이나 절단면이 보이지 않는다. 모델·복장·클립·프레임·시점별 화면 증거를 남긴다.',
    decision: '전용 장면 필요',
    reason: '기존 석재 장면은 관찰 후보이며 해당 결함 전용 자동 검사를 찾지 못함',
  },
];
const missingCaseRefs = unique(
  seeds.flatMap((s) => [
    ...(s.declared ?? []),
    ...(s.assertions ?? []).flatMap((a) => a.testCases),
  ]),
).filter((id) => !byId.has(id));
const stats = {
  cases: cases.length,
  notes: notes.length,
  designScenarios: scenarios.length,
  worldSeeds: seeds.filter((s) => s.env === 'WORLD').length,
  assertionUses: seeds.reduce((n, s) => n + (s.assertions?.length ?? 0), 0),
  testFiles: unique(tests.map((t) => t.file)).length,
  testDeclarations: tests.length,
  parameterized: tests.filter((t) => t.parameterized).length,
  routes: routes.length,
  legacyEvidence: evidence.length,
  withSeed: cases.filter((c) => c.seedRefs.length).length,
  withTest: cases.filter((c) => c.testRefs.length).length,
  registryPresent,
  missingCaseRefs,
  unresolved: unique(cases.flatMap((c) => c.unresolved)),
  unmatchedScenarios: unique(cases.flatMap((c) => c.scenarios)).filter(
    (id) => !scenarios.some((s) => s.id === id),
  ),
};
for (const c of cases) {
  c.groups = unique(c.requirements.map((id) => nodes.get(id)?.group).filter(Boolean));
  c.method =
    c.channel === 'Automated'
      ? 'AUTO'
      : c.channel.includes('사용자')
        ? 'MANUAL_REVIEW'
        : c.target.some((t) => ['GRAPHIC', 'UI'].includes(t))
          ? 'HYBRID_REVIEW'
          : 'AUTO_REVIEW';
  if (c.id === 'TC-SLEEP-009') c.method = 'MANUAL';
  if (c.id === 'TC-A01') c.testRefs.forEach((r) => (r.basis = '조건과 expect 대조함'));
}
const data = { stats, cases, scenarios, seeds, routes, tests, evidence, examples };
console.log(stats);
console.log(
  Object.entries(Object.groupBy(cases, (c) => c.decision)).map(([k, v]) => [k, v.length]),
);
assert(cases.every((c) => c.then && c.givenWhen && c.level && c.target.length && c.purpose.length));
assert.equal(new Set(seeds.map((s) => s.id)).size, seeds.length);
assert.equal(new Set(tests.map((t) => t.id)).size, tests.length);
for (const c of [...cases, ...examples])
  for (const binding of c.seedRefs) {
    const seed = seeds.find((s) => s.id === binding.seedId);
    assert(seed, binding.seedId);
    for (const id of binding.assertionIds ?? [])
      assert(
        seed.assertions.some((a) => a.id === id),
        id,
      );
  }
fs.writeFileSync(out + 'inventory.json', JSON.stringify(data, null, 2) + '\n');

const html = read('tools/specification/tc-inventory.html').replace('__DATA__', () =>
  JSON.stringify(data).replaceAll('<', '\\u003c'),
);
fs.writeFileSync(out + 'index.html', html);
const fg = cases.filter((c) => c.file.endsWith('/fg-09-inbound-storage.md'));
const table = [
  '# FG-09 기존 입고 테스트 대조표',
  '',
  '기존 52개 정의를 기준으로 한다. 다른 분야의 연관 TC는 HTML에서 FG-09로 검색한다. 코드 링크는 비교 후보이며 실행 결과가 아니다.',
  '',
  '| 기존 ID | 판정 | 수준 · 성격 | 시드 또는 판정 | Vitest 근거 | 검토 |',
  '|---|---|---|---|---|---|',
];
for (const c of fg) {
  const links = c.testRefs
    .map((x) => {
      const [p, n] = x.ref.split(':');
      return '[' + path.basename(p) + ':' + n + '](../../../' + p + '#L' + n + ')';
    })
    .join(' / ');
  table.push(
    '| [' +
      c.id +
      '](../../../' +
      c.file +
      '#L' +
      c.line +
      ') | ' +
      c.title +
      ' | ' +
      c.level +
      ' · ' +
      c.purpose.join(', ') +
      ' | ' +
      (c.seedRefs.map((s) => s.seedId).join(', ') || '—') +
      ' | ' +
      (links || '—') +
      ' | ' +
      c.decision +
      (c.migrationNote ? ' · ' + c.migrationNote : '') +
      ' |',
  );
}
fs.writeFileSync(out + 'fg-09.md', table.join('\n') + '\n');
