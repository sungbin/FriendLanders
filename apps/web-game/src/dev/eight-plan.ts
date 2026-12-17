export const modes = [
  ['채석', 0, 18],
  ['적재', 0, 17],
  ['석재 운반', 16, 28],
  ['묘상 비교', 0, 20],
  ['파종과 발아', 0, 49],
  ['묘목 운반', 33, 39],
  ['식재', 38, 46],
  ['숲 성장', 45, 106],
  ['전체 순환', 0, 187],
  ['예외 복구', 0, 52],
] as const;
export const seeds = [3, 6, 9, 12, 15, 18];
export const harvest = (i: number) => 33 + 16 * i;
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export function bedStage(age: number) {
  return age < 0 ? 0 : age < 10 ? 1 : age < 30 ? 2 : 3;
}
export function treeStage(age: number) {
  return age < 0 ? 0 : age < 15 ? 1 : age < 60 ? 2 : 3;
}
export function field(t: number, mode: number, selected: number) {
  const inspect = mode >= 5 && mode <= 7;
  const offset = inspect ? selected * 16 : 0;
  return seeds.map((seed, i) => {
    const now = t + offset;
    const work = now - harvest(i);
    const show = !inspect || selected === i;
    const age = mode === 3 ? [-1, 4, 14, 23, 30, 41][i]! : now - seed;
    const collect = show && mode !== 3 && mode !== 4 && mode !== 9 && work >= 1;
    const planted = work - 12;
    return {
      age,
      work,
      planted,
      bed: collect ? 0 : bedStage(age),
      tree: show && collect ? treeStage(planted) : 0,
      hole: collect && work >= 5 && work < 12,
      held: collect && (work < 5 || (work >= 8 && work < 10)),
      waiting: collect && work >= 5 && work < 8,
    };
  });
}
export function quarry(t: number, mode: number) {
  // A stopped shift freezes both production and hauling. Block dispatch until a free destination is reserved.
  const clock = mode === 9 ? t - Math.min(4, Math.max(0, t - 4)) : t;
  const blocked = mode === 9 && t < 22;
  const start = mode === 9 ? 18 : 16;
  const made = Math.min(8, Math.floor(clock / 2));
  const travel = Math.max(0, clock - start);
  const round = Math.min(8, Math.floor(travel / 12));
  const phase = travel % 12;
  const active = !blocked && clock >= start && round < 8 && mode !== 0 && mode !== 1;
  const held = active && phase >= 1 && phase < 7 ? 1 : 0;
  const delivered = mode === 0 || mode === 1 ? 0 : round + Number(active && phase >= 7);
  const previous = mode === 9 && t < 22 ? 8 : 0;
  return {
    made,
    held,
    stock: made - held - delivered,
    warehouse: previous + delivered,
    delivered,
    active,
    phase,
    blocked,
    stopped: mode === 9 && t >= 4 && t < 8,
  };
}
