import { advanceAgriculture } from '../agriculture/progress';
import { queryPlot } from '../agriculture/query';
import { registerPlot, sowCrop } from '../agriculture/commands';
import { until } from '../behavior/test-until';
import { placeFacility } from '../construction/commands';
import { cancelTargets } from '../construction/cancel';
import { advanceConstruction } from '../construction/progress';
import { storedQuantity, totalQuantity } from '../economy/query';
import { fellTree } from '../forestry/commands';
import { advanceForestry } from '../forestry/progress';
import { setWorkerTarget } from '../labor/commands';
import { advanceNursery, placePot, plantSeedling, sowPot } from '../nursery/progress';
import { advanceProduction } from '../production/progress';
import { yieldWanderToWork } from '../life/advance';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { describe, expect, it } from 'vitest';

function ground(width = 10, height = 10): WorldDefinition {
  return {
    width,
    height,
    cellSize: 1,
    terrain: Array.from({ length: width * height }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

function settleSeedling(state: GameState): GameState {
  return until(state, (s) => s.forestry.trees.length > 0);
}

function at(state: GameState, minuteOfDay: number, day = 1): GameState {
  return {
    ...state,
    time: { ...state.time, day, minuteOfDay, accumulatorUnits: 0n, accumulatorFraction: 0 },
  };
}

function buildStage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'job-unit-build',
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
    residents: [{ id: 'resident-1', x: 0, y: 9 }],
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
    constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 1 }],
    ...overrides,
  };
}

function staffedBuild(): GameState {
  return accepted(setWorkerTarget(createPlay(buildStage(), { playId: 'play-1' }), 'workshop-1', 1));
}

function ordered(): GameState {
  return accepted(
    placeFacility(staffedBuild(), { kind: 'test-build', anchor: { x: 4, y: 6 }, rotation: 0 }),
  );
}

function cancelOrder(state: GameState): GameState {
  const order = state.construction.orders[0];

  if (order === undefined) {
    throw new Error('expected an order');
  }

  const cancelled = cancelTargets(state, [
    { type: 'order', id: order.id, x: order.anchor.x, y: order.anchor.y },
  ]);

  if (cancelled === null) {
    throw new Error('cancel rejected');
  }

  return cancelled;
}

describe('phase 5 construction and processing units', () => {
  it('AC-06 releases an unacquired build without touching storage', () => {
    const placed = ordered();
    const walking = tick(placed, 1);
    expect(walking.constructionProgress.tasks.length).toBeGreaterThan(0);
    expect(walking.constructionProgress.carries).toEqual([]);
    const wood = storedQuantity(walking, 'wood');
    const cancelled = cancelOrder(walking);
    expect(storedQuantity(cancelled, 'wood')).toBe(wood);
    expect(cancelled.constructionProgress.tasks).toEqual([]);
    expect(cancelled.constructionProgress.carries).toEqual([]);
    expect(cancelled.economy.recoveries).toEqual([]);
    expect(cancelled.economy.reservations).toEqual(walking.economy.reservations);
  });

  it('AC-07 spills a carried load instead of delivering it to the cancelled site', () => {
    const placed = ordered();
    const order = placed.construction.orders[0]!;
    const carrying: GameState = {
      ...placed,
      residents: placed.residents.map((resident) =>
        resident.id === 'resident-1'
          ? { ...resident, cell: { x: 1, y: 1 }, status: 'idle', path: [], nextCell: null }
          : resident,
      ),
      constructionProgress: {
        ...placed.constructionProgress,
        carries: [{ residentId: 'resident-1', orderId: order.id, resourceId: 'wood', quantity: 1 }],
      },
    };
    const before = totalQuantity(carrying, 'wood');
    const cancelled = cancelOrder(carrying);
    expect(cancelled.constructionProgress.carries).toEqual([]);
    expect(cancelled.constructionProgress.siteStock).toEqual([]);
    expect(cancelled.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: 'wood', quantity: 1, x: 1, y: 1 }),
    ]);
    expect(totalQuantity(cancelled, 'wood')).toBe(before);
  });

  it('AC-08 keeps build progress when a different builder takes the site', () => {
    const placed = ordered();
    const order = placed.construction.orders[0]!;
    const supplied: GameState = {
      ...placed,
      residents: placed.residents.map((resident) =>
        resident.id === 'resident-1'
          ? { ...resident, cell: { x: 4, y: 5 }, status: 'idle' as const, path: [], nextCell: null }
          : resident,
      ),
      constructionProgress: {
        ...placed.constructionProgress,
        siteStock: [{ orderId: order.id, resourceId: 'wood', quantity: 1 }],
      },
    };
    const started = until(supplied, (state) =>
      state.constructionProgress.work.some(
        (work) => work.orderId === order.id && work.remainingUnits < 125_000_000n,
      ),
    );
    const progress = started.constructionProgress.work.find((work) => work.orderId === order.id)!;
    const door = started.residents[0]!.cell;
    const relieved: GameState = {
      ...started,
      residents: [
        {
          ...started.residents[0]!,
          cell: { x: 0, y: 9 },
          status: 'idle',
          path: [],
          nextCell: null,
        },
        {
          ...started.residents[0]!,
          id: 'resident-2',
          cell: door,
          status: 'idle',
          path: [],
          nextCell: null,
        },
      ],
      labor: {
        ...started.labor,
        facilities: started.labor.facilities.map((slot) =>
          slot.facilityId === 'workshop-1' ? { ...slot, generalAssignedIds: ['resident-2'] } : slot,
        ),
      },
    };
    const continued = tick(relieved, 10);
    const next = continued.constructionProgress.work.find((work) => work.orderId === order.id);
    expect(next).toBeDefined();
    expect(next!.remainingUnits).toBeLessThan(progress.remainingUnits);
    expect(continued.construction.facilities.some((facility) => facility.id === order.id)).toBe(
      false,
    );
  });

  it('AC-09 stops a cancelled build and keeps unused site materials', () => {
    const placed = ordered();
    const order = placed.construction.orders[0]!;
    const building: GameState = {
      ...placed,
      residents: placed.residents.map((resident) =>
        resident.id === 'resident-1'
          ? { ...resident, cell: { x: 4, y: 5 }, status: 'idle' as const, path: [], nextCell: null }
          : resident,
      ),
      constructionProgress: {
        ...placed.constructionProgress,
        siteStock: [{ orderId: order.id, resourceId: 'wood', quantity: 1 }],
        work: [{ orderId: order.id, remainingUnits: 10n, remainingFraction: 0 }],
      },
    };
    const before = totalQuantity(building, 'wood');
    const cancelled = cancelOrder(building);
    expect(cancelled.constructionProgress.work).toEqual([]);
    expect(cancelled.constructionProgress.siteStock).toEqual([
      { orderId: order.id, resourceId: 'wood', quantity: 1 },
    ]);
    const later = tick(cancelled, 5_000);
    expect(later.construction.facilities.some((facility) => facility.id === order.id)).toBe(false);
    expect(totalQuantity(later, 'wood')).toBe(before);
  });

  it('AC-21 and AC-29 settle completion against cancel once', () => {
    const placed = ordered();
    const order = placed.construction.orders[0]!;
    const racing: GameState = {
      ...placed,
      residents: placed.residents.map((resident) =>
        resident.id === 'resident-1'
          ? { ...resident, cell: { x: 4, y: 5 }, status: 'idle' as const, path: [], nextCell: null }
          : resident,
      ),
      constructionProgress: {
        ...placed.constructionProgress,
        siteStock: [{ orderId: order.id, resourceId: 'wood', quantity: 1 }],
        work: [{ orderId: order.id, remainingUnits: 1n, remainingFraction: 0 }],
      },
    };
    const cancelled = cancelOrder(racing);
    const held = advanceConstruction(cancelled, 1n, 0, true);
    expect(held.construction.facilities.some((facility) => facility.id === order.id)).toBe(false);
    expect(held.constructionProgress.work).toEqual([]);

    const finished = advanceConstruction(racing, 1n, 0, true);
    expect(finished.construction.facilities.some((facility) => facility.id === order.id)).toBe(
      true,
    );
    const afterComplete = cancelTargets(finished, [
      { type: 'order', id: order.id, x: order.anchor.x, y: order.anchor.y },
    ]);
    expect(afterComplete).not.toBeNull();
    expect(
      afterComplete!.construction.facilities.some((facility) => facility.id === order.id),
    ).toBe(true);
    const repeated = cancelTargets(cancelled, [
      { type: 'order', id: order.id, x: order.anchor.x, y: order.anchor.y },
    ]);
    expect(repeated).not.toBeNull();
    expect(repeated!.constructionProgress.demolitions).toEqual(
      cancelled.constructionProgress.demolitions,
    );
    expect(repeated!.economy.recoveries).toEqual(cancelled.economy.recoveries);
    expect(repeated!.constructionProgress.siteStock).toEqual(
      cancelled.constructionProgress.siteStock,
    );
  });
});

function millStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'job-unit-mill',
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

describe('phase 5 sawmill cycle', () => {
  it('AC-10 pauses mid-recipe for a meal and resumes without a second wood', () => {
    const base = millStage();
    const stage = {
      ...base,
      initialMinuteOfDay: 480,
      resourceCatalog: [...base.resourceCatalog, { id: 'food', unitVolume: 1 }],
      storageCatalog: base.storageCatalog.map((s) => ({
        ...s,
        allowedResourceIds: [...s.allowedResourceIds, 'food'],
      })),
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
      mealQuantity: 1,
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 1 },
      ],
    };
    const start = accepted(setWorkerTarget(createPlay(stage, { playId: 'meal' }), 'mill-1', 1));
    const busy = tick(
      {
        ...start,
        food: {
          ...start.food,
          residents: start.food.residents.map((r) => ({ ...r, hungryAt: 720 })),
        },
        production: {
          ...start.production,
          inputStock: [{ facilityId: 'mill-1', resourceId: 'wood', quantity: 1 }],
        },
      },
      1,
    );
    const hungry = {
      ...busy,
      food: { ...busy.food, residents: busy.food.residents.map((r) => ({ ...r, hungryAt: 0 })) },
    };
    const working = tick(hungry, 5);
    expect(working.food.tasks).toHaveLength(0);
    expect(working.behavior?.activeUnits[0]?.kind).toBe('wu-08');
    const meal = tick(working, 18);
    expect(meal.food.tasks).toHaveLength(1);
    expect(meal.production.work[0]?.remainingUnits).toBeGreaterThan(0n);
    expect(meal.production.inputStock[0]?.quantity).toBe(1);
    expect(totalQuantity(meal, 'plank')).toBe(0);
    const finished = until(meal, (s) => totalQuantity(s, 'plank') === 1);
    expect(totalQuantity(finished, 'wood')).toBe(0);
    expect(storedQuantity(finished, 'food')).toBe(0);
  });

  it('AC-11 finishes the current unit after reassignment and lets the replacement finish the recipe', () => {
    const base = millStage();
    const stage = {
      ...base,
      residents: [...base.residents, { id: 'resident-2', x: 4, y: 5 }],
      initialLaborEligibility: [
        ...base.initialLaborEligibility,
        { residentId: 'resident-2', eligible: true },
      ],
    };
    const start = accepted(setWorkerTarget(createPlay(stage, { playId: 'relief' }), 'mill-1', 1));
    const loaded = {
      ...start,
      production: {
        ...start.production,
        inputStock: [{ facilityId: 'mill-1', resourceId: 'wood', quantity: 1 }],
      },
    };
    const busy = tick(loaded, 5);
    const relief = {
      ...busy,
      labor: {
        ...busy.labor,
        facilities: busy.labor.facilities.map((f) => ({
          ...f,
          generalAssignedIds: ['resident-2'],
        })),
      },
    };
    expect(tick(relief, 5).behavior?.activeUnits[0]?.residentId).toBe('resident-1');
    const second = tick(relief, 20);
    expect(
      second.behavior?.activeUnits.filter((u) => u.kind === 'wu-08').map((u) => u.residentId),
    ).toEqual(['resident-2']);
    expect(second.production.inputStock[0]?.quantity).toBe(1);
    const result = tick(second, 18);
    expect(totalQuantity(result, 'plank')).toBe(1);
    expect(totalQuantity(result, 'wood')).toBe(totalQuantity(loaded, 'wood') - 1);
  });
  it('AC-10 and AC-11 confirm one processing unit without a second input', () => {
    const staffed = accepted(
      setWorkerTarget(createPlay(millStage(), { playId: 'play-1' }), 'mill-1', 1),
    );
    const loaded: GameState = {
      ...staffed,
      production: {
        ...staffed.production,
        inputStock: [{ facilityId: 'mill-1', resourceId: 'wood', quantity: 1 }],
      },
    };
    const running = advanceProduction(loaded, 1n, 0, false);
    expect(running.production.work).toHaveLength(1);
    expect(running.behavior?.activeUnits.some((unit) => unit.kind === 'wu-08')).toBe(true);
    expect(running.production.inputStock).toEqual([
      { facilityId: 'mill-1', resourceId: 'wood', quantity: 1 },
    ]);
    expect(running.production.outputBuffer).toEqual([]);
    const work = running.production.work[0]!;
    const partial = advanceProduction(running, 1n, 0, false);
    expect(partial.production.inputStock).toEqual(running.production.inputStock);
    expect(partial.production.outputBuffer).toEqual([]);
    expect(partial.production.work[0]?.remainingUnits).toBeLessThan(work.remainingUnits);
    const finished = advanceProduction(partial, work.remainingUnits, work.remainingFraction, false);
    expect(finished.production.outputBuffer).toEqual([
      { facilityId: 'mill-1', resourceId: 'plank', quantity: 1 },
    ]);
    expect(finished.production.inputStock).toEqual([]);
    expect(finished.behavior?.activeUnits.some((unit) => unit.kind === 'wu-08')).toBe(false);
    const again = advanceProduction(finished, work.remainingUnits, 0, false);
    expect(again.production.outputBuffer).toEqual(finished.production.outputBuffer);
    expect(again.production.inputStock).toEqual([]);
  });
});

function forestStage(
  woodQuantity: number,
  residents: { id: string; x: number; y: number }[],
): StageDefinition {
  return {
    ...MVP_STAGE,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'job-unit-fell',
    world: ground(12, 8),
    facilityCatalog: [
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'mill', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'storage-1', kind: 'storage', anchor: { x: 8, y: 2 }, rotation: 0 },
      { id: 'mill-1', kind: 'mill', anchor: { x: 8, y: 4 }, rotation: 0 },
    ],
    residents,
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 8,
        allowedResourceIds: ['wood', 'stone'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'mill', maxWorkers: 1 }],
    initialLaborEligibility: residents.map((resident) => ({
      residentId: resident.id,
      eligible: true,
    })),
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    treeCatalog: [
      {
        speciesId: 'pine',
        growthGameMinutes: 60,
        woodResourceId: 'wood',
        woodQuantity,
        cutsRequired: woodQuantity,
        fruitResourceId: null,
        fruitQuantity: 0,
        fruitRegenGameMinutes: 0,
      },
    ],
  };
}

function withTree(state: GameState, woodCuts = 0): GameState {
  return {
    ...state,
    forestry: {
      ...state.forestry,
      trees: [
        {
          id: 'tree-1',
          x: 4,
          y: 4,
          speciesId: 'pine',
          plantedAt: 0,
          phase: 'mature',
          fruitReadyAt: null,
          cuts: woodCuts,
        },
      ],
    },
  };
}

describe('phase 6 fell and quarry', () => {
  it('times cuts independently of yield and frame count', () => {
    const base = forestStage(1, [{ id: 'resident-1', x: 4, y: 3 }]);
    const stage = {
      ...base,
      treeCatalog: base.treeCatalog.map((t) => ({ ...t, cutsRequired: 2, cutMinutes: 2 })),
    };
    const start = accepted(fellTree(withTree(createPlay(stage, { playId: 'cut' })), 'tree-1'));
    const partial = tick(start, 80);
    expect(partial.forestry.trees[0]?.cuts).toBe(0);
    expect(partial.behavior?.activeUnits[0]?.remainingUnits).toBeGreaterThan(0n);
    const done = tick(partial, 5);
    expect(done.forestry.trees[0]?.cuts).toBe(1);
    expect(tick(start, 85).forestry.trees).toEqual(done.forestry.trees);
    expect(done.forestry.yields).toEqual([]);
  });
  it('AC-03 confirms one fell unit and leaves the rest of the tree', () => {
    const play = withTree(
      createPlay(forestStage(2, [{ id: 'resident-1', x: 4, y: 4 }]), { playId: 'play-1' }),
    );
    const reserved = accepted(fellTree(play, 'tree-1'));
    const walking = {
      ...reserved,
      residents: reserved.residents.map((resident) => ({
        ...resident,
        cell: { x: 1, y: 1 },
        status: 'moving' as const,
        nextCell: { x: 1, y: 2 },
        path: [{ x: 2, y: 2 }],
      })),
    };
    const moved = advanceForestry(walking);
    expect(moved.forestry.trees[0]).toMatchObject({ id: 'tree-1', cuts: 0 });
    expect(moved.forestry.yields).toEqual([]);
    const arrived = finishCut(
      accepted(
        fellTree(
          withTree(
            createPlay(forestStage(2, [{ id: 'resident-1', x: 4, y: 3 }]), { playId: 'play-1' }),
          ),
          'tree-1',
        ),
      ),
    );
    expect(arrived.forestry.trees[0]).toMatchObject({ id: 'tree-1', cuts: 1 });
    expect(arrived.forestry.yields).toEqual([]);
    expect(arrived.forestry.tasks.some((task) => task.purpose === 'fell')).toBe(false);
    const felled = finishCut(
      accepted(
        fellTree(
          withTree(
            createPlay(forestStage(2, [{ id: 'resident-1', x: 4, y: 3 }]), { playId: 'play-1' }),
            1,
          ),
          'tree-1',
        ),
      ),
    );
    expect(felled.forestry.trees).toEqual([]);
    expect(felled.forestry.yields).toEqual([expect.objectContaining({ quantity: 2 })]);
  });

  it('AC-31 leaves reserved wood for a second worker while the cutter eats', () => {
    const base = forestStage(1, [
      { id: 'resident-1', x: 4, y: 3 },
      { id: 'resident-2', x: 1, y: 1 },
    ]);
    const definition = {
      ...base,
      initialMinuteOfDay: 480,
      resourceCatalog: [...base.resourceCatalog, { id: 'food', unitVolume: 1 }],
      storageCatalog: base.storageCatalog.map((s) => ({
        ...s,
        slotCount: 2,
        allowedResourceIds: [...s.allowedResourceIds, 'food'],
      })),
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
      mealQuantity: 1,
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'food', quantity: 1 },
      ],
    };
    const play = withTree(createPlay(definition, { playId: 'handoff' }));
    const queued = accepted(fellTree(play, 'tree-1'));
    const busy = tick(
      {
        ...queued,
        food: {
          ...queued.food,
          residents: queued.food.residents.map((r) => ({ ...r, hungryAt: 720 })),
        },
      },
      1,
    );
    const hungry = {
      ...busy,
      food: {
        ...busy.food,
        residents: busy.food.residents.map((r) =>
          r.residentId === 'resident-1' ? { ...r, hungryAt: 0 } : r,
        ),
      },
    };
    expect(tick(hungry, 20).food.tasks).toHaveLength(0);
    const next = tick(hungry, 45);
    expect(next.food.tasks[0]?.residentId).toBe('resident-1');
    expect(next.forestry.tasks[0]?.residentId).toBe('resident-2');
    expect(next.economy.inboundReservations).toHaveLength(1);
    expect(next.forestry.yields).toHaveLength(1);
    const delivered = until(next, (s) => storedQuantity(s, 'wood') === 1);
    expect(delivered.forestry.yields).toHaveLength(0);
    expect(delivered.economy.inboundReservations).toHaveLength(0);
  });
  it('AC-28 and AC-31 keep one yield when another worker hauls it later', () => {
    const play = withTree(
      createPlay(
        forestStage(1, [
          { id: 'resident-1', x: 4, y: 3 },
          { id: 'resident-2', x: 5, y: 4 },
        ]),
        { playId: 'play-1' },
      ),
    );
    const felled = finishCut(accepted(fellTree(play, 'tree-1')));
    expect(felled.forestry.trees).toEqual([]);
    expect(felled.forestry.yields).toHaveLength(1);
    expect(fellTree(felled, 'tree-1').ok).toBe(false);
    const pileId = felled.forestry.yields[0]!.id;
    const posted = accepted(setWorkerTarget(felled, 'mill-1', 1));
    const left = tick(posted, 1);
    expect(left.forestry.yields.map((pile) => pile.id)).toEqual([pileId]);
    expect(totalQuantity(left, 'wood')).toBe(0);
    const opened = accepted(setWorkerTarget(left, 'mill-1', 0));
    const hauled = until(opened, (state) => state.forestry.yields.length === 0);
    expect(
      storedQuantity(hauled, 'wood') +
        hauled.forestry.carries.reduce((sum, carry) => sum + carry.quantity, 0),
    ).toBe(1);
  });

  it('AC-04 leaves the rock footprint until the last quarry unit', () => {
    const definition: StageDefinition = {
      ...MVP_STAGE,
      workStartMinute: 0,
      workEndMinute: 1_439,
      sleepStartMinute: 0,
      sleepEndMinute: 0,
      stageId: 'job-unit-quarry',
      world: { ...ground(), naturalElements: [{ id: 'rock-1', kind: 'rock', x: 4, y: 4 }] },
      facilityCatalog: [
        { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 8, y: 2 }, rotation: 0 },
      ],
      residents: [{ id: 'resident-1', x: 4, y: 3 }],
      resourceCatalog: [{ id: 'stone', unitVolume: 1 }],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 8,
          allowedResourceIds: ['stone'],
        },
      ],
      initialStorage: [],
      laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
      initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
      gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'stone', naturalKind: 'rock' }],
      initialSources: [
        { id: 'rock-1', x: 4, y: 4, kind: 'rock', resourceId: 'stone', quantity: 2 },
      ],
      constructionCatalog: [],
    };
    const started = tick(
      accepted(setWorkerTarget(createPlay(definition, { playId: 'play-1' }), 'gather-1', 1)),
      1,
    );
    const harder = {
      ...definition,
      initialSources: definition.initialSources.map((s) => ({ ...s, unitsPerStone: 2 })),
    };
    const opening = accepted(
      setWorkerTarget(createPlay(harder, { playId: 'hard-rock' }), 'gather-1', 1),
    );
    const first = tick(opening, 43);
    expect(first.logistics.sources[0]).toMatchObject({ quantity: 2, quarryProgress: 1 });
    expect(first.economy.recoveries).toHaveLength(0);
    const second = tick(first, 42);
    expect(second.logistics.sources[0]).toMatchObject({ quantity: 1, quarryProgress: 0 });
    expect(second.logistics.sources).toEqual(tick(opening, 85).logistics.sources);
    expect(started.logistics.activities[0]?.phase).toBe('gathering');
    expect(started.behavior?.activeUnits.some((unit) => unit.kind === 'wu-04')).toBe(true);
    expect(started.logistics.sources[0]).toMatchObject({ id: 'rock-1', x: 4, y: 4, quantity: 2 });
    const released = tick(accepted(setWorkerTarget(started, 'gather-1', 0)), 42);
    expect(released.logistics.sources[0]?.quantity).toBe(1);
    expect(released.behavior?.activeUnits.some((u) => u.kind === 'wu-04')).toBe(false);
    const once = tick(started, 42);
    expect(once.economy.inboundReservations).toContainEqual(started.economy.inboundReservations[0]);
    expect(once.logistics.recoveryHauls[0]?.id).toBe(started.logistics.activities[0]?.id);
    expect(once.logistics.sources[0]).toMatchObject({ id: 'rock-1', x: 4, y: 4, quantity: 1 });
    expect(once.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: 'stone', quantity: 1, x: 4, y: 4 }),
    ]);
    expect(once.logistics.carries).toEqual([]);
    const gone = until(once, (state) => state.logistics.sources.length === 0);
    expect(once.world.naturalElements).toHaveLength(1);
    expect(gone.world.naturalElements).toHaveLength(0);
    expect(gone.logistics.sources).toEqual([]);
    const stone =
      gone.economy.recoveries.reduce((sum, goods) => sum + goods.quantity, 0) +
      gone.logistics.carries.reduce((sum, carry) => sum + carry.quantity, 0) +
      storedQuantity(gone, 'stone');
    expect(stone).toBe(2);
  });
});

describe('phase 7 field units and pots', () => {
  it('AC-12 finishes an open sow after the shift and then grows alone', () => {
    const definition: StageDefinition = {
      ...MVP_STAGE,
      stageId: 'job-unit-sow',
      world: ground(12, 8),
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [],
      residents: [{ id: 'resident-1', x: 2, y: 2 }],
      resourceCatalog: [{ id: 'food', unitVolume: 1 }],
      storageCatalog: [],
      initialStorage: [],
      laborCatalog: [],
      initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
      gatheringCatalog: [],
      initialSources: [],
      constructionCatalog: [],
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 60, yieldQuantity: 1 },
      ],
    };
    const reserved = accepted(
      sowCrop(
        accepted(
          registerPlot(createPlay(definition, { playId: 'play-1' }), {
            plotId: 'plot-1',
            x: 2,
            y: 6,
          }),
        ),
        {
          plotId: 'plot-1',
          cropId: 'grain',
        },
      ),
    );
    const started = tick(at(reserved, 8 * 60), 1);
    expect(queryPlot(started, 'plot-1')?.phase).toBe('empty');
    expect(started.agriculture.tasks[0]?.residentId).toBe('resident-1');
    const sown = until(
      at(started, 17 * 60),
      (state) => queryPlot(state, 'plot-1')?.phase === 'growing',
    );
    expect(sown.time.minuteOfDay).toBeGreaterThanOrEqual(17 * 60);
    const sownAt = queryPlot(sown, 'plot-1')?.sownAt ?? sown.time.minuteOfDay;
    const alone = advanceAgriculture(
      {
        ...at(sown, sownAt + 60),
        residents: [],
      },
      false,
    );
    expect(queryPlot(alone, 'plot-1')?.phase).toBe('mature');
    expect(alone.residents).toEqual([]);
  });

  it('AC-14 grows each pot after the worker leaves', () => {
    const definition: StageDefinition = {
      ...MVP_STAGE,
      workStartMinute: 0,
      workEndMinute: 1_439,
      sleepStartMinute: 0,
      sleepEndMinute: 0,
      stageId: 'job-unit-pot',
      world: ground(6, 6),
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [],
      residents: [{ id: 'resident-1', x: 2, y: 2 }],
      resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
      storageCatalog: [],
      initialStorage: [],
      laborCatalog: [],
      initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
      gatheringCatalog: [],
      initialSources: [],
      constructionCatalog: [],
      treeCatalog: [
        {
          speciesId: 'pine',
          growthGameMinutes: 30,
          woodResourceId: 'wood',
          woodQuantity: 1,
          fruitResourceId: null,
          fruitQuantity: 0,
          fruitRegenGameMinutes: 0,
        },
      ],
    };
    const pot = placePot(createPlay(definition, { playId: 'play-1' }), {
      id: 'pot-1',
      x: 2,
      y: 2,
      phase: 'empty',
      speciesId: null,
      sownAt: null,
    });
    const queued = accepted(sowPot(at(pot, 8 * 60), 'pot-1', 'pine'));
    const office = {
      ...definition,
      initialMinuteOfDay: 480,
      facilityCatalog: [
        ...definition.facilityCatalog,
        { kind: 'forestry-office', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [
        { id: 'office', kind: 'forestry-office', anchor: { x: 4, y: 4 }, rotation: 0 as const },
      ],
      laborCatalog: [{ facilityKind: 'forestry-office', maxWorkers: 1 }],
    };
    const open = accepted(
      sowPot(
        placePot(createPlay(office, { playId: 'office' }), pot.nursery!.pots[0]!),
        'pot-1',
        'pine',
      ),
    );
    expect(advanceNursery(open).nursery?.pots[0]?.phase).toBe('empty');
    const assigned = accepted(setWorkerTarget(open, 'office', 1));
    expect(advanceNursery({ ...assigned, workplaceVisits: [] }).nursery?.pots[0]?.phase).toBe(
      'empty',
    );
    const dressed = {
      ...assigned,
      workplaceVisits: [
        {
          id: 'resident-1',
          facilityId: 'office',
          entered: 480,
          door: { x: 4, y: 3 },
          inside: { x: 4, y: 4 },
          ready: true,
        },
      ],
    };
    expect(advanceNursery(dressed).nursery?.pots[0]?.phase).toBe('growing');
    expect(sowPot(queued, 'pot-1', 'pine').ok).toBe(false);
    expect(
      advanceNursery({ ...queued, labor: { ...queued.labor, eligibility: [] } }).nursery?.pots[0]
        ?.phase,
    ).toBe('empty');
    expect(
      advanceNursery({ ...at(queued, 18 * 60), stage: { ...queued.stage, workEndMinute: 17 * 60 } })
        .nursery?.tasks[0]?.residentId,
    ).toBeNull();
    const sown = advanceNursery(queued);
    expect(sown.nursery?.pots[0]).toMatchObject({ phase: 'growing', speciesId: 'pine' });
    expect(sown.nursery?.tasks).toEqual([]);
    const left = advanceNursery({ ...at(sown, 8 * 60 + 30), residents: [] });
    expect(left.nursery?.pots[0]?.phase).toBe('ready');
    expect(totalQuantity(left, 'wood')).toBe(0);
    expect(left.economy.storage).toEqual([]);
  });

  it('AC-15 replans or returns a seedling and does not plant twice', () => {
    const definition: StageDefinition = {
      ...MVP_STAGE,
      workStartMinute: 0,
      workEndMinute: 1_439,
      sleepStartMinute: 0,
      sleepEndMinute: 0,
      stageId: 'job-unit-seedling',
      world: ground(4, 4),
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [],
      residents: [{ id: 'resident-1', x: 0, y: 0 }],
      resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
      storageCatalog: [],
      initialStorage: [],
      laborCatalog: [],
      initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
      gatheringCatalog: [],
      initialSources: [],
      constructionCatalog: [],
      treeCatalog: [
        {
          speciesId: 'pine',
          growthGameMinutes: 1,
          woodResourceId: 'wood',
          woodQuantity: 1,
          fruitResourceId: null,
          fruitQuantity: 0,
          fruitRegenGameMinutes: 0,
        },
      ],
    };
    const ready = placePot(createPlay(definition, { playId: 'play-1' }), {
      id: 'pot-1',
      x: 0,
      y: 0,
      phase: 'ready',
      speciesId: 'pine',
      sownAt: null,
    });
    const claimed = accepted(plantSeedling(ready, 'pot-1', 1, 1));
    expect(plantSeedling(claimed, 'pot-1', 2, 2).ok).toBe(false);
    const blocked = settleSeedling(
      yieldWanderToWork(accepted(plantSeedling(ready, 'pot-1', 99, 99))),
    );
    expect(blocked.forestry.trees).toHaveLength(1);
    expect(blocked.forestry.trees[0]).not.toMatchObject({ x: 0, y: 0 });
    const regrown = until(
      accepted(sowPot(blocked, 'pot-1', 'pine')),
      (s) => s.nursery?.pots[0]?.phase === 'ready',
    );
    const replanted = until(
      accepted(plantSeedling(regrown, 'pot-1', 2, 2)),
      (s) => s.forestry.trees.length === 2,
    );
    expect(new Set(replanted.forestry.trees.map((t) => t.id)).size).toBe(2);
    const again = advanceNursery(blocked);
    expect(again.forestry.trees).toHaveLength(1);
    expect(again.nursery?.carries).toEqual([]);
    expect(totalQuantity(again, 'wood')).toBe(0);

    const crowded = placePot(
      {
        ...createPlay(
          {
            ...definition,
            world: {
              ...ground(1, 1),
            },
            residents: [{ id: 'resident-1', x: 0, y: 0 }],
          },
          { playId: 'play-1' },
        ),
        forestry: {
          ...createPlay(definition, { playId: 'play-2' }).forestry,
          trees: [
            {
              id: 'tree-old',
              x: 0,
              y: 0,
              speciesId: 'pine',
              plantedAt: 0,
              phase: 'mature',
              fruitReadyAt: null,
            },
          ],
        },
      },
      { id: 'pot-1', x: 0, y: 0, phase: 'ready', speciesId: 'pine', sownAt: null },
    );
    const returned = advanceNursery(
      advanceNursery(accepted(plantSeedling(crowded, 'pot-1', 0, 0))),
    );
    expect(returned.forestry.trees.map((tree) => tree.id)).toEqual(['tree-old']);
    expect(returned.nursery?.pots[0]).toMatchObject({ phase: 'ready', speciesId: 'pine' });
    expect(returned.nursery?.carries).toEqual([]);
  });
});

function finishCut(state: GameState) {
  const started = advanceForestry(state);
  const cut = started.forestry.tasks.find((t) => t.cut)?.cut;
  if (!cut) return started;
  return advanceForestry(started, false, cut.units, cut.fraction);
}
