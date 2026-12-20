import { it, expect } from 'vitest';
import { townStage } from '../apps/web-game/src/application/town';
import {
  showcaseMorningStage,
  prepareShowcaseMorning,
} from '../apps/web-game/src/dev/showcase-morning';
import {
  createPlay,
  setWorkerTarget,
  advance,
  storedQuantity,
  checkLogisticsInvariants,
  canBuildFacility,
  MVP_STAGE,
} from 'game-core';
import { pondSurface } from '../apps/web-game/src/presentation/pond-surface';
import { residentWork } from '../apps/web-game/src/presentation/resident-work';
it('builds only on shore and leaves water impassable', () => {
  const s = createPlay(townStage(MVP_STAGE, false), { playId: 'shore' });
  const check = (x: number, y: number) =>
    canBuildFacility(s, { kind: 'fishing-hut', anchor: { x, y }, rotation: 0 }).ok;
  expect(check(7, 7)).toBe(true);
  expect(check(7, 9)).toBe(false);
  expect(check(5, 2)).toBe(false);
  for (const c of s.world.terrain.filter((c) => c.kind === 'water'))
    expect(c).toEqual({ kind: 'water', walkable: false, buildable: false });
});
it('renders rotated corners without changing map data', () => {
  const shapes = ['111001001', '111100100', '100010000', '000010000', '111111111'];
  const areas = shapes.map((shape) => {
    const cells = [...shape].map((v, i) => ({
      x: i % 3,
      y: Math.floor(i / 3),
      terrainKind: v === '1' ? 'water' : 'ground',
      buildable: v === '0',
      walkable: v === '0',
      occupied: false,
      naturalElementIds: [],
    }));
    const before = JSON.stringify(cells);
    const bands = pondSurface({ width: 3, height: 3, cells });
    expect(JSON.stringify(cells)).toBe(before);
    let area = 0;
    for (const { positions: p } of bands.slice(2))
      for (let i = 0; i < p.length; i += 9) {
        area +=
          Math.abs(
            (p[i + 3]! - p[i]!) * (p[i + 8]! - p[i + 2]!) -
              (p[i + 6]! - p[i]!) * (p[i + 5]! - p[i + 2]!),
          ) / 2;
      }
    return area;
  });
  expect(areas[0]).toBeCloseTo(areas[1]!);
  expect(areas[2]).toBeCloseTo(2 * areas[3]!, 0);
  expect(areas[4]).toBeGreaterThan(7);
});
it('reserves separate shore positions, fishes and delivers food', () => {
  const s = prepareShowcaseMorning(
    createPlay(townStage(showcaseMorningStage(), true), { playId: 'catch' }),
  );
  const hired = setWorkerTarget(s, 'fishery-1', 2);
  if (!hired.ok) throw Error(hired.reason);
  let state = hired.state,
    casting = false;
  for (let i = 0; i < 1200 && !storedQuantity(state, 'fish'); i++) {
    const result = advance(state, 100);
    if (!result.ok) throw Error(result.reason);
    state = result.state;
    const spots = state.logistics.activities
      .filter(
        (a) => a.laborFacilityId === 'fishery-1' && ['gathering', 'to-source'].includes(a.phase),
      )
      .map((a) => a.approach.x + ',' + a.approach.y);
    expect(new Set(spots).size).toBe(spots.length);
    if (!casting)
      casting = [...residentWork(state).activities.values()].some((a) => a.castAngle !== undefined);
  }
  expect(casting).toBe(true);
  expect(storedQuantity(state, 'fish')).toBeGreaterThan(0);
  expect(checkLogisticsInvariants(state)).toEqual([]);
}, 30000);
