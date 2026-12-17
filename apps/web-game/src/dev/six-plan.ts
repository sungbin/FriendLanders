import type { Appearance, WorkRole } from '../presentation/models/resident-assets';

export const lots = [
  ['rock-small', '소형 암석', 1, 1],
  ['rock-medium', '중형 암석', 2, 1],
  ['rock-large', '대형 암석', 3, 3],
  ['quarry', '채석장', 2, 2],
  ['forestry-office', '임업소', 2, 3],
] as const;
export function footprint(index: number, quarterTurns: number) {
  const lot = lots[index]!;
  return quarterTurns % 2 ? ([lot[3], lot[2]] as const) : ([lot[2], lot[3]] as const);
}
export const jobs: [WorkRole, string, Appearance['animation'], Appearance['heldProp']][] = [
  ['builder', '건축가', 'hammer', 'hammer'],
  ['lumberjack', '벌목꾼', 'chop-tree', 'axe'],
  ['sawmill', '제재공', 'sawmill-work', 'plank'],
  ['farmer', '농부', 'sow-seeds', 'seed-bag'],
  ['quarry-worker', '채석공', 'mine-rock', 'pickaxe'],
];
export function worker(index: number, phase: number): Appearance {
  const [outfit, , action, tool] = jobs[index]!;
  const harvest = outfit === 'farmer' && phase >= 0.5;
  const working = phase >= 0.2 && phase < 0.9;
  return {
    figure: phase < 0.5 ? 'man' : 'woman',
    outfit: phase >= 0.1 && phase < 0.94 ? outfit : null,
    animation: working ? (harvest ? 'harvest-with-sickle' : action) : phase < 0.1 ? 'walk' : 'idle',
    heldProp: working ? (harvest ? 'sickle' : tool) : null,
  };
}
export function logistics(t: number) {
  const time = Math.min(1, Math.max(0, t)) * 10;
  const tick = Math.floor(time * 24 + 1e-8);
  const picked = tick >= 18,
    delivered = tick >= 166;
  const animation: Appearance['animation'] =
    time < 5 / 3 ? 'pick-up' : time < 6 ? 'carry-walk' : time < 6 + 5 / 3 ? 'put-down' : 'idle';
  const frame =
    animation === 'pick-up' ? time * 0.6 : animation === 'put-down' ? (time - 6) * 0.6 : time % 1;
  return {
    animation,
    frame,
    progress: Math.max(0, Math.min(1, (time - 5 / 3) / (6 - 5 / 3))),
    source: picked ? 6 : 8,
    held: picked && !delivered ? 2 : 0,
    target: delivered ? 2 : 0,
  };
}
