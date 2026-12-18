import { describe, expect, it } from 'vitest';

import { registerPlot } from '../agriculture/commands';
import { queryPlot } from '../agriculture/query';
import { placeFacility } from '../construction/commands';
import { storedQuantity, totalQuantity } from '../economy/query';
import { homeApproach } from '../housing/assign';
import { setWorkerTarget } from '../labor/commands';
import { remainingSourceQuantity } from '../logistics/query';
import { advance } from '../time/advance';
import { setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { readSimulationMetrics, resetSimulationMetrics } from './metrics';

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

function repeat(state: GameState, deltaMs: number, times: number): GameState {
  let current = state;

  for (let index = 0; index < times; index += 1) {
    current = tick(current, deltaMs);
  }

  return current;
}

function gatherStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'slice-gather',
    world: ground(),
    initialMinuteOfDay: 8 * 60,
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 3 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 4,
        slotCapacityVolume: 8,
        allowedResourceIds: ['wood', 'food', 'stone'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 3 }],
    lifeWanderRadius: 0,
  };
}

function staffedGather(): GameState {
  return accepted(setWorkerTarget(createPlay(gatherStage(), { playId: 'play-1' }), 'gather-1', 1));
}

function gatherPicture(state: GameState) {
  return {
    day: state.time.day,
    minute: state.time.minuteOfDay,
    cell: state.residents[0]?.cell,
    status: state.residents[0]?.status,
    phase: state.logistics.activities.map((activity) => activity.phase),
    source: remainingSourceQuantity(state, 'wood'),
    carries: state.logistics.carries.map((carry) => carry.quantity),
    reservations: state.economy.inboundReservations.length,
    stored: totalQuantity(state, 'wood'),
    assigned: state.labor.facilities[0]?.generalAssignedIds.slice() ?? [],
  };
}

describe('AC-25 split advances', () => {
  it('preserves the complete time budget past ten thousand positive slices', () => {
    const origin = createPlay(
      { ...gatherStage(), residents: [], initialLaborEligibility: [] },
      { playId: 'long' },
    );
    const result = tick(origin, 12 * 60000);
    expect(result.time.day).toBe(origin.time.day + 12);
    expect(result.time.minuteOfDay).toBe(origin.time.minuteOfDay);
  });

  it('keeps a diner walking to food while the other worker starts gathering', () => {
    const base = gatherStage();
    const start = createPlay(
      {
        ...base,
        residents: [...base.residents, { id: 'resident-2', x: 3, y: 4 }],
        initialLaborEligibility: [
          ...base.initialLaborEligibility,
          { residentId: 'resident-2', eligible: true },
        ],
        foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 120 }],
        mealQuantity: 1,
        initialFood: [
          { residentId: 'resident-1', hungryAt: 480, lastMealAt: 480 },
          { residentId: 'resident-2', hungryAt: 900, lastMealAt: 480 },
        ],
        initialStorage: [
          { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 1 },
        ],
      },
      { playId: 'mixed' },
    );
    const staffed = accepted(setWorkerTarget(start, 'gather-1', 2));
    const result = tick(staffed, 10);
    expect(result.food.tasks.map((t) => t.residentId)).toEqual(['resident-1']);
    expect(result.logistics.activities.map((t) => t.residentId)).toEqual(['resident-2']);
    expect(result.residents.find((r) => r.id === 'resident-1')?.status).toBe('moving');
  });

  it.each([6000, 12000, 20000])(
    'keeps work after changing clothes independent of frame size (%i ms)',
    (ms) => {
      const origin = accepted(
        setWorkerTarget(
          createPlay({ ...gatherStage(), workplaceEntry: true }, { playId: 'commute' }),
          'gather-1',
          1,
        ),
      );
      const whole = tick(origin, ms);
      const accelerated = repeat(accepted(setSpeed(origin, 4)), ms / 80, 20);
      expect(gatherPicture(accelerated)).toEqual(gatherPicture(whole));
      expect(accelerated.residents).toEqual(whole.residents);
      expect(accelerated.economy).toEqual(whole.economy);
      expect(accelerated.workplaceVisits).toEqual(whole.workplaceVisits);
      for (const count of [20, 100]) {
        const split = repeat(origin, ms / count, count);
        expect(gatherPicture(split)).toEqual(gatherPicture(whole));
        expect(split.residents).toEqual(whole.residents);
        expect(split.workplaceVisits).toEqual(whole.workplaceVisits);
        expect(split.economy).toEqual(whole.economy);
      }
      if (ms >= 12000) expect(remainingSourceQuantity(whole, 'wood')).toBeLessThan(3);
    },
  );
  it.each([1019, 925, 920, 910])(
    'finishes an existing commute started at minute %i, then clocks out',
    (start) => {
      let state = accepted(
        setWorkerTarget(
          createPlay(
            { ...gatherStage(), initialMinuteOfDay: start, workplaceEntry: true },
            { playId: 'late' },
          ),
          'gather-1',
          1,
        ),
      );
      let returned = false,
        entered = false;
      for (let n = 0; n < 300; n++) {
        state = tick(state, 42);
        if (state.uniformReturns?.length) returned = true;
        else if (state.workplaceVisits?.length) entered = true;
        if (returned && !state.uniformReturns?.length) break;
      }
      expect(entered && returned).toBe(true);
      expect(state.behavior?.sessions).toEqual([]);
      expect(state.uniformReturns).toEqual([]);
      expect(state.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
      expect(remainingSourceQuantity(state, 'wood')).toBe(3);
    },
  );
  it('does not start a newly assigned commute after the shift', () => {
    const origin = accepted(
      setWorkerTarget(
        createPlay(
          { ...gatherStage(), initialMinuteOfDay: 1021, workplaceEntry: true },
          { playId: 'after' },
        ),
        'gather-1',
        1,
      ),
    );
    const later = tick(origin, 6000);
    expect(later.commutes).toEqual([]);
    expect(later.workplaceVisits).toEqual([]);
    expect(later.residents[0]?.cell).toEqual(origin.residents[0]?.cell);
  });

  it('keeps one assigned gather identical for 800ms, two 400ms steps, and twenty 40ms steps', () => {
    const origin = staffedGather();
    const once = gatherPicture(tick(origin, 800));
    const twice = gatherPicture(repeat(origin, 400, 2));
    const twenty = gatherPicture(repeat(origin, 40, 20));
    expect(twice).toEqual(once);
    expect(twenty).toEqual(once);
  });

  it('keeps one assigned gather identical for 12000ms and twenty 600ms steps', () => {
    const origin = staffedGather();
    expect(gatherPicture(repeat(origin, 600, 20))).toEqual(gatherPicture(tick(origin, 12_000)));
  });

  it('splits a build, a sawmill, a crop, and a tree the same way as one advance', () => {
    const build = accepted(
      placeFacility(
        accepted(
          setWorkerTarget(
            createPlay(
              {
                ...MVP_STAGE,
                stageId: 'slice-build',
                world: ground(),
                initialMinuteOfDay: 8 * 60,
                workStartMinute: 0,
                workEndMinute: 1_439,
                sleepStartMinute: 0,
                sleepEndMinute: 0,
                facilityCatalog: [
                  { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
                  { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
                  { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
                ],
                initialFacilities: [
                  {
                    id: 'workshop-1',
                    kind: 'builders-workshop',
                    anchor: { x: 0, y: 0 },
                    rotation: 0,
                  },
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
                  {
                    facilityId: 'storage-1',
                    slotId: 'storage-1:slot-1',
                    resourceId: 'wood',
                    quantity: 4,
                  },
                ],
                laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 1 }],
                initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
                constructionCatalog: [
                  { facilityKind: 'test-build', resourceId: 'wood', quantity: 1 },
                ],
                lifeWanderRadius: 0,
              },
              { playId: 'build' },
            ),
            'workshop-1',
            1,
          ),
        ),
        { kind: 'test-build', anchor: { x: 4, y: 6 }, rotation: 0 },
      ),
    );
    const buildPicture = (state: GameState) => ({
      minute: state.time.minuteOfDay,
      orders: state.construction.orders.length,
      work: state.constructionProgress.work.map((item) => item.remainingUnits.toString()),
      carries: state.constructionProgress.carries.length,
      wood: totalQuantity(state, 'wood'),
    });
    expect(buildPicture(repeat(build, 500, 4))).toEqual(buildPicture(tick(build, 2_000)));

    const mill = accepted(
      setWorkerTarget(
        createPlay(
          {
            ...MVP_STAGE,
            stageId: 'slice-mill',
            world: ground(),
            initialMinuteOfDay: 8 * 60,
            workStartMinute: 0,
            workEndMinute: 1_439,
            sleepStartMinute: 0,
            sleepEndMinute: 0,
            facilityCatalog: [
              { kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false },
              { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
            ],
            initialFacilities: [
              { id: 'mill-1', kind: 'test-mill', anchor: { x: 0, y: 0 }, rotation: 0 },
              { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
            ],
            residents: [{ id: 'resident-1', x: 4, y: 1 }],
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
              {
                facilityId: 'storage-1',
                slotId: 'storage-1:slot-1',
                resourceId: 'wood',
                quantity: 2,
              },
            ],
            laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 1 }],
            initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
            productionCatalog: [
              {
                facilityKind: 'test-mill',
                jobId: 'dev-saw',
                inputs: [{ resourceId: 'wood', quantity: 1 }],
                outputs: [{ resourceId: 'plank', quantity: 1 }],
                outputCapacity: 1,
              },
            ],
            lifeWanderRadius: 0,
          },
          { playId: 'mill' },
        ),
        'mill-1',
        1,
      ),
    );
    const millPicture = (state: GameState) => ({
      minute: state.time.minuteOfDay,
      tasks: state.production.tasks.map((task) => task.phase),
      carries: state.production.carries.length,
      wood: totalQuantity(state, 'wood'),
      plank: totalQuantity(state, 'plank'),
    });
    expect(millPicture(repeat(mill, 500, 4))).toEqual(millPicture(tick(mill, 2_000)));

    const grown = createPlay(
      {
        ...MVP_STAGE,
        stageId: 'slice-grow',
        world: ground(),
        initialMinuteOfDay: 8 * 60,
        initialFacilities: [],
        initialStorage: [],
        storageCatalog: [],
        residents: [{ id: 'resident-1', x: 1, y: 1 }],
        cropCatalog: [
          { cropId: 'grain', resourceId: 'food', growthGameMinutes: 60, yieldQuantity: 1 },
        ],
        treeCatalog: [
          {
            speciesId: 'pine',
            growthGameMinutes: 60,
            woodResourceId: 'wood',
            woodQuantity: 1,
            fruitResourceId: null,
            fruitQuantity: 0,
            fruitRegenGameMinutes: 0,
          },
        ],
        lifeWanderRadius: 0,
      },
      { playId: 'grow' },
    );
    const registered = accepted(registerPlot(grown, { plotId: 'plot-1', x: 2, y: 2 }));
    const seeded: GameState = {
      ...registered,
      agriculture: {
        ...registered.agriculture,
        plots: registered.agriculture.plots.map((plot) =>
          plot.id === 'plot-1'
            ? { ...plot, phase: 'growing' as const, cropId: 'grain', sownAt: 8 * 60 }
            : plot,
        ),
      },
      forestry: {
        ...grown.forestry,
        trees: [
          {
            id: 'tree-1',
            x: 6,
            y: 6,
            speciesId: 'pine',
            plantedAt: 8 * 60,
            phase: 'growing',
            fruitReadyAt: null,
          },
        ],
      },
    };
    const growPicture = (state: GameState) =>
      `${queryPlot(state, 'plot-1')?.phase}:${state.forestry.trees[0]?.phase}`;
    expect(growPicture(repeat(seeded, 1_500, 2))).toBe(growPicture(tick(seeded, 3_000)));
  });
});

describe('shift boundaries', () => {
  it('finishes a gather that is already running at 16:59 and does not start another', () => {
    let current = staffedGather();

    for (
      let step = 0;
      step < 40 &&
      current.logistics.activities.length === 0 &&
      current.logistics.carries.length === 0;
      step += 1
    ) {
      current = tick(current, 200);
    }

    expect(current.logistics.activities.length + current.logistics.carries.length).toBeGreaterThan(
      0,
    );
    current = {
      ...current,
      time: {
        ...current.time,
        minuteOfDay: 16 * 60 + 59,
        accumulatorUnits: 0n,
        accumulatorFraction: 0,
      },
    };
    const sourceBefore = remainingSourceQuantity(current, 'wood');
    const finished = tick(current, 2_000);
    expect(finished.time.minuteOfDay).toBeGreaterThanOrEqual(17 * 60);
    expect(remainingSourceQuantity(finished, 'wood')).toBeLessThanOrEqual(sourceBefore);
    expect(finished.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
    const held = remainingSourceQuantity(finished, 'wood');
    const later = tick(finished, 5_000);
    expect(remainingSourceQuantity(later, 'wood')).toBe(held);
    expect(later.time.minuteOfDay).toBeGreaterThanOrEqual(17 * 60);
  });

  it('finishes a build timer that is already running at 16:59', () => {
    const running = waitForBuild(buildOrigin());
    const before = running.constructionProgress.work[0]?.remainingUnits ?? 0n;
    expect(before).toBeGreaterThan(0n);
    const atShift = atMinute(running, 16 * 60 + 59);
    const later = tick(atShift, 2_000);
    const after = later.constructionProgress.work[0]?.remainingUnits;
    expect(later.time.minuteOfDay).toBeGreaterThanOrEqual(17 * 60);
    expect(
      later.construction.orders.length < atShift.construction.orders.length ||
        (after ?? 0n) < before,
    ).toBe(true);
    expect(later.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
  });

  it('finishes a build timer that is already running at 22:59', () => {
    const running = waitForBuild(buildOrigin());
    const before = running.constructionProgress.work[0]?.remainingUnits ?? 0n;
    const atNight = atMinute(running, 22 * 60 + 59);
    const later = tick(atNight, 2_000);
    const after = later.constructionProgress.work[0]?.remainingUnits;
    expect(later.time.minuteOfDay).toBeGreaterThanOrEqual(23 * 60);
    expect(
      later.construction.orders.length < atNight.construction.orders.length ||
        (after ?? 0n) < before,
    ).toBe(true);
  });

  it('deposits a haul already walking at 23:00, starts no new gather, and goes home', () => {
    let current = housedGather();

    for (let step = 0; step < 240 && current.logistics.carries.length === 0; step += 1) {
      current = tick(current, 200);
    }

    expect(current.logistics.carries.length).toBeGreaterThan(0);
    const carried = current.logistics.carries.reduce((sum, carry) => sum + carry.quantity, 0);
    const storedBefore = storedQuantity(current, 'wood');
    const totalBefore = totalQuantity(current, 'wood');
    const sourceBefore = remainingSourceQuantity(current, 'wood');
    const crossing = tick(atMinute(current, 22 * 60 + 59), 50);
    expect(crossing.time.minuteOfDay).toBeGreaterThanOrEqual(23 * 60);
    expect(crossing.logistics.carries.reduce((sum, carry) => sum + carry.quantity, 0)).toBe(
      carried,
    );
    expect(crossing.residents[0]?.status).toBe('moving');
    expect(remainingSourceQuantity(crossing, 'wood')).toBe(sourceBefore);

    let deposited = crossing;

    for (let step = 0; step < 40 && deposited.logistics.carries.length > 0; step += 1) {
      deposited = tick(deposited, 2_000);
    }

    expect(deposited.logistics.carries).toEqual([]);
    expect(storedQuantity(deposited, 'wood')).toBe(storedBefore + carried);
    expect(totalQuantity(deposited, 'wood')).toBe(totalBefore);
    expect(remainingSourceQuantity(deposited, 'wood')).toBe(sourceBefore);
    const held = tick(deposited, 5_000);
    expect(remainingSourceQuantity(held, 'wood')).toBe(sourceBefore);
    expect(held.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);

    let home = held;

    for (let step = 0; step < 80 && home.life.residents[0]?.kind !== 'indoor-sleep'; step += 1) {
      home = tick(home, 500);
    }

    expect(home.life.residents[0]?.kind).toBe('indoor-sleep');
    expect(home.residents[0]?.cell).toEqual(homeApproach(home, 'resident-1'));
    expect(home.uniformReturns ?? []).toEqual([]);
    expect(remainingSourceQuantity(home, 'wood')).toBe(sourceBefore);
  });
});

function atMinute(state: GameState, minuteOfDay: number): GameState {
  return {
    ...state,
    time: {
      ...state.time,
      minuteOfDay,
      accumulatorUnits: 0n,
      accumulatorFraction: 0,
    },
  };
}

function buildOrigin(): GameState {
  return accepted(
    placeFacility(
      accepted(
        setWorkerTarget(
          createPlay(
            {
              ...gatherStage(),
              stageId: 'slice-build-boundary',
              facilityCatalog: [
                { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
                { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
                { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
              ],
              initialFacilities: [
                {
                  id: 'workshop-1',
                  kind: 'builders-workshop',
                  anchor: { x: 1, y: 1 },
                  rotation: 0,
                },
                { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
              ],
              residents: [{ id: 'resident-1', x: 1, y: 1 }],
              laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 1 }],
              constructionCatalog: [
                { facilityKind: 'test-build', resourceId: 'wood', quantity: 1 },
              ],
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
                {
                  facilityId: 'storage-1',
                  slotId: 'storage-1:slot-1',
                  resourceId: 'wood',
                  quantity: 4,
                },
              ],
              gatheringCatalog: [],
              initialSources: [],
            },
            { playId: 'build-boundary' },
          ),
          'workshop-1',
          1,
        ),
      ),
      { kind: 'test-build', anchor: { x: 1, y: 2 }, rotation: 0 },
    ),
  );
}

function waitForBuild(origin: GameState): GameState {
  let current = origin;

  for (
    let step = 0;
    step < 400 &&
    current.construction.orders.length > 0 &&
    current.constructionProgress.work.length === 0;
    step += 1
  ) {
    current = tick(current, 40);
  }

  expect(current.constructionProgress.work.length).toBeGreaterThan(0);
  return current;
}

function housedGather(): GameState {
  return accepted(
    setWorkerTarget(
      createPlay(
        {
          ...gatherStage(),
          stageId: 'slice-night-haul',
          workplaceEntry: true,
          facilityCatalog: [
            { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
            { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
            { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
          ],
          initialFacilities: [
            { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
            { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
            { id: 'house-1', kind: 'house', anchor: { x: 9, y: 1 }, rotation: 0 },
          ],
          housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
          housingSeed: 1,
        },
        { playId: 'night-haul' },
      ),
      'gather-1',
      1,
    ),
  );
}

describe('product decisions', () => {
  it('runs the common decision while a real resident is working', () => {
    resetSimulationMetrics();
    tick(staffedGather(), 800);
    expect(readSimulationMetrics().decisionPasses).toBeGreaterThan(0);
  });
});

describe('work and life handoffs', () => {
  function hungryDuring(s: GameState): GameState {
    return {
      ...s,
      food: { ...s.food, residents: s.food.residents.map((r) => ({ ...r, hungryAt: 0 })) },
    };
  }
  function opening(visits: boolean) {
    return accepted(
      setWorkerTarget(
        createPlay(
          {
            ...gatherStage(),
            workplaceEntry: visits,
            initialFood: [{ residentId: 'resident-1', lastMealAt: 480, hungryAt: 960 }],
            foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
            mealQuantity: 1,
            initialStorage: [
              {
                facilityId: 'storage-1',
                slotId: 'storage-1:slot-1',
                resourceId: 'food',
                quantity: 2,
              },
            ],
          },
          { playId: 'work-meal' },
        ),
        'gather-1',
        1,
      ),
    );
  }
  it('AC-02 completes entry and changes clothes before eating', () => {
    let s = hungryDuring(tick(opening(true), 1));
    expect(s.commutes).toHaveLength(1);
    for (let i = 0; i < 250 && !s.food.tasks.length; i++) s = tick(s, 42);
    expect(s.workplaceVisits?.[0]?.ready).toBe(true);
    expect(s.food.tasks).toHaveLength(1);
    expect(s.logistics.activities).toHaveLength(0);
  });
  it('AC-24 AC-32 delivers once before eating after simultaneous unassignment and hunger', () => {
    let s = opening(false);
    for (let i = 0; i < 100 && !s.logistics.carries.length; i++) s = tick(s, 20);
    expect(s.logistics.carries).toHaveLength(1);
    s = accepted(setWorkerTarget(hungryDuring(s), 'gather-1', 0));
    for (let i = 0; i < 200 && s.logistics.carries.length; i++) {
      expect(s.food.tasks).toHaveLength(0);
      expect(storedQuantity(s, 'food')).toBe(2);
      s = tick(s, 42);
    }
    expect(storedQuantity(s, 'wood')).toBe(1);
    expect(remainingSourceQuantity(s, 'wood')).toBe(2);
    expect(storedQuantity(tick(s, 500), 'food')).toBe(1);
    expect(s.economy.inboundReservations).toHaveLength(0);
  });
});
