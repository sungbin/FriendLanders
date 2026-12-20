import { describe, expect, it } from 'vitest';

import {
  advance,
  createPlay,
  fellTree,
  MVP_STAGE,
  plantTree,
  queryFacilityLabor,
  queryFoodResident,
  queryPlot,
  queryTrees,
  registerPlot,
  setWorkerTarget,
  sowCrop,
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

function hungryNow(state: GameState, residentId: string): GameState {
  return {
    ...state,
    food: {
      ...state.food,
      residents: state.food.residents.map((resident) =>
        resident.residentId === residentId ? { ...resident, hungryAt: 0 } : resident,
      ),
    },
  };
}

function farmMealStage(foodQuantity: number): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    initialMinuteOfDay: 480,
    stageId: 'cursor-farm-meal',
    world: ground(),
    facilityCatalog: [
      { kind: 'farm', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'farm-1', kind: 'farm', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 1, y: 1 }],
    resourceCatalog: [{ id: 'food', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 8,
        allowedResourceIds: ['food'],
      },
    ],
    initialStorage:
      foodQuantity > 0
        ? [
            {
              facilityId: 'storage-1',
              slotId: 'storage-1:slot-1',
              resourceId: 'food',
              quantity: foodQuantity,
            },
          ]
        : [],
    laborCatalog: [{ facilityKind: 'farm', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [],
    workplaceEntry: true,
    cropCatalog: [{ cropId: 'grain', resourceId: 'food', growthGameMinutes: 2, yieldQuantity: 1 }],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
    mealQuantity: 1,
    initialFood: [{ residentId: 'resident-1', hungryAt: 10_000, lastMealAt: 480 }],
  };
}

function forestMealStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    initialMinuteOfDay: 480,
    stageId: 'cursor-forest-meal',
    world: ground(),
    facilityCatalog: [
      { kind: 'forestry-office', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'forest-1', kind: 'forestry-office', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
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
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 1 },
    ],
    laborCatalog: [{ facilityKind: 'forestry-office', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [],
    workplaceEntry: true,
    treeCatalog: [
      {
        speciesId: 'pine',
        growthGameMinutes: 2,
        woodResourceId: 'wood',
        woodQuantity: 1,
        fruitResourceId: null,
        fruitQuantity: 0,
        fruitRegenGameMinutes: 0,
      },
    ],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
    mealQuantity: 1,
    initialFood: [{ residentId: 'resident-1', hungryAt: 10_000, lastMealAt: 480 }],
  };
}

describe('agriculture and forestry meals', () => {
  it('eats after a farm work unit, keeps the plot reservation, and stores the harvest once', () => {
    const staffed = setWorkerTarget(
      createPlay(farmMealStage(1), { playId: 'farm-meal' }),
      'farm-1',
      1,
    );
    if (!staffed.ok) throw new Error(staffed.reason);
    const ready = {
      ...staffed.state,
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
    const registered = registerPlot(ready, { plotId: 'plot-1', x: 2, y: 2 });
    if (!registered.ok) throw new Error(registered.reason);
    const reserved = sowCrop(registered.state, { plotId: 'plot-1', cropId: 'grain' });
    if (!reserved.ok) throw new Error(reserved.reason);
    const sowing = until(reserved.state, (state) =>
      state.agriculture.tasks.some((t) => t.residentId === 'resident-1'),
    );
    const reservedCrop = queryPlot(sowing, 'plot-1')?.cropId ?? sowing.agriculture.tasks[0]?.cropId;
    const hungry = hungryNow(sowing, 'resident-1');
    const duringSow = tick(hungry, 4);
    const holdingPlot =
      duringSow.agriculture.tasks.some((task) => task.residentId === 'resident-1') ||
      duringSow.agriculture.carries.some((carry) => carry.residentId === 'resident-1');
    expect(holdingPlot).toBe(true);
    expect(duringSow.food.tasks).toEqual([]);

    const grown = until(
      duringSow,
      (state) =>
        queryPlot(state, 'plot-1')?.phase === 'growing' ||
        queryPlot(state, 'plot-1')?.phase === 'mature',
    );
    expect(queryPlot(grown, 'plot-1')?.cropId ?? reservedCrop).toBe('grain');
    const fed = until(
      grown,
      (state) => (queryFoodResident(state, 'resident-1')?.lastMealAt ?? 0) > 480,
    );
    expect(queryFacilityLabor(fed, 'farm-1')?.generalAssignedIds).toEqual(['resident-1']);
    expect(
      queryPlot(fed, 'plot-1')?.phase === 'growing' || queryPlot(fed, 'plot-1')?.phase === 'mature',
    ).toBe(true);
    expect(storedQuantity(fed, 'food')).toBe(0);

    const stored = until(fed, (state) => storedQuantity(state, 'food') === 1, 1_200);
    expect(totalQuantity(stored, 'food')).toBe(1);
    expect(stored.agriculture.carries).toEqual([]);
    expect(queryFacilityLabor(stored, 'farm-1')?.generalAssignedIds).toEqual(['resident-1']);
  });

  it('marks a hungry farmer without food as no-supply and keeps the sown plot', () => {
    const staffed = setWorkerTarget(
      createPlay(farmMealStage(0), { playId: 'farm-empty' }),
      'farm-1',
      1,
    );
    if (!staffed.ok) throw new Error(staffed.reason);
    const ready = {
      ...staffed.state,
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
    const registered = registerPlot(ready, { plotId: 'plot-1', x: 2, y: 2 });
    if (!registered.ok) throw new Error(registered.reason);
    const reserved = sowCrop(registered.state, { plotId: 'plot-1', cropId: 'grain' });
    if (!reserved.ok) throw new Error(reserved.reason);
    const sown = until(
      reserved.state,
      (state) =>
        queryPlot(state, 'plot-1')?.phase === 'growing' ||
        queryPlot(state, 'plot-1')?.phase === 'mature',
    );
    const hungry = hungryNow(sown, 'resident-1');
    const later = until(hungry, (state) => {
      const status = queryFoodResident(state, 'resident-1')?.status;
      return status === 'no-supply' || status === 'hungry';
    });
    expect(['growing', 'mature']).toContain(queryPlot(later, 'plot-1')?.phase);
    expect(later.food.tasks).toEqual([]);
    expect(storedQuantity(later, 'food')).toBe(0);
    expect(queryFacilityLabor(later, 'farm-1')?.generalAssignedIds).toEqual(['resident-1']);
    const marked = until(
      later,
      (state) =>
        queryFoodResident(state, 'resident-1')?.status === 'no-supply' ||
        queryPlot(state, 'plot-1')?.phase === 'mature',
    );
    expect(marked.food.tasks).toEqual([]);
    expect(queryFacilityLabor(marked, 'farm-1')?.generalAssignedIds).toEqual(['resident-1']);
  });

  it('eats after forestry work, keeps the office assignment, and stores wood once', () => {
    const staffed = setWorkerTarget(
      createPlay(forestMealStage(), { playId: 'forest-meal' }),
      'forest-1',
      1,
    );
    if (!staffed.ok) throw new Error(staffed.reason);
    const ready = {
      ...staffed.state,
      workplaceVisits: [
        {
          id: 'resident-1',
          facilityId: 'forest-1',
          entered: 0,
          door: { x: 0, y: 1 },
          inside: { x: 0, y: 0 },
          ready: true,
        },
      ],
    };
    const reserved = plantTree(ready, { x: 2, y: 2, speciesId: 'pine' });
    if (!reserved.ok) throw new Error(reserved.reason);
    const planting = until(reserved.state, (state) =>
      state.forestry.tasks.some((t) => t.residentId === 'resident-1'),
    );
    const hungry = hungryNow(planting, 'resident-1');
    const duringPlant = tick(hungry, 4);
    const holdingForest =
      duringPlant.forestry.tasks.some((task) => task.residentId === 'resident-1') ||
      duringPlant.forestry.carries.some((carry) => carry.residentId === 'resident-1');
    expect(holdingForest).toBe(true);
    expect(duringPlant.food.tasks).toEqual([]);

    const planted = until(duringPlant, (state) => queryTrees(state).length === 1);
    const fed = until(
      planted,
      (state) => (queryFoodResident(state, 'resident-1')?.lastMealAt ?? 0) > 480,
    );
    expect(queryFacilityLabor(fed, 'forest-1')?.generalAssignedIds).toEqual(['resident-1']);
    expect(storedQuantity(fed, 'food')).toBe(0);

    const mature = until(fed, (state) => queryTrees(state)[0]?.phase === 'mature');
    const treeId = queryTrees(mature)[0]?.treeId ?? '';
    const felled = fellTree(mature, treeId);
    if (!felled.ok) throw new Error(felled.reason);
    const stored = until(felled.state, (state) => storedQuantity(state, 'wood') === 1, 1_200);
    expect(totalQuantity(stored, 'wood')).toBe(1);
    expect(stored.forestry.carries).toEqual([]);
    expect(queryFacilityLabor(stored, 'forest-1')?.generalAssignedIds).toEqual(['resident-1']);
  });
});
