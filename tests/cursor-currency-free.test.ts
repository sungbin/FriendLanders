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

const CURRENCY_KEYS = ['currency', 'money', 'coin', 'gold', 'wallet', 'cash', 'balance'];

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

function until(state: GameState, reached: (current: GameState) => boolean): GameState {
  let current = state;
  for (let step = 0; step < 400; step += 1) {
    if (reached(current)) return current;
    current = tick(current, 50);
  }
  throw new Error('Transition not reached at minute ' + current.time.minuteOfDay);
}

function collectKeys(value: unknown, keys: Set<string>): void {
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    keys.add(key);
    collectKeys(child, keys);
  }
}

function currencyHits(state: GameState): string[] {
  const keys = new Set<string>();
  collectKeys(state, keys);
  collectKeys(state.stage, keys);
  return CURRENCY_KEYS.filter((key) => keys.has(key));
}

function millStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'cursor-currency-mill',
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
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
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

function gatherStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'cursor-currency-gather',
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
        slotCapacityVolume: 4,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 2 }],
    constructionCatalog: [],
  };
}

describe('currency-free production consumption and supply', () => {
  it('produces a plank, consumes stored wood, and supplies gathered wood without a currency field', () => {
    const millStart = createPlay(millStage(), { playId: 'currency-mill' });
    expect(currencyHits(millStart)).toEqual([]);
    const millStaffed = setWorkerTarget(millStart, 'mill-1', 1);
    if (!millStaffed.ok) throw new Error(millStaffed.reason);
    expect(queryFacilityLabor(millStaffed.state, 'mill-1')?.generalAssignedIds).toEqual(['resident-1']);
    // Move one of the two original units into the mill fixture without creating extra wood.
    const transfer = consumeStored(millStaffed.state, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    if (!transfer.ok) throw new Error(transfer.reason);
    expect(storedQuantity(transfer.state, 'wood')).toBe(1);
    const produced = until(
      {
        ...transfer.state,
        production: {
          ...transfer.state.production,
          inputStock: [{ facilityId: 'mill-1', resourceId: 'wood', quantity: 1 }],
        },
      },
      (state) => totalQuantity(state, 'plank') === 1,
    );
    expect(totalQuantity(produced, 'wood')).toBe(1);
    expect(currencyHits(produced)).toEqual([]);

    const consumed = consumeStored(produced, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    if (!consumed.ok) throw new Error(consumed.reason);
    expect(storedQuantity(consumed.state, 'wood')).toBe(0);
    expect(currencyHits(consumed.state)).toEqual([]);

    const gatherStart = createPlay(gatherStage(), { playId: 'currency-gather' });
    expect(currencyHits(gatherStart)).toEqual([]);
    const gatherStaffed = setWorkerTarget(gatherStart, 'gather-1', 1);
    if (!gatherStaffed.ok) throw new Error(gatherStaffed.reason);
    const supplied = until(gatherStaffed.state, (state) => storedQuantity(state, 'wood') === 1);
    expect(totalQuantity(supplied, 'wood')).toBe(1);
    expect(currencyHits(supplied)).toEqual([]);
  });
});
