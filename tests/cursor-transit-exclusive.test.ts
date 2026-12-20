import { describe, expect, it } from 'vitest';

import {
  advance,
  availableForNewSupply,
  carriedQuantity,
  createPlay,
  MVP_STAGE,
  remainingSourceQuantity,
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

function stage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'cursor-transit',
    world: ground(),
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 3 }],
    resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 8,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 3 }],
  };
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);
  if (!stepped.ok) throw new Error(stepped.reason);
  return stepped.state;
}

function snapshot(state: GameState) {
  return {
    source: remainingSourceQuantity(state, 'wood'),
    carry: carriedQuantity(state, 'wood'),
    stored: storedQuantity(state, 'wood'),
    total: totalQuantity(state, 'wood'),
    available: availableForNewSupply(state, 'wood'),
    reserved: state.economy.inboundReservations.reduce((sum, item) => sum + item.quantity, 0),
  };
}

describe('in-transit exclusive use', () => {
  it('keeps a carried unit out of source and destination stock until deposit', () => {
    const staffed = setWorkerTarget(createPlay(stage(), { playId: 'transit' }), 'gather-1', 1);
    if (!staffed.ok) throw new Error(staffed.reason);

    const before = snapshot(staffed.state);
    expect(before).toEqual({
      source: 3,
      carry: 0,
      stored: 0,
      total: 0,
      available: 0,
      reserved: 0,
    });

    let current = tick(staffed.state, 1);
    current = tick(current, 42);
    const carried = snapshot(current);
    expect(carried.carry).toBe(1);
    expect(carried.source).toBe(2);
    expect(carried.stored).toBe(0);
    expect(carried.available).toBe(0);
    expect(carried.total).toBe(1);
    expect(carried.source + carried.carry + carried.stored).toBe(3);
    expect(carried.reserved).toBeGreaterThan(0);

    const reservedDuringCarry = carried.reserved;
    let deposited = current;
    for (let step = 0; step < 80 && storedQuantity(deposited, 'wood') === 0; step += 1) {
      deposited = tick(deposited, 200);
      if (carriedQuantity(deposited, 'wood') > 0) {
        const moving = snapshot(deposited);
        expect(moving.stored).toBe(0);
        expect(moving.available).toBe(0);
        expect(moving.carry).toBe(1);
        expect(moving.reserved).toBe(reservedDuringCarry);
      }
    }

    const after = snapshot(deposited);
    expect(after.carry).toBe(0);
    expect(after.stored).toBe(1);
    expect(after.available).toBe(1);
    expect(after.total).toBe(1);
    expect(after.source).toBe(2);
    expect(after.available).toBe(after.stored);
  });
});
