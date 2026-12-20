import { describe, expect, it } from 'vitest';

import {
  advance,
  createPlay,
  MVP_STAGE,
  queryFacilityLabor,
  queryFoodResident,
  queryLaborQueue,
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

function until(state: GameState, reached: (current: GameState) => boolean): GameState {
  let current = state;
  for (let step = 0; step < 800; step += 1) {
    if (reached(current)) return current;
    current = tick(current, 50);
  }
  throw new Error('Transition not reached at minute ' + current.time.minuteOfDay);
}

function millMealStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    initialMinuteOfDay: 480,
    stageId: 'cursor-labor-meal',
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
      { id: 'food', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 2,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood', 'plank', 'food'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 1 },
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
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
    mealQuantity: 1,
  };
}

function conflictStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'cursor-labor-conflict',
    world: ground(),
    facilityCatalog: [{ kind: 'test-labor', width: 1, depth: 1, rotationAllowed: false }],
    initialFacilities: [
      { id: 'mill-a', kind: 'test-labor', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'mill-b', kind: 'test-labor', anchor: { x: 4, y: 0 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-a', x: 2, y: 1 }],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-labor', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-a', eligible: true }],
  };
}

describe('labor interrupt resume and assignment conflict', () => {
  it('pauses mill labor for a meal, keeps the assignment, and resumes without a second wood', () => {
    const start = setWorkerTarget(createPlay(millMealStage(), { playId: 'meal' }), 'mill-1', 1);
    if (!start.ok) throw new Error(start.reason);
    const busy = tick(
      {
        ...start.state,
        food: {
          ...start.state.food,
          residents: start.state.food.residents.map((resident) => ({ ...resident, hungryAt: 720 })),
        },
        production: {
          ...start.state.production,
          inputStock: [{ facilityId: 'mill-1', resourceId: 'wood', quantity: 1 }],
        },
      },
      1,
    );
    const hungry = {
      ...busy,
      food: {
        ...busy.food,
        residents: busy.food.residents.map((resident) => ({ ...resident, hungryAt: 0 })),
      },
    };
    const working = tick(hungry, 5);
    expect(working.food.tasks).toHaveLength(0);
    expect(working.behavior?.activeUnits[0]?.kind).toBe('wu-08');
    expect(queryFacilityLabor(working, 'mill-1')?.generalAssignedIds).toEqual(['resident-1']);

    const meal = tick(working, 18);
    expect(meal.food.tasks).toHaveLength(1);
    expect(meal.production.work[0]?.remainingUnits).toBeGreaterThan(0n);
    expect(meal.production.inputStock[0]?.quantity).toBe(1);
    expect(totalQuantity(meal, 'plank')).toBe(0);
    expect(queryFacilityLabor(meal, 'mill-1')?.generalAssignedIds).toEqual(['resident-1']);
    expect(queryFoodResident(meal, 'resident-1')?.status).toBe('seeking');

    const paused = meal.production.work[0]?.remainingUnits;
    const duringMeal = tick(meal, 8);
    expect(duringMeal.food.tasks).toHaveLength(1);
    expect(duringMeal.production.work[0]?.remainingUnits).toBe(paused);
    expect(duringMeal.production.inputStock[0]?.quantity).toBe(1);
    expect(totalQuantity(duringMeal, 'plank')).toBe(0);
    expect(queryFacilityLabor(duringMeal, 'mill-1')?.generalAssignedIds).toEqual(['resident-1']);

    const finished = until(duringMeal, (state) => totalQuantity(state, 'plank') === 1);
    expect(totalQuantity(finished, 'wood')).toBe(0);
    expect(totalQuantity(finished, 'plank')).toBe(1);
    expect(storedQuantity(finished, 'food')).toBe(0);
    expect(queryFacilityLabor(finished, 'mill-1')?.generalAssignedIds).toEqual(['resident-1']);
    expect(finished.food.tasks).toEqual([]);
  });

  it('keeps one resident on the first facility when a second facility requests the same worker', () => {
    const first = setWorkerTarget(createPlay(conflictStage(), { playId: 'conflict' }), 'mill-a', 1);
    if (!first.ok) throw new Error(first.reason);
    const second = setWorkerTarget(first.state, 'mill-b', 1);
    if (!second.ok) throw new Error(second.reason);
    expect(queryFacilityLabor(second.state, 'mill-a')?.generalAssignedIds).toEqual(['resident-a']);
    expect(queryFacilityLabor(second.state, 'mill-b')?.generalAssignedIds).toEqual([]);
    expect(queryFacilityLabor(second.state, 'mill-b')?.shortage).toBe(1);
    expect(queryLaborQueue(second.state).map((request) => request.facilityId)).toEqual(['mill-b']);
  });
});
