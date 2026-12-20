import { describe, expect, it } from 'vitest';

import {
  advance,
  createPlay,
  harvestCrop,
  MVP_STAGE,
  registerPlot,
  setWorkerTarget,
  sowCrop,
  storedQuantity,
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

function farmStage(full: boolean): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: full ? 'cursor-full-grow' : 'cursor-resow',
    initialMinuteOfDay: 8 * 60,
    world: ground(),
    facilityCatalog: [
      { kind: 'farm', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'farm-1', kind: 'farm', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: full ? 2 : 0, y: full ? 3 : 1 }],
    resourceCatalog: [{ id: 'food', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: full ? 1 : 8,
        allowedResourceIds: ['food'],
      },
    ],
    initialStorage: full
      ? [{ facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 1 }]
      : [],
    laborCatalog: [{ facilityKind: 'farm', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    cropCatalog: [{ cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 }],
  };
}

function withFarmVisit(state: GameState): GameState {
  return {
    ...state,
    workplaceVisits: [
      {
        id: 'resident-1',
        facilityId: 'farm-1',
        entered: 0,
        door: { x: 0, y: 1 },
        inside: { x: 0, y: 0 },
        ready: true,
      },
    ],
  };
}

describe('confirmed agriculture rules', () => {
  it('lets the assigned farm crew sow again after harvest yield is stored', () => {
    const staffed = setWorkerTarget(createPlay(farmStage(false), { playId: 'resow' }), 'farm-1', 1);
    if (!staffed.ok) throw new Error(staffed.reason);
    const registered = registerPlot(withFarmVisit(staffed.state), {
      plotId: 'plot-1',
      x: 2,
      y: 2,
    });
    if (!registered.ok) throw new Error(registered.reason);
    const sown = sowCrop(registered.state, { plotId: 'plot-1', cropId: 'grain' });
    if (!sown.ok) throw new Error(sown.reason);

    let current = sown.state;
    for (let step = 0; step < 80 && storedQuantity(current, 'food') === 0; step += 1) {
      current = tick(current, 500);
    }
    expect(storedQuantity(current, 'food')).toBe(1);
    expect(current.agriculture.plots[0]).toMatchObject({
      id: 'plot-1',
      phase: 'empty',
      cropId: null,
    });
    expect(current.agriculture.tasks).toEqual([]);

    const again = sowCrop(current, { plotId: 'plot-1', cropId: 'grain' });
    expect(again.ok).toBe(true);
    if (!again.ok) throw new Error(again.reason);
    current = again.state;
    expect(current.agriculture.tasks[0]).toMatchObject({
      plotId: 'plot-1',
      purpose: 'sow',
      cropId: 'grain',
    });

    for (let step = 0; step < 200 && current.agriculture.plots[0]?.phase !== 'growing'; step += 1) {
      current = tick(current, 50);
    }
    expect(current.agriculture.plots[0]).toMatchObject({
      id: 'plot-1',
      phase: 'growing',
      cropId: 'grain',
    });
    expect(storedQuantity(current, 'food')).toBe(1);
  });

  it('grows a sown crop to maturity while the only food store is already full', () => {
    const registered = registerPlot(createPlay(farmStage(true), { playId: 'full' }), {
      plotId: 'plot-1',
      x: 2,
      y: 2,
    });
    if (!registered.ok) throw new Error(registered.reason);
    const sown = sowCrop(registered.state, { plotId: 'plot-1', cropId: 'grain' });
    if (!sown.ok) throw new Error(sown.reason);
    let grown = tick(sown.state, 1);
    expect(grown.agriculture.plots[0]?.phase).toBe('growing');
    for (let step = 0; step < 20 && grown.agriculture.plots[0]?.phase !== 'mature'; step += 1) {
      grown = tick(grown, 500);
    }
    expect(grown.agriculture.plots[0]).toMatchObject({
      id: 'plot-1',
      phase: 'mature',
      cropId: 'grain',
    });
    expect(storedQuantity(grown, 'food')).toBe(1);
    const harvested = harvestCrop(grown, 'plot-1');
    expect(harvested.ok).toBe(true);
  });
});
