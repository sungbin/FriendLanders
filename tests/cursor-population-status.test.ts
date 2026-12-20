import { describe, expect, it } from 'vitest';

import {
  advance,
  canWork,
  createPlay,
  lifeStage,
  MVP_STAGE,
  queryDeceased,
  queryFacilityLabor,
  setWorkerTarget,
} from 'game-core';
import type { GameState, StageDefinition } from '../packages/game-core/src/time/types';
import type { WorldDefinition } from '../packages/game-core/src/world/types';

function ground(): WorldDefinition {
  return {
    width: 8,
    height: 8,
    cellSize: 1,
    terrain: Array.from({ length: 64 }, () => ({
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

function stage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'cursor-population-status',
    world: ground(),
    facilityCatalog: [{ kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false }],
    initialFacilities: [{ id: 'mill-1', kind: 'test-mill', anchor: { x: 1, y: 1 }, rotation: 0 }],
    initialStorage: [],
    storageCatalog: [],
    residents: [
      { id: 'woman', x: 2, y: 2, sex: 'female', bornAtMinute: 0 },
      { id: 'man', x: 3, y: 2, sex: 'male', bornAtMinute: 0 },
    ],
    laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 1 }],
    initialLaborEligibility: [
      { residentId: 'woman', eligible: true },
      { residentId: 'man', eligible: true },
    ],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    birthChancePerDay: 1,
    adultAtMinute: 1_000,
    elderlyAtMinute: 100_000,
    initialDay: 4,
    initialMinuteOfDay: 7 * 60 + 59,
    initialFood: [
      { residentId: 'woman', hungryAt: 10_000, lastMealAt: 4_800 },
      { residentId: 'man', hungryAt: 10_000, lastMealAt: 4_800 },
    ],
    ...overrides,
  };
}

describe('population counts after life events', () => {
  it('counts a newborn immediately and keeps children off the labor seat', () => {
    const started = createPlay(stage(), { playId: 'birth' });
    const morning = tick(started, 3_000);
    expect(morning.residents.length).toBe(started.residents.length + 1);
    const child = morning.residents.find((resident) => resident.id.startsWith('born-'));
    expect(child).toBeDefined();
    expect(lifeStage(morning, child!)).toBe('child');
    expect(canWork(morning, child!.id)).toBe(false);
    const assigned = setWorkerTarget(morning, 'mill-1', 1);
    if (!assigned.ok) throw new Error(assigned.reason);
    expect(queryFacilityLabor(assigned.state, 'mill-1')?.generalAssignedIds).not.toContain(child!.id);
    expect(morning.residents.filter((resident) => lifeStage(morning, resident) === 'adult')).toHaveLength(
      2,
    );
  });

  it('drops the living count after starvation and clears the mill assignment', () => {
    const started = createPlay(
      stage({
        birthChancePerDay: 0,
        initialFood: [
          { residentId: 'woman', hungryAt: 0, lastMealAt: 0 },
          { residentId: 'man', hungryAt: 10_000, lastMealAt: 4_800 },
        ],
      }),
      { playId: 'death' },
    );
    const assigned = setWorkerTarget(started, 'mill-1', 1);
    if (!assigned.ok) throw new Error(assigned.reason);
    const seated = queryFacilityLabor(assigned.state, 'mill-1')?.generalAssignedIds ?? [];
    expect(seated).toHaveLength(1);
    const morning = tick(assigned.state, 3_000);
    expect(morning.residents.map((resident) => resident.id)).toEqual(['man']);
    expect(queryDeceased(morning)).toEqual([
      expect.objectContaining({ residentId: 'woman', cause: 'starvation' }),
    ]);
    expect(morning.food.residents.map((resident) => resident.residentId)).toEqual(['man']);
    expect(queryFacilityLabor(morning, 'mill-1')?.generalAssignedIds).not.toContain('woman');
    if (seated[0] === 'woman')
      expect(queryFacilityLabor(morning, 'mill-1')?.generalAssignedIds).not.toEqual(['woman']);
  });
});
