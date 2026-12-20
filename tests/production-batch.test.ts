import { detachProductionDestination } from '../packages/game-core/src/production/batch';
import { it, expect } from 'vitest';
import {
  advance,
  advanceWithProductionTrace,
  cancelProduction,
  checkLogisticsInvariants,
  createPlay,
  pause,
  resume,
  setWorkerTarget,
  reassignHaulWorker,
  totalQuantity,
  storedQuantity,
  consumeStored,
  type GameState,
  type StageDefinition,
} from 'game-core';
import { cycle } from '../apps/web-game/src/dev/harness/seeds/fg07-production';

const wood = {
  facilityId: 'storage-1',
  slotId: 'storage-1:slot-1',
  resourceId: 'wood',
  quantity: 1,
};
function fixture(batch = 2, capacity = 1, changes: Partial<StageDefinition> = {}) {
  const stage = cycle.createStage();
  const spec: StageDefinition = {
    ...stage,
    initialFacilities: stage.initialFacilities.map((f) => ({ ...f, rotation: 0 as const })),
    initialStorage: [wood],
    productionCatalog: [
      {
        ...stage.productionCatalog[0]!,
        outputCapacity: capacity,
        outputs: [{ resourceId: 'plank', quantity: batch }],
      },
    ],
    ...changes,
  };
  return cycle.setup(createPlay(spec, { playId: 'batch' }));
}
function ok(r: { ok: boolean; state: GameState }) {
  expect(r.ok).toBe(true);
  expect(checkLogisticsInvariants(r.state)).toEqual([]);
  return r.state;
}
function until(s: GameState, pred: (state: GameState) => boolean) {
  for (let n = 0; n < 650 && !pred(s); n++) s = ok(advance(s, 50));
  expect(pred(s)).toBe(true);
  return s;
}
const active = (s: GameState) => s.production.work.length === 1;
const loaded = (s: GameState) => s.production.carries.some((c) => c.direction === 'output');
it('reserves the whole batch at one warehouse before consuming wood and delivers one unit per trip', () => {
  const s = until(fixture(), active);
  const ids = s.economy.inboundReservations.map((h) => h.haulTaskId);
  expect(new Set(ids).size).toBe(2);
  expect(s.production.work[0]?.trips).toEqual(ids);
  expect(totalQuantity(s, 'wood')).toBe(1);
  const moving = until(s, loaded);
  expect(moving.production.outputBuffer).toEqual([]);
  expect(totalQuantity(moving, 'plank')).toBe(2);
  expect(totalQuantity(moving, 'wood')).toBe(0);
  const first = until(moving, (x) => storedQuantity(x, 'plank') === 1);
  expect(first.economy.inboundReservations.map((h) => h.haulTaskId)).toEqual(ids.slice(1));
  expect(totalQuantity(first, 'plank')).toBe(2);
  const end = until(first, (x) => storedQuantity(x, 'plank') === 2);
  expect(end.economy.inboundReservations).toEqual([]);
  expect(end.production.tasks).toEqual([]);
});
it('retains local stock until full then deposits external batches before restarting', () => {
  const stage = cycle.createStage();
  const { events, result } = advanceWithProductionTrace(
    fixture(1, 3, {
      initialStorage: [{ ...wood, quantity: 5 }],
      storageCatalog: stage.storageCatalog.map((d) => ({ ...d, slotCapacityVolume: 6 })),
    }),
    60000,
  );
  const end = ok(result);
  expect(events.map((e) => e.kind)).toEqual([
    'start',
    'commit',
    'start',
    'commit',
    'start',
    'commit',
    'reserved',
    'start',
    'commit',
    'pickup',
    'deposit',
    'reserved',
    'start',
    'commit',
    'pickup',
    'deposit',
  ]);
  expect(cycle.sample(end)).toMatchObject({ buffer: 3, storedPlank: 2, wood: 0, plank: 5 });
});
it('uses a closer compatible mill and never forwards its stock without demand', () => {
  const stage = cycle.createStage();
  const facilities = stage.initialFacilities.map((f) => ({ ...f, rotation: 0 as const }));
  const s = fixture(1, 1, {
    initialFacilities: [
      ...facilities,
      { id: 'mill-2', kind: 'mill', anchor: { x: 3, y: 3 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 3, y: 2 }],
    initialOutputBuffer: [{ facilityId: 'mill-1', resourceId: 'plank', quantity: 1 }],
  });
  const end = ok(advance(s, 30000));
  expect(end.production.outputBuffer.map((b) => b.facilityId).sort()).toEqual(['mill-1', 'mill-2']);
  expect(storedQuantity(end, 'plank')).toBe(0);
  expect(totalQuantity(end, 'plank')).toBe(2);
});
it('waits when no single destination fits and retries after capacity returns', () => {
  const stage = cycle.createStage();
  const facilities = stage.initialFacilities.map((f) => ({ ...f, rotation: 0 as const }));
  const s = fixture(2, 1, {
    initialFacilities: [
      ...facilities,
      { id: 'storage-2', kind: 'storage', anchor: { x: 8, y: 3 }, rotation: 0 },
    ],
    storageCatalog: stage.storageCatalog.map((d) => ({ ...d, slotCapacityVolume: 1 })),
    initialStorage: [
      wood,
      { ...wood, facilityId: 'storage-2', slotId: 'storage-2:slot-1' },
      { ...wood, slotId: 'storage-1:slot-2' },
    ],
  });
  const waiting = ok(advance(s, 16000));
  expect(cycle.sample(waiting)).toMatchObject({ input: 1, work: 0, plank: 0, wood: 3 });
  expect(waiting.economy.inboundReservations).toEqual([]);
  const occupied = waiting.economy.storage
    .find((st) => st.facilityId === 'storage-1')!
    .slots.find((slot) => slot.quantity === 1)!;
  const opened = ok(consumeStored(waiting, { ...wood, slotId: occupied.id }));
  const start = until(opened, active);
  expect(start.economy.inboundReservations.map((h) => h.destinationFacilityId)).toEqual([
    'storage-1',
    'storage-1',
  ]);
  const delivered = until(start, (x) => storedQuantity(x, 'plank') === 2);
  expect(totalQuantity(delivered, 'plank')).toBe(2);
});
it('preserves input and reservations through pause and staffing changes until completion', () => {
  const s = until(fixture(), active);
  const stopped = ok(advance(ok(pause(s)), 60000));
  expect(stopped.production).toEqual(s.production);
  const vacant = ok(advance(ok(setWorkerTarget(ok(resume(stopped)), 'mill-1', 0)), 2000));
  expect(vacant.production.work).toEqual(s.production.work);
  expect(vacant.economy.inboundReservations).toEqual(s.economy.inboundReservations);
  expect(totalQuantity(vacant, 'wood')).toBe(1);
  const staffed = ok(setWorkerTarget(vacant, 'mill-1', 1));
  expect(storedQuantity(ok(advance(staffed, 30000)), 'plank')).toBe(2);
});
it('recovers unfinished inputs exactly once and releases local and external holds on cancellation', () => {
  for (const n of [1, 2]) {
    const s = until(fixture(n), active);
    const end = cancelProduction(s, 'mill-1');
    expect(end.production.inputStock).toEqual([]);
    expect(end.production.work).toEqual([]);
    expect(end.economy.inboundReservations).toEqual([]);
    expect(end.economy.recoveries).toMatchObject([{ resourceId: 'wood', quantity: 1 }]);
    expect(totalQuantity(end, 'wood')).toBe(1);
    expect(totalQuantity(end, 'plank')).toBe(0);
    expect(cancelProduction(end, 'mill-1')).toBe(end);
  }
});
it('keeps the assigned load and recovers only the unsent remainder when cancelling mid-trip', () => {
  const s = until(fixture(), loaded);
  const end = cancelProduction(s, 'mill-1');
  expect(end.economy.recoveries).toMatchObject([{ resourceId: 'plank', quantity: 1 }]);
  expect(end.economy.inboundReservations).toHaveLength(1);
  expect(totalQuantity(end, 'plank')).toBe(2);
  expect(
    storedQuantity(
      until(end, (x) => !loaded(x)),
      'plank',
    ),
  ).toBe(1);
});
it('hands off an external trip without duplicating the rest of the batch', () => {
  const s = until(
    fixture(2, 1, {
      residents: [
        { id: 'resident-1', x: 3, y: 3 },
        { id: 'resident-2', x: 4, y: 3 },
      ],
      initialLaborEligibility: [
        { residentId: 'resident-1', eligible: true },
        { residentId: 'resident-2', eligible: true },
      ],
    }),
    loaded,
  );
  const task = s.production.tasks.find((t) => t.phase === 'to-storage')!;
  const moved = ok(
    reassignHaulWorker(s, task.id, task.residentId === 'resident-1' ? 'resident-2' : 'resident-1'),
  );
  expect(moved.economy.inboundReservations).toEqual(s.economy.inboundReservations);
  expect(totalQuantity(moved, 'plank')).toBe(2);
  expect(storedQuantity(ok(advance(moved, 30000)), 'plank')).toBe(2);
});
it('draws production inputs directly from another workshop without warehouse forwarding', () => {
  const stage = cycle.createStage();
  const s = fixture(1, 3, {
    initialStorage: [],
    initialOutputBuffer: [{ facilityId: 'source', resourceId: 'wood', quantity: 1 }],
    facilityCatalog: [
      ...stage.facilityCatalog,
      {
        kind: 'woodshop',
        width: 1,
        depth: 1,
        rotationAllowed: false,
        outputStore: { resourceId: 'wood', capacity: 3 },
      },
    ],
    initialFacilities: [
      ...stage.initialFacilities.map((f) => ({ ...f, rotation: 0 as const })),
      { id: 'source', kind: 'woodshop', anchor: { x: 7, y: 3 }, rotation: 0 },
    ],
  });
  const moving = until(s, (x) => x.production.carries.some((c) => c.direction === 'input'));
  expect(storedQuantity(moving, 'wood')).toBe(0);
  expect(totalQuantity(moving, 'wood')).toBe(1);
  const end = ok(advance(moving, 25000));
  expect(cycle.sample(end)).toMatchObject({ buffer: 1, plank: 1, wood: 0, storedPlank: 0 });
});
it('protects partial local stock when the remaining room cannot fit the whole batch', () => {
  const s = fixture(2, 2, {
    initialOutputBuffer: [{ facilityId: 'mill-1', resourceId: 'plank', quantity: 1 }],
  });
  const start = until(s, active);
  expect(start.economy.inboundReservations.map((h) => h.destinationFacilityId)).toEqual([
    'storage-1',
    'storage-1',
  ]);
  const end = ok(advance(start, 30000));
  expect(cycle.sample(end)).toMatchObject({ plank: 3, buffer: 1, storedPlank: 2 });
});
it('freezes the remaining work and the batch holds outside working hours', () => {
  const s = until(fixture(), active);
  const rest = { ...s, stage: { ...s.stage, workEndMinute: s.time.minuteOfDay } };
  const after = ok(advance(rest, 5000));
  expect(after.production.work).toEqual(s.production.work);
  expect(after.economy.inboundReservations).toEqual(s.economy.inboundReservations);
  expect(totalQuantity(after, 'wood')).toBe(1);
  const back = { ...after, stage: s.stage };
  expect(storedQuantity(ok(advance(back, 30000)), 'plank')).toBe(2);
});
it('cancels every trip to a demolished destination without losing uncollected output', () => {
  const s = until(fixture(), loaded);
  const detached = detachProductionDestination(s, 'storage-1');
  expect(detached.economy.inboundReservations).toEqual([]);
  expect(detached.production.tasks).toEqual([]);
  expect(detached.economy.recoveries.reduce((n, g) => n + g.quantity, 0)).toBe(2);
  expect(totalQuantity(detached, 'plank')).toBe(2);
  expect(checkLogisticsInvariants(detached)).toEqual([]);
});
it('withdraws an unfinished input load to recovery when production is cancelled', () => {
  const s = until(fixture(), (x) => x.production.carries.some((c) => c.direction === 'input'));
  const after = cancelProduction(s, 'mill-1');
  expect(after.economy.recoveries).toMatchObject([{ resourceId: 'wood', quantity: 1 }]);
  expect(after.production.carries).toEqual([]);
  expect(after.production.tasks).toEqual([]);
  expect(totalQuantity(after, 'wood')).toBe(1);
});

it('uses the mill shift independently of stage working hours', () => {
  const s = until(fixture(), active);
  const minute = s.time.minuteOfDay;
  const job = (start: number, end: number) =>
    s.stage.laborCatalog.map((j) =>
      j.facilityKind === 'mill' ? { ...j, shift: { start, end } } : j,
    );
  const rest = { ...s, stage: { ...s.stage, laborCatalog: job(minute + 100, minute + 200) } };
  const held = ok(advance(rest, 1000));
  expect(held.production.work).toEqual(s.production.work);
  expect(held.economy.inboundReservations).toEqual(s.economy.inboundReservations);
  const extended = {
    ...held,
    stage: { ...held.stage, workStartMinute: 0, workEndMinute: 0, laborCatalog: job(0, 1439) },
  };
  expect(ok(advance(extended, 1000)).production.work).not.toEqual(s.production.work);
});
