import { describe, expect, it } from 'vitest';

import {
  advance,
  consumeStored,
  createPlay,
  MVP_STAGE,
  queryFacilityLabor,
  setWorkerTarget,
  storedQuantity,
  totalQuantity,
} from 'game-core';
import type { GameState, StageDefinition } from '../packages/game-core/src/time/types';
import type { WorldDefinition } from '../packages/game-core/src/world/types';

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

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);
  if (!stepped.ok) throw new Error(stepped.reason);
  return stepped.state;
}

function until(state: GameState, reached: (current: GameState) => boolean, limit = 800): GameState {
  let current = state;
  for (let step = 0; step < limit; step += 1) {
    if (reached(current)) return current;
    current = tick(current, 50);
  }
  throw new Error('Transition not reached at minute ' + current.time.minuteOfDay);
}

function millStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    initialMinuteOfDay: 480,
    stageId: 'cursor-resource-conserve',
    world: ground(),
    facilityCatalog: [
      { kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'mill-1', kind: 'test-mill', anchor: { x: 4, y: 6 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 5 }],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'plank', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 2,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood', 'plank'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 2 },
    ],
    laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    productionCatalog: [
      {
        facilityKind: 'test-mill',
        jobId: 'dev-saw',
        inputs: [{ resourceId: 'wood', quantity: 1 }],
        outputs: [{ resourceId: 'plank', quantity: 1 }],
        outputCapacity: 1,
      },
    ],
  };
}

describe('resource quantity conservation', () => {
  it('hauls warehouse wood into the mill, consumes it once, and stores one plank', () => {
    const start = createPlay(millStage(), { playId: 'conserve' });
    expect(storedQuantity(start, 'wood')).toBe(2);
    expect(totalQuantity(start, 'wood')).toBe(2);
    const staffed = setWorkerTarget(start, 'mill-1', 1);
    if (!staffed.ok) throw new Error(staffed.reason);
    expect(queryFacilityLabor(staffed.state, 'mill-1')?.generalAssignedIds).toEqual(['resident-1']);

    const carrying = until(
      staffed.state,
      (state) =>
        state.production.carries.some((carry) => carry.resourceId === 'wood') ||
        (state.production.inputStock[0]?.quantity ?? 0) === 1,
    );
    expect(totalQuantity(carrying, 'wood') + totalQuantity(carrying, 'plank')).toBe(2);

    const produced = until(carrying, (state) => totalQuantity(state, 'plank') === 1);
    expect(totalQuantity(produced, 'plank')).toBe(1);
    expect(totalQuantity(produced, 'wood')).toBe(1);
    expect(totalQuantity(produced, 'wood') + totalQuantity(produced, 'plank')).toBe(2);
    expect(produced.production.carries.filter((carry) => carry.resourceId === 'wood')).toEqual([]);

    const plankSlot = produced.economy.storage
      .flatMap((facility) => facility.slots)
      .find((slot) => slot.resourceId === 'plank' && slot.quantity > 0);
    if (plankSlot !== undefined) {
      const consumed = consumeStored(produced, {
        facilityId: 'storage-1',
        slotId: plankSlot.slotId,
        resourceId: 'plank',
        quantity: 1,
      });
      if (!consumed.ok) throw new Error(consumed.reason);
      expect(totalQuantity(consumed.state, 'plank')).toBe(0);
    } else {
      expect(produced.production.outputBuffer.some((stock) => stock.resourceId === 'plank')).toBe(
        true,
      );
    }
  });
});
