import { expect, it } from 'vitest';
import {
  advance,
  createPlay,
  requestOutputTransfer,
  setWorkerTarget,
  advanceWithProductionTrace,
  queryProductionSite,
  setLaborEligibility,
  storedQuantity,
  totalQuantity,
  checkLogisticsInvariants,
} from 'game-core';
import { recovery } from '../apps/web-game/src/dev/harness/seeds/fg09-hauls';
import { opening } from '../apps/web-game/src/dev/eleven-plan';
import { endResident } from '../packages/game-core/src/food/progress';

it.each(['mill', 'storage'])(
  'lets the sole survivor deposit the dropped plank at the nearest %s before filling the mill seat',
  (destination) => {
    let s = createPlay(recovery.createStage(), { playId: 'recovery-relief' });
    s = setWorkerTarget(requestOutputTransfer(s, 'mill-1'), 'mill-1', 1).state;
    const tick = () => {
      const result = advance(s, 100);
      if (!result.ok) throw Error(result.reason);
      s = result.state;
    };
    for (let i = 0; i < 400 && !s.production.carries.length; i++) tick();
    // R02 drops near the warehouse. At pickup the mill buffer is closer instead.
    if (destination === 'storage') {
      const carrierX = () => s.residents.find((r) => r.id === 'resident-1')!.cell.x;
      for (let i = 0; i < 400 && carrierX() < 9; i++) tick();
      expect(carrierX()).toBeGreaterThanOrEqual(9);
    }
    expect(s.production.carries[0]?.residentId).toBe('resident-1');
    s = endResident(s, 'resident-1', 'aging');
    expect(s.economy.recoveries[0]?.quantity).toBe(1);
    const assigned = () =>
      s.labor.facilities.find((f) => f.facilityId === 'mill-1')!.generalAssignedIds;
    let active = false;
    for (let i = 0; i < 400 && !assigned().length; i++) {
      tick();
      if (s.logistics.recoveryHauls.some((h) => h.residentId === 'resident-2')) {
        active = true;
        expect(assigned()).toEqual([]);
      }
      expect(totalQuantity(s, 'plank')).toBe(1);
    }
    expect(active).toBe(true);
    expect(s.economy.recoveries).toEqual([]);
    expect(s.logistics.carries).toEqual([]);
    if (destination === 'storage') expect(storedQuantity(s, 'plank')).toBe(1);
    else expect(s.production.outputBuffer.find((b) => b.facilityId === 'mill-1')?.quantity).toBe(1);
    expect(assigned()).toEqual(['resident-2']);
    expect(s.labor.queue).toEqual([]);
  },
);

it('reassigns an open seat immediately when relief is already eligible', () => {
  const s = endResident(opening('relief'), 'A', 'starvation');
  expect(s.labor.facilities.find((f) => f.facilityId === 'mill-1')?.generalAssignedIds).toEqual([
    'B',
  ]);
  expect(s.labor.queue).toEqual([]);
  expect(s.labor.eligibility.some((e) => e.residentId === 'A')).toBe(false);
});

it('SR-05-007 stops the deceased mill worker and resumes the reserved batch only after relief arrives', () => {
  let s = setLaborEligibility(opening('relief'), 'B', false).state;
  const site = 'mill-1';
  const assigned = () => s.labor.facilities.find((f) => f.facilityId === site)!.generalAssignedIds;
  const tick = () => {
    const { result, events } = advanceWithProductionTrace(s, 25);
    if (!result.ok) throw Error(result.reason);
    s = result.state;
    return events;
  };
  for (let i = 0; i < 500 && !queryProductionSite(s, site)?.progress; i++) tick();
  expect(assigned()).toEqual(['A']);
  expect(queryProductionSite(s, site)!.progress).toBeGreaterThan(0);
  const work = s.production.work,
    holds = s.economy.inboundReservations;
  expect(holds).toHaveLength(2);
  s = endResident(s, 'A', 'aging');
  expect(s.residents.map((r) => r.id)).toEqual(['B']);
  expect(s.food.deceased.some((r) => r.residentId === 'A')).toBe(true);
  expect(s.food.residents.some((r) => r.residentId === 'A')).toBe(false);
  expect(assigned()).toEqual([]);
  expect(s.labor.queue).toMatchObject([{ facilityId: site, seats: 1 }]);
  expect(
    [...(s.workplaceVisits ?? []), ...(s.commutes ?? []), ...(s.uniformReturns ?? [])].some(
      (v) => v.id === 'A',
    ),
  ).toBe(false);
  expect(endResident(s, 'A', 'aging')).toBe(s);
  for (let i = 0; i < 100; i++) {
    expect(tick()).toEqual([]);
    expect(s.production.work).toEqual(work);
    expect(s.economy.inboundReservations).toEqual(holds);
    expect(totalQuantity(s, 'wood')).toBe(1);
    expect(totalQuantity(s, 'plank')).toBe(0);
  }
  s = setLaborEligibility(s, 'B', true).state;
  expect(assigned()).toEqual(['B']);
  expect(s.labor.queue).toEqual([]);
  let commits = 0;
  for (let i = 0; i < 600; i++) {
    const events = tick();
    expect(checkLogisticsInvariants(s)).toEqual([]);
    if (events.some((e) => e.kind === 'commit')) {
      expect(s.workplaceVisits?.some((v) => v.id === 'B' && v.ready)).toBe(true);
      commits += events.filter((e) => e.kind === 'commit').length;
    }
  }
  expect(commits).toBe(1);
  expect(storedQuantity(s, 'plank')).toBe(2);
  expect(totalQuantity(s, 'wood')).toBe(0);
  expect(s.economy.inboundReservations).toEqual([]);
});
