import { describe, expect, it } from 'vitest';

import {
  advance,
  cancelTargets,
  createPlay,
  MVP_STAGE,
  placeFacility,
  placeRoad,
  queryConstructionOrders,
  queryWorld,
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

function workshopStage(wood: number): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'cursor-construction-cancel',
    initialMinuteOfDay: 480,
    world: ground(),
    facilityCatalog: [
      { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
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
    initialStorage:
      wood > 0
        ? [{ facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: wood }]
        : [],
    laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 2 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 1 }],
  };
}

function staffed(wood: number): GameState {
  const play = createPlay(workshopStage(wood), { playId: 'cancel' });
  const assigned = setWorkerTarget(play, 'workshop-1', 1);
  if (!assigned.ok) throw new Error(assigned.reason);
  return assigned.state;
}

describe('construction cancel and occupancy', () => {
  it('cancels an unsupplied order and keeps warehouse wood unchanged', () => {
    const ordered = placeFacility(staffed(0), {
      kind: 'test-build',
      anchor: { x: 4, y: 6 },
      rotation: 0,
    });
    if (!ordered.ok) throw new Error(ordered.reason);
    expect(queryConstructionOrders(ordered.state)[0]?.status).toBe('short');
    const order = ordered.state.construction.orders[0]!;
    const cancelled = cancelTargets(ordered.state, [
      { type: 'order', id: order.id, x: order.anchor.x, y: order.anchor.y },
    ]);
    expect(cancelled).not.toBeNull();
    const cleared = until(cancelled ?? ordered.state, (state) => state.construction.orders.length === 0);
    expect(cleared.construction.orders).toEqual([]);
    expect(totalQuantity(cleared, 'wood')).toBe(0);
    expect(queryWorld(cleared).orders).toHaveLength(0);
  });

  it('cancels during a material haul without duplicating wood and frees the cell after removal', () => {
    const ordered = placeFacility(staffed(2), {
      kind: 'test-build',
      anchor: { x: 4, y: 6 },
      rotation: 0,
    });
    if (!ordered.ok) throw new Error(ordered.reason);
    const carrying = until(ordered.state, (state) => state.constructionProgress.carries.length > 0);
    expect(totalQuantity(carrying, 'wood')).toBe(2);
    const order = carrying.construction.orders[0]!;
    const cancelled = cancelTargets(carrying, [
      { type: 'order', id: order.id, x: order.anchor.x, y: order.anchor.y },
    ]);
    expect(cancelled).not.toBeNull();
    const cleared = until(
      cancelled ?? carrying,
      (state) => state.construction.orders.length === 0 && state.constructionProgress.carries.length === 0,
      1_200,
    );
    expect(totalQuantity(cleared, 'wood')).toBe(2);
    expect(queryWorld(cleared).orders).toHaveLength(0);
    const rebuilt = placeFacility(cleared, {
      kind: 'test-build',
      anchor: { x: 4, y: 6 },
      rotation: 0,
    });
    expect(rebuilt.ok).toBe(true);
  });

  it('releases a removed road cell so another road can occupy it', () => {
    const placed = placeRoad(staffed(0), { x: 5, y: 4 });
    if (!placed.ok) throw new Error(placed.reason);
    const road = placed.state.construction.roads[0];
    if (road === undefined) throw new Error('road missing');
    const cancelled = cancelTargets(placed.state, [
      { type: 'road', id: road.id, x: road.x, y: road.y },
    ]);
    expect(cancelled).not.toBeNull();
    const removed = until(cancelled ?? placed.state, (state) => state.construction.roads.length === 0);
    expect(queryWorld(removed).roads).toEqual([]);
    const again = placeRoad(removed, { x: 5, y: 4 });
    expect(again.ok).toBe(true);
    expect(again.state.construction.roads).toHaveLength(1);
    expect(storedQuantity(again.state, 'wood')).toBe(0);
  });
});
