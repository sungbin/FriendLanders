import { replay, type Scenario, type Frame } from '../../eleven-plan';

export const caseIds: Record<Scenario, string> = {
  route: 'CASE-FG07-V11-ROUTE',
  space: 'CASE-FG07-V11-SPACE',
  blocked: 'CASE-FG07-V11-SPACE',
  relief: 'CASE-FG07-V11-RELIEF',
  vacant: 'CASE-FG07-V11-RELIEF',
  remove: 'CASE-FG07-V11-REMOVE',
};
export const timeLabel = (m: number) =>
  [Math.floor(m / 60), m % 60].map((n) => String(n).padStart(2, '0')).join(':');
function describe(f: Frame) {
  return (
    timeLabel(f.minute) +
    ' ' +
    (f.action ||
      f.events.map((e) => e.kind).join('+') ||
      f.people.map((p) => p.id + p.phase).join('/')) +
    ' · 배정 ' +
    (f.worker ?? '없음') +
    ' · 진행 ' +
    f.progress +
    '% · 목재 ' +
    f.woodTotal +
    '(투입 ' +
    f.input +
    ', 회수 ' +
    f.recovered +
    ') · 판자(제재소/작업장/창고) ' +
    [f.local, f.spare, f.stored].join('/') +
    ' · 예약 ' +
    f.reserved +
    ' ' +
    (f.destination ?? '') +
    ' ' +
    f.held.join(',') +
    ' · 운반 ' +
    f.carry +
    ' · 미발송 ' +
    f.pending
  );
}
function seed(mode: Scenario) {
  const id = 'SEED-FG07-V11-' + mode.toUpperCase();
  return {
    id,
    version: 1,
    caseId: caseIds[mode],
    mode,
    observe() {
      const { frames, checks } = replay(mode);
      const conservation = checks.at(-1)!;
      const flow = checks.slice(0, -1);
      const indices = new Set(flow.map((c) => c.index));
      frames.forEach((f, i) => {
        if (
          f.action ||
          f.events.length ||
          f.carry !== frames[i - 1]?.carry ||
          f.people.some((p, k) => p.phase !== frames[i - 1]?.people[k]?.phase)
        )
          indices.add(i);
      });
      indices.add(frames.length - 1);
      const at = (i: number) => '?showcaseVillage=11&mode=' + mode + '&frame=' + i;
      return {
        [mode]: {
          pass: flow.every((c) => c.pass),
          actual: flow
            .map(
              (c) =>
                (c.pass ? 'PASS ' : 'FAIL ') + c.label + ' @' + timeLabel(frames[c.index]!.minute),
            )
            .join(' / '),
          evidence: [...indices]
            .sort((a, b) => a - b)
            .map((i) => at(i) + ' · ' + describe(frames[i]!)),
        },
        balance: {
          pass: conservation.pass,
          actual:
            conservation.label +
            ' · ' +
            frames.length +
            ' 표본 · ' +
            describe(frames[conservation.index]!),
          evidence: [at(conservation.index)],
        },
      };
    },
  };
}
export const route = seed('route');
export const space = seed('space');
export const blocked = seed('blocked');
export const relief = seed('relief');
export const vacant = seed('vacant');
export const remove = seed('remove');
