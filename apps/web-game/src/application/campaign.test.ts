import {
  advance,
  canBuildFacility,
  createPlay,
  MVP_STAGE,
  queryFoodResident,
  setSpeed,
  setWorkerTarget,
  storedQuantity,
} from 'game-core';
import { describe, expect, it } from 'vitest';

import { showcaseMorningStage } from '../dev/showcase-morning';
import {
  campaignMapStats,
  campaignStage,
  openingTownStage,
  stageFromMap,
  townCameraTarget,
} from './campaign';
import { island1Map, parseTerrainRows } from '../../../../packages/game-content/src/maps';
import { productTownBalance } from './town-balance';
import { townStage } from './town';
import { GameSession } from './game-session';

function play(stageId: string, playId = stageId) {
  return createPlay(campaignStage(stageId), { playId });
}

describe('campaign maps', () => {
  it('opens each island through the campaign entry with its own size and stage id', () => {
    const first = openingTownStage('1');
    const second = openingTownStage('2');
    const third = openingTownStage('3');

    expect(first.campaign?.required).toHaveLength(4);
    expect(first.stageId).toBe('island-1');
    expect(second.stageId).toBe('island-2');
    expect(third.stageId).toBe('island-3');
    expect([first.world.width, first.world.height]).toEqual([32, 24]);
    expect([second.world.width, second.world.height]).toEqual([40, 32]);
    expect([third.world.width, third.world.height]).toEqual([48, 36]);
    expect(first.world.terrain).toHaveLength(32 * 24);
    expect(second.world.terrain).toHaveLength(40 * 32);
    expect(third.world.terrain).toHaveLength(48 * 36);
  });

  it('keeps MVP and the morning showcase on their original maps', () => {
    const mvp = townStage(MVP_STAGE, false);
    const morning = townStage(showcaseMorningStage(), true);
    const fallback = openingTownStage(null);

    expect(mvp.world.width).toBe(16);
    expect(mvp.world.height).toBe(16);
    expect(mvp.stageId).toBe('mvp-single-city');
    expect(morning.world.width).toBe(20);
    expect(morning.world.height).toBe(12);
    expect(fallback.world.width).toBe(16);
    expect(fallback.stageId).toBe('mvp-single-city');
  });

  it('gives each island independent terrain, stock, and balance lookup', () => {
    const first = campaignStage('island-1');
    const second = campaignStage('island-2');
    const third = campaignStage('island-3');

    expect(first.world.terrain.some((cell) => cell.kind === 'water')).toBe(true);
    expect(second.world.terrain.some((cell) => cell.kind === 'water')).toBe(false);
    expect(second.world.terrain.some((cell) => cell.kind === 'restricted')).toBe(true);
    expect(third.initialSources.some((source) => source.kind === 'rock')).toBe(true);
    expect(first.initialSources.some((source) => source.kind === 'rock')).toBe(false);
    expect(first.residents).toHaveLength(3);
    expect(productTownBalance(first.stageId).stageId).toBe('island-1');
    expect(productTownBalance(second.stageId).storage.sharedCapacityVolume).toBe(
      productTownBalance('island-1').storage.sharedCapacityVolume,
    );
    expect(first.storageCatalog[0]?.sharedCapacityVolume).toBe(240);
    expect(second.storageCatalog[0]?.sharedCapacityVolume).toBe(240);
  });

  it('creates isolated worlds when the same island is opened twice', () => {
    const left = campaignStage('island-1');
    const right = campaignStage('island-1');

    expect(left.world.terrain).not.toBe(right.world.terrain);
    expect(left.residents).not.toBe(right.residents);
    expect(right.world.terrain[0]?.kind).toBe('water');
    expect(right.residents[0]?.x).toBe(island1Map.residents[0]?.x);
    expect(campaignStage('island-2').world.width).toBe(40);
  });

  it('builds fishing grounds from island-1 water and leaves dry islands without shoals', () => {
    const shore = play('island-1', 'shore');
    const fields = play('island-2', 'fields');
    const shoals = shore.logistics.sources.filter((source) => source.kind === 'shoal');

    expect(shoals.length).toBeGreaterThan(0);
    expect(shoals.every((source) => source.quantity === 24)).toBe(true);
    expect(
      canBuildFacility(shore, { kind: 'fishing-hut', anchor: { x: 16, y: 4 }, rotation: 0 }).ok,
    ).toBe(true);
    expect(fields.logistics.sources.some((source) => source.kind === 'shoal')).toBe(false);
    expect(fields.stage.facilityCatalog.some((facility) => facility.kind === 'fishing-hut')).toBe(
      false,
    );
  });

  it('starts a town session that keeps workshop staffing for the HUD path', () => {
    const session = GameSession.newPlay('hud-1', openingTownStage('1'));
    expect(session.queryWorld().width).toBe(32);
    expect(session.setWorkerTarget('workshop-1', 1).ok).toBe(true);
    session.stepOneGameMinute(0);
    expect(session.queryWorld().height).toBe(24);
    expect(townCameraTarget(openingTownStage('2')).x).toBeLessThan(12);
  });

  it('rejects a short terrain row, an out-of-bounds facility, and a blocked entrance', () => {
    expect(() => parseTerrainRows(['...'], 4, 1)).toThrow(/must contain 4 cells/);
    expect(() => parseTerrainRows(['....'], 4, 2)).toThrow(/must contain 2 rows/);

    expect(() =>
      stageFromMap({
        ...island1Map,
        initialFacilities: [
          { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 31, y: 9 }, rotation: 0 },
          island1Map.initialFacilities[1]!,
        ],
      }),
    ).toThrow(/not a valid placement/);

    const blockedRows = island1Map.rows.map((row, y) =>
      y === 8 ? `${row.slice(0, 8)}~~${row.slice(10)}` : row,
    );
    expect(() =>
      stageFromMap({
        ...island1Map,
        rows: blockedRows,
      }),
    ).toThrow(/Workshop entrance is blocked|cannot reach the workshop|not a valid placement/);
  });

  it('reports area, path cost, and 1x versus 4x play on the new maps', () => {
    const reports = ['island-1', 'island-2', 'island-3'].map((stageId) => {
      const stage = campaignStage(stageId);
      const stats = campaignMapStats(stage);
      const started = createPlay({ ...stage, initialMinuteOfDay: 8 * 60 }, { playId: stageId });
      const pathStart = performance.now();
      const session = GameSession.newPlay(`${stageId}-path`, stage);
      session.setWorkerTarget('workshop-1', 1);
      for (let i = 0; i < 30; i += 1) session.stepOneGameMinute(i);
      const pathMs = performance.now() - pathStart;

      const one = setSpeed(started, 1);
      const four = setSpeed(started, 4);
      if (!one.ok || !four.ok) throw new Error('speed');
      const t0 = performance.now();
      const advancedOne = advance(one.state, 1_000);
      const oneMs = performance.now() - t0;
      const t1 = performance.now();
      const advancedFour = advance(four.state, 1_000);
      const fourMs = performance.now() - t1;
      if (!advancedOne.ok || !advancedFour.ok) throw new Error('advance');

      return {
        stageId,
        ...stats,
        pathMs,
        oneMs,
        fourMs,
        oneMinute: advancedOne.state.time.minuteOfDay,
        fourMinute: advancedFour.state.time.minuteOfDay,
      };
    });

    expect(reports[0]?.cells).toBe(768);
    expect(reports[1]?.cells).toBe(1280);
    expect(reports[2]?.cells).toBe(1728);
    expect(reports.every((report) => report.buildable > 0)).toBe(true);
    expect(reports[0]!.fourMinute).toBeGreaterThan(reports[0]!.oneMinute);
    console.log(JSON.stringify(reports, null, 2));
  });

  it('lets residents eat and haul on island-1 at 1x and 4x', () => {
    function run(speed: number) {
      let state = createPlay(
        { ...campaignStage('island-1'), initialMinuteOfDay: 8 * 60 },
        { playId: `meal-${speed}` },
      );
      const paced = setSpeed(state, speed);
      if (!paced.ok) throw new Error(paced.reason);
      state = paced.state;
      const hired = setWorkerTarget(state, 'workshop-1', 1);
      if (!hired.ok) throw new Error(hired.reason);
      state = hired.state;
      const started = performance.now();
      let ate = false;
      for (let i = 0; i < 2_400 && !ate; i += 1) {
        const result = advance(state, 100);
        if (!result.ok) throw new Error(result.reason);
        state = result.state;
        ate = state.food.residents.some((resident) => resident.lastMealAt > 480);
      }
      return {
        ate,
        ms: performance.now() - started,
        food: storedQuantity(state, 'wheat') + storedQuantity(state, 'fish'),
        hungry: queryFoodResident(state, 'resident-1')?.status,
        minute: state.time.minuteOfDay,
      };
    }

    const one = run(1);
    const four = run(4);
    expect(one.ate).toBe(true);
    expect(four.ate).toBe(true);
    expect(one.food).toBeLessThan(10);
    expect(four.food).toBeLessThan(10);

    const haul = GameSession.newPlay('haul-1', {
      ...campaignStage('island-1'),
      initialMinuteOfDay: 8 * 60,
    });
    expect(haul.placeFacility({ kind: 'campfire', anchor: { x: 13, y: 12 }, rotation: 0 }).ok).toBe(
      true,
    );
    expect(haul.setWorkerTarget('workshop-1', 1).ok).toBe(true);
    const woodBefore = haul.queryResources().find((item) => item.id === 'wood')?.quantity ?? 0;
    for (
      let i = 0;
      i < 1_200 && !haul.queryWorld().facilities.some((facility) => facility.kind === 'campfire');
      i += 1
    ) {
      haul.stepOneGameMinute(i);
    }
    const woodAfter = haul.queryResources().find((item) => item.id === 'wood')?.quantity ?? 0;
    expect(haul.queryWorld().facilities.some((facility) => facility.kind === 'campfire')).toBe(
      true,
    );
    expect(woodAfter).toBeLessThan(woodBefore);
    console.log(JSON.stringify({ one, four, woodBefore, woodAfter }, null, 2));
  });
});
