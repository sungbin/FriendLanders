import { expect, it } from 'vitest';
import {
  advance,
  resume,
  createPlay,
  MVP_STAGE,
  toggleFire,
  fireLit,
  type GameState,
} from 'game-core';
import { settleLife } from '../../../../packages/game-core/src/life/advance';
import { townStage } from './town';

function setup(meals = false) {
  const base = townStage(MVP_STAGE, false);
  const stage = {
    ...base,
    ...(meals
      ? { foodCatalog: [{ resourceId: 'fish', satietyGameMinutes: 240 }], mealQuantity: 1 }
      : {}),
    initialStorage: [
      ...base.initialStorage,
      { facilityId: 'storage-1', slotId: 'storage-1:slot-4', resourceId: 'fish', quantity: 2 },
    ],
    initialFacilities: [
      ...base.initialFacilities,
      { kind: 'campfire', id: 'fire', anchor: { x: 5, y: 4 }, rotation: 0 as const },
    ],
    residents: [...base.residents, { id: 'third', x: 6, y: 4 }],
  };
  const s = createPlay(stage, { playId: 'hearth' });
  return toggleFire(
    {
      ...s,
      time: { ...s.time, minuteOfDay: 1140 },
    },
    'fire',
    'on',
  );
}
function fish(s: GameState) {
  return (
    s.economy.storage.flatMap((x) => x.slots).find((x) => x.resourceId === 'fish')?.quantity ?? 0
  );
}
function wood(s: GameState) {
  return (
    s.economy.storage.flatMap((x) => x.slots).find((x) => x.resourceId === 'wood')?.quantity ?? 0
  );
}
it('only seats two, lights once on arrival, grills once even after switching', () => {
  const start = setup();
  expect(start.stage.laborCatalog.some((x) => x.facilityKind === 'campfire')).toBe(false);
  const s = settleLife(start);
  expect(s.campfires?.[0]?.seats).toHaveLength(2);
  expect(wood(s)).toBe(wood(start) - 1);
  expect(fish(s)).toBe(2);
  const meal = settleLife(toggleFire(s, 'fire', 'grill'));
  expect(fish(meal)).toBe(1);
  expect(meal.campfires?.[0]?.diner).toBe('resident-1');
  const off = toggleFire(meal, 'fire', 'on');
  expect(off.campfires?.[0]?.seats).toHaveLength(0);
  const again = settleLife(toggleFire(off, 'fire', 'on'));
  expect(wood(again)).toBe(wood(s));
  expect(fish(again)).toBe(1);
  const sleep = settleLife({ ...again, time: { ...again.time, minuteOfDay: 1380 } });
  expect(fireLit(sleep, sleep.campfires![0]!)).toBe(false);
  expect(sleep.campfires?.[0]?.seats).toHaveLength(0);
});
it('does not consume during daytime, without wood, or while walking', () => {
  const start = toggleFire(setup(), 'fire', 'grill');
  for (const sample of [
    { ...start, time: { ...start.time, minuteOfDay: 1080 } },
    { ...start, economy: { ...start.economy, storage: [] } },
    { ...start, residents: [start.residents[1]!] },
  ]) {
    const s = settleLife(sample);
    expect(wood(s)).toBe(wood(sample));
    expect(fish(s)).toBe(fish(sample));
    expect(s.campfires?.[0]?.litDay).toBeUndefined();
  }
});

it('serves one portion and keeps both visitors through real clock advances', () => {
  const start = setup(true);
  const meal = settleLife(toggleFire(start, 'fire', 'grill'));
  expect(meal.food.residents.find((x) => x.residentId === 'resident-1')?.hungryAt).toBe(1380);
  const s = setup();
  const result = advance(resume(s).state, 2500);
  expect(result.ok).toBe(true);
  expect(result.state.campfires?.[0]?.seats).toHaveLength(2);
  for (const seat of result.state.campfires![0]!.seats)
    expect(result.state.residents.find((x) => x.id === seat.id)?.cell).toEqual(seat.cell);
  expect(wood(result.state)).toBe(wood(s) - 1);
});
it('clears seats when removed and allows wood-only evenings without fish', () => {
  const start = setup();
  const s = settleLife(
    toggleFire(
      {
        ...start,
        economy: {
          ...start.economy,
          storage: start.economy.storage.map((x) => ({
            ...x,
            slots: x.slots.filter((slot) => slot.resourceId !== 'fish'),
          })),
        },
      },
      'fire',
      'grill',
    ),
  );
  expect(wood(s)).toBe(wood(start) - 1);
  expect(s.campfires?.[0]?.mealDay).toBeUndefined();
  const removed = settleLife({
    ...s,
    construction: {
      ...s.construction,
      facilities: s.construction.facilities.filter((x) => x.id !== 'fire'),
    },
  });
  expect(removed.campfires).toHaveLength(0);
});

it('starts again on a new evening and never burns fish on its own', () => {
  const start = toggleFire(toggleFire(setup(), 'fire', 'on'), 'fire', 'grill');
  const cold = settleLife(start);
  expect(fish(cold)).toBe(2);
  expect(wood(cold)).toBe(wood(start));
  const night = settleLife(toggleFire(start, 'fire', 'on'));
  const next = settleLife({ ...night, time: { ...night.time, day: night.time.day + 1 } });
  expect(wood(next)).toBe(wood(start) - 2);
  expect(fish(next)).toBe(0);
});
