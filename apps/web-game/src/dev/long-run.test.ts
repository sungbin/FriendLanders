import { it, expect } from 'vitest';
import { advance, createPlay, setSpeed, checkLogisticsInvariants } from 'game-core';
import { prepareTen, tenStage, advanceTen, tenStats } from './showcase-ten';
it('compares day 1, 7 and 30 across speed and partition changes', () => {
  const base = tenStage();
  const stage = {
    ...base,
    storageCatalog: base.storageCatalog.map((c) => ({ ...c, slotCapacityVolume: 5000 })),
    initialStorage: base.initialStorage.map((c) =>
      c.resourceId === 'food' ? { ...c, quantity: 4000 } : c,
    ),
  };
  const start = prepareTen(createPlay(stage, { playId: 'long' }));
  let a = advanceTen(start, 40000),
    b = advanceTen(setSpeed(start, 4).state, 10000);
  for (let d = 1; d <= 30; d++) {
    if (d > 1) {
      a = advance(a, 60000).state;
      for (let j = 0; j < 6; j++) b = advance(b, 2500).state;
    }
    if ([1, 7, 30].includes(d)) {
      console.info('day', d, a.residents.length, JSON.stringify(tenStats(a)));
      expect(a.time.day).toBe(d + 1);
      expect(a.residents.length).toBe(10);
      expect(checkLogisticsInvariants(a)).toEqual([]);
      expect(tenStats(b)).toEqual(tenStats(a));
      expect(b.residents).toEqual(a.residents);
      expect(b.food).toEqual(a.food);
      expect(b.economy).toEqual(a.economy);
      expect(b.logistics).toEqual(a.logistics);
    }
  }
}, 180000);
