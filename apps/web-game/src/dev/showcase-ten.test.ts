import { expect, it } from 'vitest';
import { checkLogisticsInvariants, realMillisecondsUntil, setSpeed } from 'game-core';
import { tenCase, prepareTen, nextTen, advanceTen, tenStats } from './showcase-ten';
it('runs six workplaces from opening to midnight', () => {
  let s = prepareTen();
  const days = [];
  for (let i = 0; i < 8; i++) {
    s = nextTen(s);
    days.push({ ...tenStats(s), day: s.time.day, minute: s.time.minuteOfDay });
    expect(checkLogisticsInvariants(s)).toEqual([]);
  }
  expect(days[0]).toMatchObject({ day: 1, minute: 600, pots: ['growing', 'growing'] });
  expect(days[0]!.units.length).toBeGreaterThan(0);
  expect(days[1]).toMatchObject({ day: 1, minute: 720, grain: 2, pots: ['ready', 'ready'] });
  expect(days[2]).toMatchObject({ day: 1, minute: 770, carried: 1 });
  expect(days[2]!.pots.filter((phase) => phase === 'ready')).toHaveLength(1);
  expect(days[3]).toMatchObject({ day: 1, minute: 840, trees: 1, carried: 1 });
  expect(days[4]).toMatchObject({ day: 1, minute: 1020, sites: 0, roads: 1, trees: 2, stone: 8 });
  expect(days[4]!.units.length).toBeGreaterThan(0);
  expect(days[5]).toMatchObject({ day: 1, minute: 1260, plank: 6, units: [] });
  expect(days[6]).toMatchObject({ day: 1, minute: 1380 });
  expect(days[6]!.sleep).toBeLessThan(10);
  expect(s.time).toMatchObject({ day: 2, minuteOfDay: 0 });
  expect(days[7]).toMatchObject({ sleep: 10, grain: 0 });
  expect(s.life.residents.filter((resident) => resident.kind === 'indoor-sleep')).toHaveLength(10);
});
it('sows both fields before the meal and delivers the requested mill stock', () => {
  const opening = prepareTen();
  const ten = nextTen(opening);
  expect(
    ten.agriculture.tasks.some((t) => t.purpose === 'sow' && t.residentId === 'farmer-m'),
  ).toBe(true);
  expect(ten.production.transferRequests).toEqual(Array(6).fill('mill-1'));
  const beforeMeal = advanceTen(opening, 7500);
  expect(beforeMeal.time.minuteOfDay).toBe(660);
  expect(beforeMeal.agriculture.plots.map((p) => p.phase)).toEqual(['growing', 'growing']);
  const noon = nextTen(ten);
  for (const plot of noon.agriculture.plots) {
    expect(plot.sownAt).not.toBeNull();
    expect(noon.time.minuteOfDay - plot.sownAt!).toBeGreaterThanOrEqual(60);
    expect(noon.agriculture.tasks).toContainEqual(
      expect.objectContaining({ plotId: plot.id, purpose: 'harvest' }),
    );
  }
  const evening = advanceTen(opening, realMillisecondsUntil(opening, 1, 1260)!);
  expect(evening.production.transferRequests).toEqual([]);
  expect(evening.production.outputBuffer).toEqual([]);
  expect(evening.agriculture.plots.map((p) => p.phase)).toEqual(['empty', 'empty']);
});
it('AC-25 preserves day outcomes across frame sizes and speeds', () => {
  const s = prepareTen();
  const a = advanceTen(s, 40000);
  let b = setSpeed(s, 4).state;
  for (let i = 0; i < 200; i++) b = advanceTen(b, 50);
  expect(a.time).toMatchObject({ day: 2, minuteOfDay: 0 });
  expect(b.time.minuteOfDay).toBe(a.time.minuteOfDay);
  expect(b.economy).toEqual(a.economy);
  expect(b.logistics).toEqual(a.logistics);
  expect(b.food).toEqual(a.food);
  expect(tenStats(b)).toEqual(tenStats(a));
  expect(b.residents.map((r) => r.cell)).toEqual(a.residents.map((r) => r.cell));
}, 30000);
it('AC-07 AC-18 AC-27 AC-35 keeps failures observable in the three alternate scenes', () => {
  const full = tenCase('full');
  expect(full.logistics.sources.find((t) => t.kind === 'rock')?.quantity).toBe(8);
  expect(full.economy.inboundReservations).toHaveLength(0);
  expect(
    tenStats(full).wood + tenStats(full).plank + tenStats(full).food + tenStats(full).stone,
  ).toBe(160);
  const fullLater = nextTen(full);
  expect(fullLater.logistics.sources.find((t) => t.kind === 'rock')?.quantity).toBe(8);
  expect(fullLater.economy.inboundReservations).toHaveLength(0);
  expect(
    tenStats(fullLater).wood +
      tenStats(fullLater).plank +
      tenStats(fullLater).food +
      tenStats(fullLater).stone,
  ).toBe(160);
  const cancelled = tenCase('cancel');
  expect(cancelled.constructionProgress.carries).toHaveLength(0);
  expect(cancelled.economy.recoveries).toHaveLength(1);
  expect(tenStats(cancelled).wood).toBe(11);
  const stored = nextTen(cancelled);
  expect(stored.economy.recoveries).toHaveLength(0);
  expect(tenStats(stored).wood).toBe(12);
  const midnight = nextTen(nextTen(tenCase('night')));
  expect(midnight.time).toMatchObject({ day: 2, minuteOfDay: 0 });
  expect(midnight.life.residents.filter((r) => r.kind === 'return')).toHaveLength(8);
  expect(midnight.life.residents.filter((r) => r.kind === 'outdoor-sleep')).toHaveLength(2);
});
