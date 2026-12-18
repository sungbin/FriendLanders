import { startStorageTransfer } from '../logistics/advance-recovery';
import { checkLogisticsInvariants } from '../logistics/invariants';
import { describe, expect, it } from 'vitest';

import { harvestCrop, registerPlot, sowCrop } from '../agriculture/commands';
import { cancelTargets } from '../construction/cancel';
import { placeFacility } from '../construction/commands';
import { storedQuantity, totalQuantity } from '../economy/query';
import { endResident } from '../food/progress';
import { setWorkerTarget } from '../labor/commands';
import { remainingSourceQuantity } from '../logistics/query';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';

function ground(): WorldDefinition {
  return {
    width: 10,
    height: 10,
    cellSize: 1,
    terrain: Array.from({ length: 100 }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

function repeat(state: GameState, deltaMs: number, times: number): GameState {
  let current = state;

  for (let index = 0; index < times; index += 1) {
    current = tick(current, deltaMs);
  }

  return current;
}

function gatherStage(extra: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'transport-gather',
    world: ground(),
    initialMinuteOfDay: 8 * 60,
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-near', kind: 'storage', anchor: { x: 2, y: 2 }, rotation: 0 },
      { id: 'storage-far', kind: 'storage', anchor: { x: 9, y: 9 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 1, y: 1 }],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 2,
        slotCapacityVolume: 8,
        allowedResourceIds: ['wood', 'food'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 0, y: 1, kind: 'timber', resourceId: 'wood', quantity: 3 }],
    lifeWanderRadius: 0,
    ...extra,
  };
}

function storedAt(state: GameState, facilityId: string, resourceId: string): number {
  const facility = state.economy.storage.find((item) => item.facilityId === facilityId);

  if (facility === undefined) {
    return 0;
  }

  return facility.slots.reduce(
    (sum, slot) => (slot.resourceId === resourceId ? sum + slot.quantity : sum),
    0,
  );
}

function staffed(extra: Partial<StageDefinition> = {}): GameState {
  return accepted(
    setWorkerTarget(createPlay(gatherStage(extra), { playId: 'play-1' }), 'gather-1', 1),
  );
}

describe('common transport', () => {
  function relocation() {
    const state = createPlay(
      gatherStage({
        initialStorage: [
          {
            facilityId: 'storage-near',
            slotId: 'storage-near:slot-1',
            resourceId: 'wood',
            quantity: 1,
          },
        ],
        residents: [{ id: 'resident-1', x: 0, y: 7 }],
      }),
      { playId: 'transfer' },
    );
    const started = startStorageTransfer(state, 'resident-1', 'storage-near', 'wood');
    if (!started) throw Error('transfer rejected');
    return started;
  }
  it('reserves a different storage, walks both legs and delivers exactly once', () => {
    const state = relocation();
    expect(storedAt(state, 'storage-near', 'wood')).toBe(1);
    expect(state.behavior?.activeUnits[0]).toMatchObject({
      kind: 'wu-13',
      jobId: 'transfer',
      phase: 'to-source',
    });
    expect(startStorageTransfer(state, 'resident-1', 'storage-near', 'wood')).toBeNull();
    let current = state;
    let carried = false;
    for (let i = 0; i < 200 && storedAt(current, 'storage-far', 'wood') === 0; i++) {
      current = tick(current, 100);
      expect(checkLogisticsInvariants(current)).toEqual([]);
      expect(totalQuantity(current, 'wood')).toBe(1);
      if (current.logistics.carries.length) {
        carried = true;
        expect(storedQuantity(current, 'wood')).toBe(0);
      }
    }
    expect(carried).toBe(true);
    expect(storedAt(current, 'storage-far', 'wood')).toBe(1);
    expect(current.logistics.hauls).toHaveLength(0);
    expect(current.behavior?.activeUnits).toHaveLength(0);
    expect(storedAt(tick(state, 20000), 'storage-far', 'wood')).toBe(1);
  });
  it('releases the source claim without withdrawing when the destination is gone before pickup', () => {
    const state = relocation();
    expect(state.behavior?.activeUnits[0]?.reservationIds).toHaveLength(1);
    const removed = tick(
      {
        ...state,
        construction: {
          ...state.construction,
          facilities: state.construction.facilities.filter((f) => f.id !== 'storage-far'),
        },
      },
      8000,
    );
    expect(storedAt(removed, 'storage-near', 'wood')).toBe(1);
    expect(removed.economy.inboundReservations).toHaveLength(0);
    expect(removed.logistics.recoveryHauls).toHaveLength(0);
    expect(removed.economy.recoveries).toHaveLength(0);
  });
  it('preserves a transfer load when the only other storage disappears', () => {
    let current = relocation();
    for (let i = 0; i < 120 && !current.logistics.carries.length; i++) current = tick(current, 100);
    expect(current.logistics.carries).toHaveLength(1);
    const lost = tick(
      {
        ...current,
        construction: {
          ...current.construction,
          facilities: current.construction.facilities.filter((f) => f.id !== 'storage-far'),
        },
      },
      1,
    );
    expect(totalQuantity(lost, 'wood')).toBe(1);
    expect(lost.economy.recoveries).toHaveLength(1);
    expect(lost.logistics.carries).toHaveLength(0);
    expect(checkLogisticsInvariants(lost)).toEqual([]);
  });

  it('acquires a gather load once and keeps it in one place until deposit', () => {
    let current = staffed();
    let sawCarry = false;

    for (let index = 0; index < 80 && storedQuantity(current, 'wood') === 0; index += 1) {
      current = tick(current, 200);
      const carry = current.logistics.carries.find((item) => item.residentId === 'resident-1');

      if (carry !== undefined) {
        sawCarry = true;
        expect(carry.quantity).toBe(1);
        expect(remainingSourceQuantity(current, 'wood')).toBe(2);
        expect(
          current.behavior?.activeUnits.some(
            (unit) => unit.kind === 'wu-13' && unit.jobId === 'gather',
          ),
        ).toBe(true);
        expect(current.behavior?.workUnitResidentIds).toContain('resident-1');
      }
    }

    expect(sawCarry).toBe(true);
    expect(storedQuantity(current, 'wood')).toBe(1);
    expect(remainingSourceQuantity(current, 'wood')).toBe(2);
    expect(storedQuantity(current, 'wood') + remainingSourceQuantity(current, 'wood')).toBe(3);
    expect(current.behavior?.activeUnits.filter((unit) => unit.jobId === 'gather')).toEqual([]);
  });

  it('delivers to the nearer eligible storage', () => {
    let current = staffed();

    for (let index = 0; index < 80 && storedQuantity(current, 'wood') === 0; index += 1) {
      current = tick(current, 200);
    }

    const near = storedAt(current, 'storage-near', 'wood');
    const far = storedAt(current, 'storage-far', 'wood');
    expect(near).toBe(1);
    expect(far).toBe(0);
  });

  it('does not take a new load when every storage is full', () => {
    const current = repeat(
      staffed({
        storageCatalog: [
          {
            facilityKind: 'storage',
            slotCount: 1,
            slotCapacityVolume: 1,
            allowedResourceIds: ['wood'],
          },
        ],
        initialStorage: [
          {
            facilityId: 'storage-near',
            slotId: 'storage-near:slot-1',
            resourceId: 'wood',
            quantity: 1,
          },
          {
            facilityId: 'storage-far',
            slotId: 'storage-far:slot-1',
            resourceId: 'wood',
            quantity: 1,
          },
        ],
      }),
      500,
      16,
    );

    expect(remainingSourceQuantity(current, 'wood')).toBe(3);
    expect(current.logistics.carries).toEqual([]);
    expect(storedQuantity(current, 'wood')).toBe(2);
  });

  it('moves a carried load to recovery when its storage disappears', () => {
    let current = staffed();

    for (
      let index = 0;
      index < 80 && !current.logistics.carries.some((carry) => carry.quantity > 0);
      index += 1
    ) {
      current = tick(current, 200);
    }

    const carried = current.logistics.carries[0]?.quantity ?? 0;
    expect(carried).toBe(1);
    const lost = {
      ...current,
      construction: {
        ...current.construction,
        facilities: current.construction.facilities.filter(
          (facility) => facility.kind !== 'storage',
        ),
      },
      economy: { ...current.economy, storage: [] },
    };
    const next = tick(lost, 200);
    expect(next.economy.recoveries.reduce((sum, goods) => sum + goods.quantity, 0)).toBe(carried);
    expect(next.logistics.carries).toEqual([]);
    expect(next.logistics.activities).toEqual([]);
    expect(remainingSourceQuantity(next, 'wood') + totalQuantity(next, 'wood')).toBe(3);
    expect(next.behavior?.activeUnits.filter((unit) => unit.residentId === 'resident-1')).toEqual(
      [],
    );
  });

  it('returns a carried load and clears the haul when the resident dies', () => {
    let current = staffed();

    for (
      let index = 0;
      index < 80 && !current.logistics.carries.some((carry) => carry.quantity > 0);
      index += 1
    ) {
      current = tick(current, 200);
    }

    const carried = current.logistics.carries[0]?.quantity ?? 0;
    const died = endResident(current, 'resident-1', 'aging');
    expect(died.economy.recoveries.reduce((sum, goods) => sum + goods.quantity, 0)).toBe(carried);
    expect(died.logistics.carries).toEqual([]);
    expect(died.logistics.activities).toEqual([]);
    expect(died.behavior?.activeUnits ?? []).toEqual([]);
    expect(died.behavior?.workUnitResidentIds ?? []).toEqual([]);
    expect(remainingSourceQuantity(died, 'wood') + carried).toBe(3);
  });

  it('AC-05 AC-20 finishes a construction material haul before eating and keeps the meal after cancellation', () => {
    const started = accepted(
      setWorkerTarget(
        createPlay(
          {
            ...MVP_STAGE,
            stageId: 'transport-build',
            world: ground(),
            initialMinuteOfDay: 12 * 60,
            facilityCatalog: [
              { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
              { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
              { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
            ],
            initialFacilities: [
              { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
              { id: 'storage-1', kind: 'storage', anchor: { x: 2, y: 1 }, rotation: 0 },
            ],
            residents: [{ id: 'resident-1', x: 1, y: 1 }],
            resourceCatalog: [
              { id: 'wood', unitVolume: 1 },
              { id: 'food', unitVolume: 1 },
            ],
            storageCatalog: [
              {
                facilityKind: 'storage',
                slotCount: 2,
                slotCapacityVolume: 8,
                allowedResourceIds: ['wood', 'food'],
              },
            ],
            initialStorage: [
              {
                facilityId: 'storage-1',
                slotId: 'storage-1:slot-1',
                resourceId: 'wood',
                quantity: 1,
              },
              {
                facilityId: 'storage-1',
                slotId: 'storage-1:slot-2',
                resourceId: 'food',
                quantity: 2,
              },
            ],
            laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 1 }],
            initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
            constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 1 }],
            foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
            mealQuantity: 1,
            lifeWanderRadius: 0,
          },
          { playId: 'build' },
        ),
        'workshop-1',
        1,
      ),
    );
    let current = accepted(
      placeFacility(started, { kind: 'test-build', anchor: { x: 4, y: 1 }, rotation: 0 }),
    );
    let sawCarry = false;

    for (let index = 0; index < 40 && !sawCarry; index += 1) {
      current = tick(current, 300);
      if (current.constructionProgress.carries.length > 0) {
        sawCarry = true;
        current = {
          ...current,
          food: {
            ...current.food,
            residents: current.food.residents.map((r) => ({ ...r, hungryAt: 0 })),
          },
        };
      }
    }

    expect(sawCarry).toBe(true);
    expect(current.behavior?.activeUnits.some((unit) => unit.kind === 'wu-05')).toBe(true);
    for (let i = 0; i < 250 && !current.food.tasks.length; i++) current = tick(current, 42);
    expect(current.food.tasks).toHaveLength(1);
    expect(current.constructionProgress.carries).toHaveLength(0);
    expect(current.constructionProgress.siteStock[0]?.quantity).toBe(1);
    const order = current.construction.orders[0]!;
    const cancelled = cancelTargets(current, [
      { type: 'order', id: order.id, x: order.anchor.x, y: order.anchor.y },
    ])!;
    expect(cancelled.food.tasks).toEqual(current.food.tasks);
    const later = tick(cancelled, 6000);
    expect(later.construction.facilities.some((f) => f.id === order.id)).toBe(false);
    expect(storedQuantity(later, 'food')).toBeLessThan(storedQuantity(current, 'food'));
    current = repeat(current, 300, 20);
    expect(current.constructionProgress.carries).toEqual([]);
    expect(current.economy.recoveries.filter((goods) => goods.resourceId === 'wood')).toEqual([]);
    expect(current.construction.facilities.some((facility) => facility.kind === 'test-build')).toBe(
      true,
    );
  });

  it('finishes a harvest haul that is already moving after 17:00', () => {
    const started = createPlay(
      {
        ...MVP_STAGE,
        stageId: 'transport-harvest',
        world: ground(),
        initialMinuteOfDay: 8 * 60,
        facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
        initialFacilities: [
          { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 1 }, rotation: 0 },
        ],
        residents: [{ id: 'resident-1', x: 2, y: 2 }],
        resourceCatalog: [{ id: 'food', unitVolume: 1 }],
        storageCatalog: [
          {
            facilityKind: 'storage',
            slotCount: 2,
            slotCapacityVolume: 8,
            allowedResourceIds: ['food'],
          },
        ],
        initialStorage: [],
        laborCatalog: [],
        initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
        cropCatalog: [
          { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 },
        ],
        lifeWanderRadius: 0,
      },
      { playId: 'harvest' },
    );
    const registered = accepted(registerPlot(started, { plotId: 'plot-1', x: 2, y: 3 }));
    const reserved = accepted(sowCrop(registered, { plotId: 'plot-1', cropId: 'grain' }));
    let current = tick(reserved, 1);

    for (
      let index = 0;
      index < 40 && current.agriculture.plots[0]?.phase !== 'mature';
      index += 1
    ) {
      current = tick(current, 200);
    }

    current = accepted(harvestCrop(current, 'plot-1'));
    let sawCarry = false;

    for (let index = 0; index < 40 && !sawCarry; index += 1) {
      current = tick(current, 200);
      if (current.agriculture.carries.length > 0) {
        sawCarry = true;
      }
    }

    expect(sawCarry).toBe(true);
    const before = totalQuantity(current, 'food');
    current = {
      ...current,
      time: { ...current.time, minuteOfDay: 17 * 60 },
    };
    current = repeat(current, 400, 20);
    expect(current.agriculture.carries).toEqual([]);
    expect(storedQuantity(current, 'food')).toBe(before);
    expect(current.time.minuteOfDay).toBeGreaterThanOrEqual(17 * 60);
  });
});
