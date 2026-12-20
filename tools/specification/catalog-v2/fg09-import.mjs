import { root, base, validate } from './validate.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
process.chdir(root);
const rows = JSON.parse(
  fs.readFileSync('docs/testing/phase-1/inventory.json', 'utf8'),
).cases.filter((c) => c.file.endsWith('/fg-09-inbound-storage.md'));
assert.equal(rows.length, 52);
const path = base + 'fg-09/';
const seed = {
  id: 'SEED-FG09-SLOT',
  version: 1,
  name: '빈 창고, 슬롯당 부피 4, 미획득 목재 4',
  world: { module: 'apps/web-game/src/dev/harness/seeds/fg09.ts', export: 'slot' },
};
const d = { cases: [], seeds: [seed], assertions: [], defects: [], results: [] };
const checks = {
  A01: 'typed noStock',
  A02: 'limit',
  A03: 'pair full',
  A04: 'unchanged',
  A05: 'pair',
  A06: 'unchanged',
  A07: 'typed',
  A08: 'unlock',
  C05: 'limit',
  C06: 'unchanged',
  D01: 'committed totalTwo',
  D03: 'unchanged',
  D04: 'unchanged',
  D05: 'unchanged',
  D06: 'committed unchanged',
  E01: 'source',
  E03: 'consume',
  E04: 'sum',
  E05: 'supply',
  S07: 'unchanged single',
};
const manual = {
  C01: '해당 예약이 해제되고 출발지 수량은 그대로이며 Carry가 없다.',
  C07: '해당 목적지의 입고 예약이 해제된다.',
  C08: '현장 미도착분이 공급 완료로 중복되지 않는다. 공급 예약과 사용 가능량은 실제 위치와 일치한다. 회수 후 창고행에는 입고 예약이 필요하고 현장행 자체에는 강제하지 않는다.',
  C09: '원료를 도착·소비로 처리하지 않는다. 공급과 예약이 일치하고 중복 획득·공급이 없다. 생산 시설행 자체에는 창고 입고 예약을 강제하지 않는다.',
  S04: '취소는 예약만 해제한다. B의 예약 성공을 확인한다.',
  death:
    '사망 위치에 같은 종류·수량의 회수 자원이 남고 Carry와 사망 주민의 점유가 제거되며 총보유량이 유지된다.',
  mismatch: '수량 불일치 시 저장량이 늘지 않고 Carry와 예약이 남는다.',
  drain: '자체 버퍼 부족 대기가 적격 버퍼 비우기를 막지 않는다.',
  B08: '빈 버퍼에서는 창고 만재에도 Q를 수확하고 버퍼에 적재한다. 반출·입고 후 다시 수확할 수 있다.',
  B09: '빈 버퍼에서는 창고 만재에도 벌목하고 나무를 제거하며 Q를 보존해 시설에 적재한다. 반출 후 다시 벌목할 수 있다.',
  blocked: '창고 예약 실패 시 버퍼 산출량을 유지한다.',
  crop: '공간 부족 시 성숙 작물이 남고 Carry가 없다.',
  tree: '공간 부족 시 나무가 남고 Carry가 없다.',
};
const map = [];
for (const c of rows) {
  const k = c.id.slice(3),
    auto = checks[k];
  const fields = fs
    .readFileSync(c.file, 'utf8')
    .split(/\r?\n/)
    [c.line - 1].split('|')
    .slice(1, -1)
    .map((s) => s.trim());
  assert.equal(fields[0], c.id);
  const ref = (name) => {
    const id = 'ASSERT-FG09-' + name.toUpperCase();
    if (!d.assertions.some((a) => a.id === id))
      d.assertions.push({
        id,
        version: 1,
        rule:
          name === 'totalTwo'
            ? {
                kind: 'MANUAL',
                expected:
                  '이미 획득한 wood 2를 운반하는 상태에서 실제 도착 처리를 진행한다. Carry가 사라지고 입고 전후 총보유량은 모두 2이다.',
              }
            : auto
              ? { kind: 'WORLD_CHECK', checkId: name }
              : { kind: 'MANUAL', expected: manual[name] ?? c.then },
      });
    return { assertionId: id, version: 1 };
  };
  const names = auto
    ? auto.split(' ')
    : ({
        C07: ['death', k],
        C08: ['death', k],
        C09: ['death', k],
        D02: ['mismatch'],
        S04: [k, 'mismatch'],
        S08: [k, 'drain'],
      }[k] ?? [k]);
  const dual = ['C01', 'C02', 'C07', 'E07', 'S04'].includes(k);
  const variants = dual
    ? { buffer: names, warehouse: names }
    : ['B08', 'B09'].includes(k)
      ? { empty: [k, 'blocked'], partial: [k === 'B08' ? 'crop' : 'tree'] }
      : { main: names };
  let action = c.givenWhen;
  if (dual)
    action +=
      ' · buffer는 원천→시설 버퍼, warehouse는 적재된 버퍼→공용 창고로 각각 실행한다. 목적지별 예약과 출발지 잔량을 관찰한다.';
  if (['S02', 'S03', 'S05', 'S08'].includes(k))
    action += ' · 창고행은 이미 적재된 버퍼 또는 회수 자원에서 시작한다.';
  if (['B07', 'E08'].includes(k)) action += ' · 공통 버퍼 용량 계약을 적용한다.';
  if (k === 'F01')
    action += ' · 다른 식량이 없는 조건에서 확인하고 실제 버퍼 보관 식량이 있는 경우와 구분한다.';
  if (k === 'D01')
    action +=
      ' · 명령 단위의 저장·예약 변화와 이미 획득한 Carry 2의 실제 입고 전후 총량을 별도 확인한다.';
  if (k === 'E04') action += ' · 슬롯 외 보유량은 0으로 둔다.';
  const id = 'CASE-FG09-' + k;
  d.cases.push({
    id,
    version: 1,
    title: c.title,
    state: 'READY',
    level: c.level,
    purpose: c.purpose,
    target: c.target,
    requirements: c.requirements.map((id) => ({ id, coverage: 'PARTIAL', scope: c.title })),
    defectRefs: [],
    action,
    bindings: Object.entries(variants).map(([bindingId, list]) => ({
      bindingId,
      ...(auto ? { seedId: seed.id, seedVersion: 1 } : {}),
      assertionRefs: list.map(ref),
    })),
  });
  map.push({
    legacyId: c.id,
    caseId: id,
    line: c.line,
    scenarios: c.scenarios,
    priority: fields[11],
    migrationNote: c.migrationNote,
  });
}
validate(d);
fs.mkdirSync(path, { recursive: true });
for (const [key, value] of Object.entries({ ...d, migration: map }))
  fs.writeFileSync(path + key + '.json', JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
