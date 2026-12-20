import { describe, expect, it } from 'vitest';

import { advance, cancelTargets, createPlay, MVP_STAGE, setWorkerTarget } from 'game-core';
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

function workshopIds(state: GameState): string[] {
  return state.construction.facilities
    .filter((facility) => facility.kind === 'builders-workshop')
    .map((facility) => facility.id)
    .sort();
}

function stage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'cursor-workshop',
    initialMinuteOfDay: 8 * 60,
    world: ground(),
    facilityCatalog: [
      { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'workshop-2', kind: 'builders-workshop', anchor: { x: 3, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 1, y: 1 }],
    resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 4 },
    ],
    laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 2 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
  };
}

describe('construction core rules separated from UI', () => {
  it('lets a staffed workshop demolish one of two finished workshops', () => {
    const staffed = setWorkerTarget(createPlay(stage(), { playId: 'two' }), 'workshop-1', 1);
    if (!staffed.ok) throw new Error(staffed.reason);
    const cancelled = cancelTargets(staffed.state, [
      { type: 'facility', id: 'workshop-2', x: 3, y: 0 },
    ]);
    expect(cancelled).not.toBeNull();
    let current = cancelled ?? staffed.state;
    for (let step = 0; step < 60 && workshopIds(current).includes('workshop-2'); step += 1) {
      current = tick(current, 1000);
    }
    expect(workshopIds(current)).toEqual(['workshop-1']);
  });

  it('refuses demolishing the last finished builders workshop', () => {
    const staffed = setWorkerTarget(createPlay(stage(), { playId: 'last' }), 'workshop-1', 1);
    if (!staffed.ok) throw new Error(staffed.reason);
    const first = cancelTargets(staffed.state, [
      { type: 'facility', id: 'workshop-2', x: 3, y: 0 },
    ]);
    expect(first).not.toBeNull();
    let current = first ?? staffed.state;
    for (let step = 0; step < 60 && workshopIds(current).includes('workshop-2'); step += 1) {
      current = tick(current, 1000);
    }
    expect(workshopIds(current)).toEqual(['workshop-1']);

    const cleared = setWorkerTarget(current, 'workshop-1', 0);
    if (!cleared.ok) throw new Error(cleared.reason);
    const last = cancelTargets(cleared.state, [
      { type: 'facility', id: 'workshop-1', x: 0, y: 0 },
    ]);
    expect(last).toBeNull();
    expect(workshopIds(cleared.state)).toEqual(['workshop-1']);
    expect(cleared.state.constructionProgress.demolitions ?? []).toEqual([]);
  });
});
