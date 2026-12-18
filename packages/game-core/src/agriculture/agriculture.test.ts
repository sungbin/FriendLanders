import { advanceAgriculture } from './progress';
import { yieldWanderToWork } from '../life/advance';
import { describe, expect, it } from 'vitest';

import { placeFacility, placeRoad } from '../construction/commands';
import { consumeStored } from '../economy/commands';
import { storedQuantity, totalQuantity } from '../economy/query';
import { setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { pause, setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { queryFoodResident } from '../food/sources';
import { harvestCrop, registerPlot, sowCrop } from './commands';
import { fieldYieldQuantity, queryPlot } from './query';

function ground(width = 12, height = 8): WorldDefinition {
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

function stage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    // These fixtures stay on duty. The shift itself is covered in labor/schedule.test.ts.
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'agriculture-fixture',
    world: ground(),
    facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
    initialFacilities: [],
    residents: [{ id: 'resident-1', x: 2, y: 3 }],
    resourceCatalog: [
      { id: 'food', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
      { id: 'wood', unitVolume: 1 },
    ],
    storageCatalog: [],
    initialStorage: [],
    laborCatalog: [],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [],
    foodCatalog: [],
    mealQuantity: 0,
    cropCatalog: [{ cropId: 'grain', resourceId: 'food', growthGameMinutes: 60, yieldQuantity: 1 }],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function at(state: GameState, minuteOfDay: number, day = 1): GameState {
  return {
    ...state,
    time: { ...state.time, day, minuteOfDay, accumulatorUnits: 0n, accumulatorFraction: 0 },
  };
}

function accepted(result: CommandResult): GameState {
  expect(result.ok).toBe(true);
  return result.state;
}

function paint(
  definition: StageDefinition,
  x: number,
  y: number,
  kind: string,
  buildable: boolean,
  walkable: boolean,
): StageDefinition {
  const terrain = definition.world.terrain.map((cell) => ({ ...cell }));
  terrain[y * definition.world.width + x] = { kind, buildable, walkable };
  return { ...definition, world: { ...definition.world, terrain } };
}

function sowAdjacent(state: GameState, growth = 60): GameState {
  const registered = accepted(registerPlot(state, { plotId: 'plot-1', x: 2, y: 2 }));
  const reserved = accepted(sowCrop(registered, { plotId: 'plot-1', cropId: 'grain' }));
  const sown = advance(reserved, 1).state;
  expect(queryPlot(sown, 'plot-1')?.phase).toBe('growing');
  expect(queryPlot(sown, 'plot-1')?.sownAt).toBe(
    (sown.time.day - 1) * sown.stage.ticksPerDay + sown.time.minuteOfDay,
  );
  expect(sown.stage.cropCatalog[0]?.growthGameMinutes).toBe(growth);
  return sown;
}

describe('agriculture loop', () => {
  it('leaves the MVP city without plots or extra stock', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.cropCatalog).toEqual([]);
    expect(mvp.agriculture.plots).toEqual([]);
    expect(totalQuantity(mvp, 'wood')).toBe(24);
    expect(totalQuantity(mvp, 'stone')).toBe(16);
    expect(totalQuantity(mvp, 'food')).toBe(8);

    const later = advance(mvp, 20_000).state;
    expect(later.agriculture.plots).toEqual([]);
    expect(totalQuantity(later, 'wood')).toBe(24);
    expect(totalQuantity(later, 'food')).toBe(8);
    expect(registerPlot(later, { plotId: 'plot-1', x: 4, y: 4 }).state).toBe(later);
  });

  it('rejects water, restricted ground, facilities, orders, roads, natural elements, and a second plot', () => {
    let definition = paint(stage(), 0, 0, 'water', false, false);
    definition = paint(definition, 0, 1, 'restricted', false, true);
    definition = {
      ...definition,
      facilityCatalog: [
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'shed', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [{ id: 'shed-1', kind: 'shed', anchor: { x: 1, y: 1 }, rotation: 0 }],
      world: {
        ...definition.world,
        naturalElements: [{ id: 'tree-1', x: 3, y: 3, kind: 'unspecified' }],
      },
    };
    const started = play(definition);
    const elements = started.world.naturalElements.map((element) => element.id);

    expect(registerPlot(started, { plotId: 'water', x: 0, y: 0 }).state).toBe(started);
    expect(registerPlot(started, { plotId: 'restricted', x: 0, y: 1 }).state).toBe(started);
    expect(registerPlot(started, { plotId: 'shed', x: 1, y: 1 }).state).toBe(started);
    expect(registerPlot(started, { plotId: 'natural', x: 3, y: 3 }).state).toBe(started);
    expect(started.world.naturalElements.map((element) => element.id)).toEqual(elements);

    const ordered = accepted(
      placeFacility(started, { kind: 'shed', anchor: { x: 4, y: 1 }, rotation: 0 }),
    );
    expect(registerPlot(ordered, { plotId: 'order', x: 4, y: 1 }).state).toBe(ordered);
    const road = accepted(placeRoad(ordered, { x: 5, y: 1 }));
    expect(registerPlot(road, { plotId: 'road', x: 5, y: 1 }).state).toBe(road);

    const plot = accepted(registerPlot(road, { plotId: 'plot-1', x: 2, y: 2 }));
    expect(registerPlot(plot, { plotId: 'plot-2', x: 2, y: 2 }).state).toBe(plot);
    expect(plot.agriculture.plots).toHaveLength(1);
  });

  it('keeps one reservation per plot and one resident per reservation', () => {
    const definition = stage({
      residents: [
        { id: 'resident-1', x: 0, y: 0 },
        { id: 'resident-2', x: 0, y: 1 },
      ],
      initialLaborEligibility: [
        { residentId: 'resident-1', eligible: true },
        { residentId: 'resident-2', eligible: true },
      ],
    });
    const registered = accepted(registerPlot(play(definition), { plotId: 'plot-1', x: 2, y: 2 }));
    const first = accepted(sowCrop(registered, { plotId: 'plot-1', cropId: 'grain' }));
    expect(sowCrop(first, { plotId: 'plot-1', cropId: 'grain' }).state).toBe(first);
    const walking = advance(first, 1).state;
    expect(walking.agriculture.tasks).toHaveLength(1);
    expect(walking.agriculture.tasks[0]?.residentId).toBe('resident-1');
  });

  it('sends an assigned farm crew to harvest a mature plot', () => {
    const definition = stage({
      residents: [{ id: 'resident-1', x: 0, y: 7 }],
      facilityCatalog: [
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'farm', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [{ id: 'farm-1', kind: 'farm', anchor: { x: 0, y: 0 }, rotation: 0 }],
      laborCatalog: [{ facilityKind: 'farm', maxWorkers: 2 }],
    });
    const staffed = accepted(setWorkerTarget(play(definition), 'farm-1', 1));
    const ready = {
      ...staffed,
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
    const registered = accepted(registerPlot(ready, { plotId: 'plot-1', x: 6, y: 6 }));
    const mature: GameState = {
      ...registered,
      agriculture: {
        ...registered.agriculture,
        plots: registered.agriculture.plots.map((plot) =>
          plot.id === 'plot-1'
            ? { ...plot, phase: 'mature' as const, cropId: 'grain', sownAt: 0 }
            : plot,
        ),
      },
    };

    expect(advanceAgriculture(mature, false).agriculture.tasks).toEqual([]);
    expect(advanceAgriculture(mature).agriculture.tasks[0]).toMatchObject({
      plotId: 'plot-1',
      purpose: 'harvest',
      residentId: 'resident-1',
    });

    const unstaffed = accepted(registerPlot(play(definition), { plotId: 'plot-1', x: 6, y: 6 }));
    const waiting = advanceAgriculture({
      ...unstaffed,
      agriculture: {
        ...unstaffed.agriculture,
        plots: unstaffed.agriculture.plots.map((plot) => ({
          ...plot,
          phase: 'mature' as const,
          cropId: 'grain',
          sownAt: 0,
        })),
      },
    });
    expect(waiting.agriculture.tasks).toEqual([]);
  });

  it('tills for an hour, sows for an hour, then ripens over two days', () => {
    const day = 1_440;
    const definition = stage({
      fieldTillGameMinutes: 60,
      fieldSowGameMinutes: 60,
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: day * 2, yieldQuantity: 1 },
      ],
    });
    const registered = accepted(
      registerPlot(at(play(definition), 8 * 60), { plotId: 'plot-1', x: 2, y: 2 }),
    );
    const reserved = accepted(sowCrop(registered, { plotId: 'plot-1', cropId: 'grain' }));
    const arrived = advance(reserved, 42).state;
    expect(queryPlot(arrived, 'plot-1')?.phase).toBe('empty');
    expect(arrived.agriculture.tasks[0]?.work?.kind).toBe('till');

    const tilled = advance(arrived, 2_500).state;
    expect(queryPlot(tilled, 'plot-1')?.phase).toBe('empty');
    expect(tilled.agriculture.tasks[0]?.work?.kind).toBe('sow');

    const sown = advance(tilled, 2_500).state;
    expect(queryPlot(sown, 'plot-1')?.phase).toBe('growing');

    const midway = advance(sown, 60_000).state;
    expect(queryPlot(midway, 'plot-1')?.phase).toBe('growing');
    expect(queryPlot(midway, 'plot-1')?.progress).toBeGreaterThanOrEqual(0.5);
    expect(queryPlot(midway, 'plot-1')?.progress).toBeLessThan(1);

    const ripe = advance(midway, 60_000).state;
    expect(queryPlot(ripe, 'plot-1')?.phase).toBe('mature');
  });

  it('grows on game time across midnight and ignores pause and speed differences', () => {
    const sown = sowAdjacent(at(play(), 8 * 60));
    const early = advance(at(sown, 8 * 60 + 59), 1).state;
    expect(queryPlot(early, 'plot-1')?.phase).toBe('growing');
    expect(harvestCrop(early, 'plot-1').state).toBe(early);

    const mature = advance(at(sown, 8 * 60 + 60), 1).state;
    expect(queryPlot(mature, 'plot-1')?.phase).toBe('mature');
    expect(queryPlot(mature, 'plot-1')?.sownAt).toBe(8 * 60);

    const paused = pause(sown);
    expect(advance(paused.state, 5_000).state.agriculture).toEqual(paused.state.agriculture);

    const doubled = setSpeed(sown, 2);
    const slow = advance(sown, 2_500).state;
    const fast = advance(doubled.state, 1_250).state;
    expect(queryPlot(slow, 'plot-1')?.phase).toBe(queryPlot(fast, 'plot-1')?.phase);
    expect(slow.time.minuteOfDay).toBe(fast.time.minuteOfDay);

    const night = sowAdjacent(at(play(), 23 * 60 + 30));
    const nextDay = advance(night, 3_750).state;
    expect(nextDay.time.day).toBe(2);
    expect(queryPlot(nextDay, 'plot-1')?.phase).toBe('mature');
    expect(queryPlot(nextDay, 'plot-1')?.sownAt).toBe(23 * 60 + 30);
  });

  it('reports remaining growth, expected yield, and the reservation from the query', () => {
    const registered = accepted(registerPlot(at(play(), 8 * 60), { plotId: 'plot-1', x: 2, y: 2 }));
    expect(queryPlot(registered, 'plot-1')).toMatchObject({
      phase: 'empty',
      remainingGameMinutes: null,
      expectedYield: null,
      resourceId: null,
      yieldResourceId: null,
      task: null,
    });

    const reserved = accepted(sowCrop(registered, { plotId: 'plot-1', cropId: 'grain' }));
    expect(queryPlot(reserved, 'plot-1')?.task).toEqual({
      purpose: 'sow',
      phase: 'to-plot',
      residentId: null,
      work: null,
    });

    const sown = sowAdjacent(at(play(), 8 * 60));
    expect(queryPlot(sown, 'plot-1')).toMatchObject({
      phase: 'growing',
      resourceId: 'food',
      expectedYield: 1,
      remainingGameMinutes: 60,
      progress: 0,
      task: null,
    });

    const later = advance(at(sown, 8 * 60 + 20), 1).state;
    expect(queryPlot(later, 'plot-1')?.remainingGameMinutes).toBe(40);
    expect(queryPlot(later, 'plot-1')?.progress).toBeCloseTo(20 / 60);

    const mature = advance(at(sown, 8 * 60 + 60), 1).state;
    expect(queryPlot(mature, 'plot-1')).toMatchObject({
      phase: 'mature',
      remainingGameMinutes: 0,
      progress: 1,
    });
  });

  it('cancels a reservation when the plot cannot be reached', () => {
    let definition = stage({ residents: [{ id: 'resident-1', x: 1, y: 1 }] });
    for (let y = 0; y < definition.world.height; y += 1) {
      for (let x = 0; x < definition.world.width; x += 1) {
        if (x === 1 && y === 1) {
          continue;
        }

        definition = paint(definition, x, y, 'water', false, false);
      }
    }

    const registered = accepted(registerPlot(play(definition), { plotId: 'plot-1', x: 1, y: 1 }));
    const reserved = accepted(sowCrop(registered, { plotId: 'plot-1', cropId: 'grain' }));
    expect(reserved.agriculture.tasks).toHaveLength(1);
    const cancelled = advance(reserved, 1).state;
    expect(cancelled.agriculture.tasks).toEqual([]);
    expect(queryPlot(cancelled, 'plot-1')?.phase).toBe('empty');
    expect(fieldYieldQuantity(cancelled, 'plot-1')).toBe(0);
    expect(totalQuantity(cancelled, 'food')).toBe(0);
  });

  it('puts yield on the field before a resident picks it up', () => {
    const quick = stage({
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 },
      ],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 8,
          allowedResourceIds: ['food'],
        },
      ],
    });
    const sown = sowAdjacent(at(play(quick), 8 * 60), 1);
    const mature = advance(sown, 42).state;
    expect(queryPlot(mature, 'plot-1')?.phase).toBe('mature');
    const reserved = accepted(harvestCrop(mature, 'plot-1'));
    expect(harvestCrop(reserved, 'plot-1').state).toBe(reserved);
    const field = advanceAgriculture(yieldWanderToWork(reserved));
    expect(fieldYieldQuantity(field, 'plot-1')).toBe(1);
    expect(totalQuantity(field, 'food')).toBe(0);
    expect(queryPlot(field, 'plot-1')?.plotId).toBe('plot-1');
    expect(queryPlot(field, 'plot-1')?.phase).toBe('empty');
    expect(queryPlot(field, 'plot-1')?.yieldResourceId).toBe('food');

    const carried = advance(field, 1).state;
    expect(fieldYieldQuantity(carried, 'plot-1')).toBe(0);
    expect(carried.agriculture.carries).toEqual([
      { residentId: 'resident-1', resourceId: 'food', quantity: 1, plotId: 'plot-1' },
    ]);
    expect(totalQuantity(carried, 'food')).toBe(1);
    expect(storedQuantity(carried, 'food')).toBe(0);
  });

  it('waits with the load when storage is full and uses another warehouse', () => {
    const definition = stage({
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 },
      ],
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-near', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
        { id: 'storage-far', kind: 'storage', anchor: { x: 8, y: 2 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['food', 'stone'],
        },
      ],
      initialStorage: [
        {
          facilityId: 'storage-near',
          slotId: 'storage-near:slot-1',
          resourceId: 'stone',
          quantity: 1,
        },
      ],
    });
    const sown = sowAdjacent(at(play(definition), 8 * 60), 1);
    const mature = advance(sown, 42).state;
    const field = advance(accepted(harvestCrop(mature, 'plot-1')), 1).state;
    const carrying = advance(field, 1).state;
    expect(carrying.agriculture.tasks[0]?.phase).toBe('to-storage');
    expect(carrying.agriculture.tasks[0]?.storageId).toBe('storage-far');
    expect(totalQuantity(carrying, 'food')).toBe(1);
    expect(storedQuantity(carrying, 'food')).toBe(0);

    const stored = advance(advance(carrying, 20_000).state, 20_000).state;
    expect(stored.agriculture.carries).toEqual([]);
    expect(storedQuantity(stored, 'food')).toBe(1);
    expect(totalQuantity(stored, 'food')).toBe(1);
    expect(storedQuantity(stored, 'stone')).toBe(1);
  });

  it('retries a deposit after every warehouse rejects the load', () => {
    const definition = stage({
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 },
      ],
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['stone'],
        },
      ],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'stone', quantity: 1 },
      ],
    });
    const sown = sowAdjacent(at(play(definition), 8 * 60), 1);
    const mature = advance(sown, 42).state;
    const waiting = advance(advance(accepted(harvestCrop(mature, 'plot-1')), 1).state, 1).state;
    expect(queryPlot(waiting, 'plot-1')?.phase).toBe('mature');
    expect(fieldYieldQuantity(waiting, 'plot-1')).toBe(0);
    expect(waiting.agriculture.carries).toEqual([]);
    expect(totalQuantity(waiting, 'food')).toBe(0);
    expect(storedQuantity(waiting, 'food')).toBe(0);
    expect(waiting.economy.inboundWaits).toHaveLength(1);

    const emptied = accepted(
      consumeStored(waiting, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'stone',
        quantity: 1,
      }),
    );
    const opened: GameState = {
      ...emptied,
      stage: {
        ...emptied.stage,
        storageCatalog: [
          {
            facilityKind: 'storage',
            slotCount: 1,
            slotCapacityVolume: 1,
            allowedResourceIds: ['food', 'stone'],
          },
        ],
      },
    };
    const stored = advance(advance(advance(opened, 20_000).state, 20_000).state, 20_000).state;
    expect(storedQuantity(stored, 'food')).toBe(1);
    expect(stored.agriculture.carries).toEqual([]);
    expect(totalQuantity(stored, 'food')).toBe(1);
  });

  it('stores harvested food once and lets a hungry resident eat it', () => {
    const definition = stage({
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 },
      ],
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 2, y: 4 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 8,
          allowedResourceIds: ['food'],
        },
      ],
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 2 }],
      mealQuantity: 1,
      initialFood: [{ residentId: 'resident-1', hungryAt: 0, lastMealAt: 0 }],
    });
    const sown = sowAdjacent(at(play(definition), 8 * 60), 1);
    const mature = advance(sown, 42).state;
    const stored = advanceAgriculture(
      advanceAgriculture(yieldWanderToWork(accepted(harvestCrop(mature, 'plot-1')))),
    );
    expect(storedQuantity(stored, 'food')).toBe(1);
    expect(totalQuantity(stored, 'food')).toBe(1);
    const eaten = advance(stored, 1).state;
    expect(totalQuantity(eaten, 'food')).toBe(0);
    expect(queryFoodResident(eaten, 'resident-1')?.lastMealAt).toBe(
      (eaten.time.day - 1) * eaten.stage.ticksPerDay + eaten.time.minuteOfDay,
    );
  });

  it('replants the same plot after the yield is gone and rejects a second sowing while reserved', () => {
    const definition = stage({
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 },
      ],
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 2, y: 4 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 8,
          allowedResourceIds: ['food'],
        },
      ],
    });
    const sown = sowAdjacent(at(play(definition), 8 * 60), 1);
    const field = advance(advance(sown, 42).state, 1).state;
    const harvested = accepted(harvestCrop(field, 'plot-1'));
    expect(sowCrop(harvested, { plotId: 'plot-1', cropId: 'grain' }).state).toBe(harvested);
    const onField = advanceAgriculture(yieldWanderToWork(harvested));
    expect(sowCrop(onField, { plotId: 'plot-1', cropId: 'grain' }).state).toBe(onField);
    const stored = advance(onField, 1).state;
    expect(stored.agriculture.tasks).toEqual([]);
    expect(fieldYieldQuantity(stored, 'plot-1')).toBe(0);
    const again = accepted(sowCrop(stored, { plotId: 'plot-1', cropId: 'grain' }));
    expect(again.agriculture.tasks[0]?.purpose).toBe('sow');
    expect(queryPlot(again, 'plot-1')?.plotId).toBe('plot-1');
  });

  it('lets an unassigned resident work and leaves assigned residents on their posts', () => {
    const definition = stage({
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 },
      ],
      residents: [
        { id: 'hero-1', x: 2, y: 3 },
        { id: 'resident-1', x: 6, y: 6 },
      ],
      laborCatalog: [{ facilityKind: 'mill', maxWorkers: 1 }],
      facilityCatalog: [
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'mill', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [{ id: 'mill-1', kind: 'mill', anchor: { x: 6, y: 5 }, rotation: 0 }],
      initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    });
    const staffed = accepted(setWorkerTarget(play(definition), 'mill-1', 1));
    expect(staffed.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
    const sown = sowAdjacent(at(staffed, 8 * 60), 1);
    expect(sown.agriculture.tasks).toEqual([]);
    expect(queryPlot(sown, 'plot-1')?.phase).toBe('growing');
    const mature = advance(sown, 42).state;
    const field = advance(accepted(harvestCrop(mature, 'plot-1')), 1).state;
    expect(fieldYieldQuantity(field, 'plot-1')).toBe(0);
    expect(queryPlot(field, 'plot-1')?.phase).toBe('mature');
    expect(field.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
  });

  it('round-trips a carried harvest without changing the sown minute or the total', () => {
    const sown = sowAdjacent(at(play(), 8 * 60));
    const carried = {
      ...sown,
      agriculture: {
        ...sown.agriculture,
        carries: [{ residentId: 'resident-1', resourceId: 'food', quantity: 1, plotId: 'plot-1' }],
        tasks: [
          {
            plotId: 'plot-1',
            residentId: 'resident-1',
            purpose: 'harvest' as const,
            phase: 'awaiting-storage' as const,
            approach: null,
            cropId: null,
            storageId: null,
            haulTaskId: null,
          },
        ],
      },
    };
    const raw = JSON.parse(
      JSON.stringify({
        agriculture: carried.agriculture,
        day: carried.time.day,
        minuteOfDay: carried.time.minuteOfDay,
      }),
    ) as {
      agriculture: GameState['agriculture'];
      day: number;
      minuteOfDay: number;
    };
    const restored: GameState = {
      ...carried,
      agriculture: raw.agriculture,
      time: { ...carried.time, day: raw.day, minuteOfDay: raw.minuteOfDay },
    };
    expect(restored.agriculture).toEqual(carried.agriculture);
    expect(queryPlot(restored, 'plot-1')?.sownAt).toBe(queryPlot(carried, 'plot-1')?.sownAt);
    expect(totalQuantity(restored, 'food')).toBe(totalQuantity(carried, 'food'));
  });

  it('does not start a gather while a harvest load is held', () => {
    const definition = stage({
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 },
      ],
      facilityCatalog: [{ kind: 'gather-post', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'gather-1', kind: 'gather-post', anchor: { x: 6, y: 2 }, rotation: 0 },
      ],
      laborCatalog: [{ facilityKind: 'gather-post', maxWorkers: 1 }],
      gatheringCatalog: [
        { facilityKind: 'gather-post', resourceId: 'wood', naturalKind: 'timber' },
      ],
      initialSources: [
        { id: 'source-1', x: 6, y: 4, kind: 'timber', resourceId: 'wood', quantity: 3 },
      ],
    });
    const sown = sowAdjacent(at(play(definition), 8 * 60), 1);
    const carrying = advance(
      advance(accepted(harvestCrop(advance(sown, 42).state, 'plot-1')), 1).state,
      1,
    ).state;
    expect(carrying.agriculture.tasks).toHaveLength(1);
    expect(carrying.agriculture.carries).toEqual([]);
    expect(queryPlot(carrying, 'plot-1')?.phase).toBe('mature');
    const staffed = accepted(setWorkerTarget(carrying, 'gather-1', 1));
    const later = advance(staffed, 2_500).state;
    expect(later.logistics.activities.every((activity) => activity.residentId === null)).toBe(true);
    expect(later.logistics.carries).toEqual([]);
    expect(later.logistics.sources[0]?.quantity).toBe(3);
    expect(totalQuantity(later, 'food')).toBe(0);
    expect(queryPlot(later, 'plot-1')?.phase).toBe('mature');
  });
});
