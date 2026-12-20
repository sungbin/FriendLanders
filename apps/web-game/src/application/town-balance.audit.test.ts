import { settleFoodSlice } from '../../../../packages/game-core/src/food/progress';
import { advance, createPlay, storeResource, storedQuantity, type GameState } from 'game-core';
import { expect, it } from 'vitest';
import { townStage } from './town';
import { productTownBalance } from './town-balance';
import { showcaseMorningStage } from '../dev/showcase-morning';
import { buildingStock } from '../presentation/stock/building-stock';

function start(override?: unknown) {
  const base = townStage(showcaseMorningStage(), true, override);
  return createPlay({ ...base, initialMinuteOfDay: 480 }, { playId: 'balance-check' });
}
function tick(s: GameState) {
  const r = advance(s, 50);
  if (!r.ok) throw Error(r.reason);
  return r.state;
}
it('starts the play at the configured manual speed', () => {
  const s = start({ defaultSpeed: 2, realSecondsPerDay: 60 });
  expect(s.time.speed).toBe(2);
  const r = advance(s, 1000);
  if (!r.ok) throw Error(r.reason);
  expect(r.state.time.minuteOfDay).toBe(528);
});
it('keeps JSON settings when a base stage has stale defaults', () => {
  const base = showcaseMorningStage();
  const stage = townStage(
    {
      ...base,
      lifeWanderRadius: 99,
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 2 }],
      cropCatalog: base.cropCatalog.map((c) => ({ ...c, growthGameMinutes: 3 })),
      treeCatalog: base.treeCatalog.map((t) => ({ ...t, growthGameMinutes: 3 })),
    },
    true,
  );
  const resolved = productTownBalance('village-nine');
  expect(stage.lifeWanderRadius).toBe(resolved.life.wanderRadius);
  expect(stage.foodCatalog.find((x) => x.resourceId === 'apple')?.satietyGameMinutes).toBe(
    resolved.food.satietyGameMinutes.apple,
  );
  expect(stage.cropCatalog.find((x) => x.cropId === 'grain')?.growthGameMinutes).toBe(
    resolved.crops.grain!.growthGameMinutes,
  );
  expect(stage.treeCatalog.find((x) => x.speciesId === 'pine')?.growthGameMinutes).toBe(
    resolved.trees.pine!.growthGameMinutes,
  );
});
function hungry(override: unknown) {
  const s = start(override);
  return {
    ...s,
    food: {
      ...s.food,
      residents: s.food.residents.map((r) => ({ ...r, hungryAt: 480, lastMealAt: 0 })),
    },
  };
}
function supply(s: GameState, id: string) {
  const r = storeResource(s, {
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-2',
    resourceId: id,
    quantity: 8,
  });
  if (!r.ok) throw Error(r.reason);
  return r.state;
}
function meal(id: string, minutes: number) {
  let s = supply(hungry({ food: { satietyGameMinutes: { [id]: minutes } } }), id);
  for (let i = 0; i < 500 && !s.food.residents.some((x) => x.lastMealAt >= 480); i++) s = tick(s);
  const fed = s.food.residents.find((x) => x.lastMealAt >= 480);
  expect(storedQuantity(s, id)).toBeLessThan(8);
  expect(fed).toBeDefined();
  expect(fed!.hungryAt - fed!.lastMealAt).toBe(minutes);
}
it('uses carrot satiety after consuming carrots', () => meal('carrot', 37));
it('uses apple satiety after consuming apples', () => meal('apple', 53));
it('retries unchanged supply on schedule and immediately after supply grows', () => {
  const s = settleFoodSlice(hungry({ life: { foodResearchMinutes: 6 } }), 'open');
  const check = (minuteOfDay: number) =>
    settleFoodSlice({ ...s, time: { ...s.time, minuteOfDay } }, 'open');
  expect(s.food.residents[0]!.lastSearchAt).toBe(480);
  expect(check(485).food.residents[0]!.lastSearchAt).toBe(480);
  expect(check(486).food.residents[0]!.lastSearchAt).toBe(486);
  const fresh = settleFoodSlice(supply(s, 'apple'), 'open');
  expect(
    fresh.food.tasks.length + fresh.food.residents.filter((x) => x.lastMealAt >= 480).length,
  ).toBeGreaterThan(0);
});
it('isolates input display scales from physical capacity across two plays', () => {
  const view = (q: number) => {
    const s = start({ facilities: { 'test-mill': { displayReferenceQuantity: { wood: q } } } });
    const state = {
      ...s,
      production: {
        ...s.production,
        inputStock: [{ facilityId: 'mill-1', resourceId: 'wood', quantity: 3 }],
      },
    };
    return buildingStock(state, 'mill-1')?.lines.find((l) => l.role === 'input');
  };
  expect(view(3)).toMatchObject({ stage: 4, capacity: null, status: 'ok' });
  expect(view(12)).toMatchObject({ stage: 1, capacity: null, status: 'ok' });
});
