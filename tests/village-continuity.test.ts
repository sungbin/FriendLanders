import { collectProduction } from '../packages/game-core/src/production/trace';
import { expect, it } from 'vitest';
import { checkLogisticsInvariants, storedQuantity, totalQuantity } from 'game-core';
import { prepareTen, nextTen, tenStats } from '../apps/web-game/src/dev/showcase-ten';
import { opening } from '../apps/web-game/src/dev/eleven-plan';
import { advanceWithProductionTrace } from 'game-core';

it('village ten keeps the first harvest and the six requested transfers settled across two nights', () => {
  let s = prepareTen();
  const openingIds = s.residents.map((r) => r.id).sort();
  const marks = [600, 720, 770, 840, 1020, 1260, 1380, 0];
  for (const day of [1, 2]) {
    for (const minute of marks) {
      const previous = totalQuantity(s, 'plank'),
        stock = storedQuantity(s, 'plank');
      const { result, events } = collectProduction(() => nextTen(s));
      s = result;
      const made = events
        .filter((e) => e.kind === 'commit' && e.resourceId === 'plank')
        .reduce((n, e) => n + e.quantity, 0);
      const deposits = events.filter((e) => e.kind === 'deposit' && e.resourceId === 'plank');
      expect(deposits.every((e) => e.destination === 'storage-1' && e.quantity === 1)).toBe(true);
      expect(storedQuantity(s, 'plank')).toBe(stock + deposits.length);
      if (day === 1 && minute === 600)
        expect(s.production.transferRequests).toEqual(Array(6).fill('mill-1'));
      if (day === 2) expect(s.production.transferRequests).toEqual([]);
      expect(totalQuantity(s, 'plank')).toBe(previous + made);
      expect(s.time).toMatchObject({ day: minute ? day : day + 1, minuteOfDay: minute });
      expect(checkLogisticsInvariants(s)).toEqual([]);
      expect(s.residents.map((r) => r.id).sort()).toEqual(openingIds);
      if (day === 1 && minute === 720) {
        expect(tenStats(s).grain).toBe(2);
        expect(s.agriculture.tasks.filter((t) => t.purpose === 'harvest')).toHaveLength(2);
      }
      if (minute === 0) {
        expect(s.agriculture.plots).toHaveLength(2);
        expect(s.agriculture.plots.every((p) => p.phase === 'empty')).toBe(true);
        expect(s.production.transferRequests).toEqual([]);
        if (day === 1) expect(storedQuantity(s, 'plank')).toBe(6);
        else {
          const local = s.production.outputBuffer.find((b) => b.facilityId === 'mill-1');
          expect(local?.quantity).toBe(4);
          expect(totalQuantity(s, 'plank')).toBe(12);
          expect(storedQuantity(s, 'plank')).toBe(12 - local!.quantity);
        }
        expect(s.economy.inboundReservations).toEqual([]);
      }
    }
  }
}, 30000);

it('village eleven never commits into fragmented storage through three shifts without a release', () => {
  let s = opening('blocked');
  const visits = new Set<number>();
  for (let i = 0; i < 5850; i++) {
    const { events, result } = advanceWithProductionTrace(s, 25);
    if (!result.ok) throw Error(result.reason);
    s = result.state;
    if (s.workplaceVisits?.some((v) => v.id === 'A' && v.ready)) visits.add(s.time.day);
    if (events.length) throw Error('Unexpected production ' + JSON.stringify(events));
    if (i % 25 === 0 || i === 5849) {
      expect(checkLogisticsInvariants(s)).toEqual([]);
      expect(totalQuantity(s, 'wood')).toBe(2);
      expect(totalQuantity(s, 'plank')).toBe(1);
      expect(s.economy.inboundReservations).toEqual([]);
      if (s.time.day > 1) expect(s.production.inputStock[0]?.quantity).toBe(1);
    }
  }
  expect([...visits]).toEqual([1, 2, 3]);
  expect(s.time).toMatchObject({ day: 3, minuteOfDay: 1095 });
}, 15000);
