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

function workshopStage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'cursor-road-core',
    initialMinuteOfDay: 8 * 60,
    world: ground(),
    facilityCatalog: [
      { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'road', width: 1, depth: 1, rotationAllowed: false },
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
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 2 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 1 }],
    ...overrides,
  };
}

function staffed(definition: StageDefinition = workshopStage()): GameState {
  const play = createPlay(definition, { playId: 'road' });
  const assigned = setWorkerTarget(play, 'workshop-1', 1);
  if (!assigned.ok) throw new Error(assigned.reason);
  return assigned.state;
}

describe('road core rules separated from screen display', () => {
  it('places three consecutive road cells immediately when the catalog has no road facility', () => {
    let current = createPlay(
      {
        ...MVP_STAGE,
        stageId: 'cursor-road-immediate',
        world: ground(),
        initialFacilities: [],
        residents: [],
        initialStorage: [],
      },
      { playId: 'immediate' },
    );
    for (const x of [4, 5, 6]) {
      const placed = placeRoad(current, { x, y: 4 });
      if (!placed.ok) throw new Error(placed.reason);
      current = placed.state;
    }
    expect(queryWorld(current).roads.map((road) => ({ x: road.x, y: road.y }))).toEqual([
      { x: 4, y: 4 },
      { x: 5, y: 4 },
      { x: 6, y: 4 },
    ]);
    expect(queryWorld(current).orders).toHaveLength(0);
  });

  it('queues three consecutive road orders and lays each tile only after workshop work', () => {
    let current = staffed();
    for (const x of [5, 6, 7]) {
      const placed = placeFacility(current, { kind: 'road', anchor: { x, y: 4 }, rotation: 0 });
      if (!placed.ok) throw new Error(placed.reason);
      current = placed.state;
    }
    expect(queryConstructionOrders(current).map((order) => order.kind)).toEqual([
      'road',
      'road',
      'road',
    ]);
    expect(queryWorld(current).roads).toHaveLength(0);
    const laid = until(current, (state) => queryWorld(state).roads.length === 3, 1_200);
    expect(queryWorld(laid).orders).toHaveLength(0);
    expect(queryWorld(laid).roads.map((road) => road.x).sort((left, right) => left - right)).toEqual([
      5, 6, 7,
    ]);
  });

  it('removes a finished road after a staffed workshop receives the cancel request', () => {
    const placed = placeRoad(
      staffed(
        workshopStage({
          facilityCatalog: [
            { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
            { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
          ],
        }),
      ),
      { x: 5, y: 4 },
    );
    if (!placed.ok) throw new Error(placed.reason);
    const road = placed.state.construction.roads[0];
    if (road === undefined) throw new Error('road missing');
    const cancelled = cancelTargets(placed.state, [
      { type: 'road', id: road.id, x: road.x, y: road.y },
    ]);
    expect(cancelled).not.toBeNull();
    const removed = until(cancelled ?? placed.state, (state) => state.construction.roads.length === 0);
    expect(removed.construction.roads).toEqual([]);
    expect(removed.constructionProgress.demolitions ?? []).toEqual([]);
  });

  it('keeps a material-short facility order short and does not treat a road order as that same shortage', () => {
    const empty = staffed();
    const facility = placeFacility(empty, {
      kind: 'test-build',
      anchor: { x: 4, y: 6 },
      rotation: 0,
    });
    if (!facility.ok) throw new Error(facility.reason);
    expect(queryConstructionOrders(facility.state)[0]?.status).toBe('short');

    const road = placeFacility(empty, { kind: 'road', anchor: { x: 5, y: 4 }, rotation: 0 });
    if (!road.ok) throw new Error(road.reason);
    const views = queryConstructionOrders(road.state);
    expect(views).toHaveLength(1);
    expect(views[0]?.kind).toBe('road');
    expect(views[0]?.status).not.toBe('short');
    expect(views[0]?.lines).toEqual([]);
  });
});
