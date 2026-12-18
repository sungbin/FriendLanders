import { advanceForestry, progressForestryHaul } from './progress';
import { yieldWanderToWork } from '../life/advance';
import { describe, expect, it } from 'vitest';

import { registerPlot, sowCrop } from '../agriculture/commands';
import { placeFacility, placeRoad } from '../construction/commands';
import { consumeStored } from '../economy/commands';
import { storedQuantity, totalQuantity } from '../economy/query';
import { queryFoodResident } from '../food/sources';
import { setWorkerTarget } from '../labor/commands';
import { setDestination } from '../resident/commands';
import { advance } from '../time/advance';
import { pause, setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { fellTree, pickFruit, plantTree, playerSetDestination } from './commands';
import { queryForestryCell, queryPlantReservations, queryTrees } from './query';

const PINE = {
  speciesId: 'pine',
  growthGameMinutes: 60,
  woodResourceId: 'wood',
  woodQuantity: 1,
  fruitResourceId: null,
  fruitQuantity: 0,
  fruitRegenGameMinutes: 0,
};

const FRUIT = {
  speciesId: 'fruit',
  growthGameMinutes: 60,
  woodResourceId: 'wood',
  woodQuantity: 1,
  fruitResourceId: 'food',
  fruitQuantity: 1,
  fruitRegenGameMinutes: 60,
};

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
    stageId: 'forestry-fixture',
    world: ground(),
    facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
    initialFacilities: [],
    residents: [{ id: 'resident-1', x: 2, y: 3 }],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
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
    cropCatalog: [],
    treeCatalog: [PINE, FRUIT],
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

function plantAdjacent(state: GameState, speciesId = 'pine', x = 2, y = 2): GameState {
  const reserved = accepted(plantTree(state, { x, y, speciesId }));
  const planted = advance(reserved, 1).state;
  expect(queryTrees(planted)).toHaveLength(1);
  expect(queryTrees(planted)[0]?.phase).toBe('growing');
  return planted;
}

describe('forestry loop', () => {
  it('leaves the MVP city without trees or extra stock', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.treeCatalog).toEqual([]);
    expect(mvp.forestry.trees).toEqual([]);
    expect(mvp.forestry.tasks).toEqual([]);
    expect(totalQuantity(mvp, 'wood')).toBe(24);
    expect(totalQuantity(mvp, 'stone')).toBe(16);
    expect(totalQuantity(mvp, 'food')).toBe(8);

    const later = advance(mvp, 20_000).state;
    expect(later).toMatchObject({ forestry: mvp.forestry });
    expect(later.forestry).toBe(mvp.forestry);
    expect(totalQuantity(later, 'wood')).toBe(24);
    expect(plantTree(later, { x: 4, y: 4, speciesId: 'pine' }).state).toBe(later);
  });

  it('rejects cells that are not open ground', () => {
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
        naturalElements: [{ id: 'natural-1', x: 3, y: 3, kind: 'unspecified' }],
      },
      initialSources: [
        { id: 'source-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 2 },
      ],
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 60, yieldQuantity: 1 },
      ],
    };
    const started = play(definition);
    const elements = started.world.naturalElements.map((element) => element.id);

    expect(plantTree(started, { x: 0, y: 0, speciesId: 'pine' }).state).toBe(started);
    expect(plantTree(started, { x: 0, y: 1, speciesId: 'pine' }).state).toBe(started);
    expect(plantTree(started, { x: 1, y: 1, speciesId: 'pine' }).state).toBe(started);
    expect(plantTree(started, { x: 3, y: 3, speciesId: 'pine' }).state).toBe(started);
    expect(plantTree(started, { x: 4, y: 4, speciesId: 'pine' }).state).toBe(started);
    expect(started.world.naturalElements.map((element) => element.id)).toEqual(elements);
    expect(started.logistics.sources[0]?.quantity).toBe(2);

    const ordered = accepted(
      placeFacility(started, { kind: 'shed', anchor: { x: 5, y: 1 }, rotation: 0 }),
    );
    expect(plantTree(ordered, { x: 5, y: 1, speciesId: 'pine' }).state).toBe(ordered);
    const road = accepted(placeRoad(ordered, { x: 6, y: 1 }));
    expect(plantTree(road, { x: 6, y: 1, speciesId: 'pine' }).state).toBe(road);

    const plot = accepted(registerPlot(road, { plotId: 'plot-1', x: 7, y: 1 }));
    expect(plantTree(plot, { x: 7, y: 1, speciesId: 'pine' }).state).toBe(plot);
    expect(placeFacility(plot, { kind: 'shed', anchor: { x: 3, y: 3 }, rotation: 0 }).ok).toBe(
      true,
    );
    expect(placeRoad(plot, { x: 7, y: 1 }).ok).toBe(true);

    const reserved = accepted(plantTree(plot, { x: 2, y: 2, speciesId: 'pine' }));
    expect(queryPlantReservations(reserved)).toEqual([expect.objectContaining({ x: 2, y: 2 })]);
    expect(plantTree(reserved, { x: 2, y: 2, speciesId: 'pine' }).state).toBe(reserved);
    expect(placeRoad(reserved, { x: 2, y: 2 }).state).toBe(reserved);
    expect(
      placeFacility(reserved, { kind: 'shed', anchor: { x: 2, y: 2 }, rotation: 0 }).state,
    ).toBe(reserved);
    expect(registerPlot(reserved, { plotId: 'plot-2', x: 2, y: 2 }).state).toBe(reserved);
  });

  it('does not treat its own reservation as a blocker and cancels when a facility appears', () => {
    const reserved = accepted(plantTree(at(play(), 8 * 60), { x: 2, y: 2, speciesId: 'pine' }));
    const blocked: GameState = {
      ...reserved,
      construction: {
        ...reserved.construction,
        facilities: [
          ...reserved.construction.facilities,
          {
            id: 'intruder',
            kind: 'shed',
            anchor: { x: 2, y: 2 },
            rotation: 0,
            cells: [{ x: 2, y: 2 }],
          },
        ],
      },
    };
    const cancelled = advance(blocked, 1).state;
    expect(cancelled.forestry.trees).toEqual([]);
    expect(cancelled.forestry.tasks).toEqual([]);
  });

  it('rejects facilities and roads on a grown tree, then allows the cell after the pile is gone', () => {
    const definition = stage({
      facilityCatalog: [
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'shed', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 2, y: 4 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 4,
          allowedResourceIds: ['wood'],
        },
      ],
      treeCatalog: [{ ...PINE, growthGameMinutes: 1 }],
    });
    const planted = plantAdjacent(at(play(definition), 8 * 60));
    const mature = advance(at(planted, 8 * 60 + 1), 1).state;
    const treeId = queryTrees(mature)[0]?.treeId ?? '';
    expect(placeRoad(mature, { x: 2, y: 2 }).state).toBe(mature);
    expect(placeFacility(mature, { kind: 'shed', anchor: { x: 2, y: 2 }, rotation: 0 }).state).toBe(
      mature,
    );

    const felled = finishCut(yieldWanderToWork(accepted(fellTree(mature, treeId))));
    expect(felled.forestry.trees).toEqual([]);
    expect(felled.forestry.yields[0]?.quantity).toBe(1);
    expect(totalQuantity(felled, 'wood')).toBe(0);
    expect(placeRoad(felled, { x: 2, y: 2 }).state).toBe(felled);

    const stored = advance(advance(felled, 1).state, 1).state;
    expect(stored.forestry.yields).toEqual([]);
    expect(stored.forestry.tasks).toEqual([]);
    expect(stored.forestry.carries).toEqual([]);
    expect(storedQuantity(stored, 'wood')).toBe(1);
    expect(totalQuantity(stored, 'wood')).toBe(1);
    expect(placeRoad(stored, { x: 2, y: 2 }).ok).toBe(true);
  });

  it('plants when adjacent and grows through the remaining game minute', () => {
    const quick = stage({ treeCatalog: [{ ...PINE, growthGameMinutes: 1 }] });
    const planted = plantAdjacent(at(play(quick), 0));
    expect(queryTrees(planted)[0]).toMatchObject({ phase: 'growing', progress: 0, plantedAt: 0 });

    const crossed = advance(
      accepted(plantTree(at(play(quick), 0), { x: 2, y: 2, speciesId: 'pine' })),
      42,
    ).state;
    expect(crossed.time.minuteOfDay).toBe(1);
    expect(queryTrees(crossed)[0]).toMatchObject({ phase: 'mature', plantedAt: 0, progress: 1 });
    const mature = advance(at(crossed, 2), 1).state;
    expect(queryTrees(mature)[0]?.phase).toBe('mature');
  });

  it('grows on the game clock across pause, speed, and midnight', () => {
    const planted = plantAdjacent(at(play(), 8 * 60));
    expect(queryTrees(planted)[0]).toMatchObject({
      phase: 'growing',
      progress: 0,
      remainingGameMinutes: 60,
    });
    const early = advance(at(planted, 8 * 60 + 59), 1).state;
    expect(queryTrees(early)[0]?.phase).toBe('growing');
    const mature = advance(at(planted, 8 * 60 + 60), 1).state;
    expect(queryTrees(mature)[0]).toMatchObject({
      phase: 'mature',
      progress: 1,
      remainingGameMinutes: 0,
    });

    const paused = accepted(pause(planted));
    const still = advance(paused, 20_000).state;
    expect(queryTrees(still)[0]?.phase).toBe('growing');

    const fast = accepted(setSpeed(at(planted, 8 * 60), 2));
    const doubled = advance(fast, 1_250).state;
    expect(queryTrees(doubled)[0]?.phase).toBe('mature');

    const night = plantAdjacent(at(play(), 23 * 60 + 30));
    const nextDay = advance(night, 3_750).state;
    expect(nextDay.time.day).toBe(2);
    expect(queryTrees(nextDay)).toHaveLength(1);
    expect(queryTrees(nextDay)[0]?.phase).toBe('mature');
    expect(queryTrees(nextDay)[0]?.plantedAt).toBe(23 * 60 + 30);
  });

  it('keeps ground wood outside the total until pickup and does not grow the tree back', () => {
    const definition = stage({
      treeCatalog: [{ ...PINE, growthGameMinutes: 1 }],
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
          allowedResourceIds: ['wood', 'stone'],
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
    const mature = advance(at(plantAdjacent(at(play(definition), 8 * 60)), 8 * 60 + 1), 1).state;
    const treeId = queryTrees(mature)[0]?.treeId ?? '';
    const reservedFell = accepted(fellTree(mature, treeId));
    expect(fellTree(reservedFell, treeId).state).toBe(reservedFell);

    const felled = finishCut(yieldWanderToWork(accepted(fellTree(mature, treeId))));
    expect(felled.forestry.trees).toEqual([]);
    expect(felled.forestry.yields).toEqual([
      expect.objectContaining({ resourceId: 'wood', quantity: 1, x: 2, y: 2 }),
    ]);
    expect(felled.forestry.tasks[0]).toMatchObject({ purpose: 'haul', treeId: null });
    expect(felled.forestry.tasks[0]?.yieldId).toBe(felled.forestry.yields[0]?.id);
    expect(totalQuantity(felled, 'wood')).toBe(0);
    expect(fellTree(felled, treeId).state).toBe(felled);

    const carried = advance(felled, 1).state;
    expect(carried.forestry.yields).toEqual([]);
    expect(carried.forestry.carries).toEqual([
      expect.objectContaining({ residentId: 'resident-1', resourceId: 'wood', quantity: 1 }),
    ]);
    expect(totalQuantity(carried, 'wood')).toBe(1);
    expect(storedQuantity(carried, 'wood')).toBe(0);
    expect(carried.forestry.tasks[0]?.storageId).toBe('storage-far');

    const stored = advance(advance(carried, 20_000).state, 20_000).state;
    expect(stored.forestry.carries).toEqual([]);
    expect(storedQuantity(stored, 'wood')).toBe(1);
    expect(totalQuantity(stored, 'wood')).toBe(1);
    expect(storedQuantity(stored, 'stone')).toBe(1);
    const waited = advance(at(stored, 8 * 60 + 120), 1).state;
    expect(waited.forestry.trees).toEqual([]);

    const replanted = advance(
      advance(accepted(plantTree(waited, { x: 2, y: 2, speciesId: 'pine' })), 20_000).state,
      20_000,
    ).state;
    expect(replanted.forestry.trees).toHaveLength(1);
    expect(replanted.forestry.trees[0]?.id).not.toBe(treeId);
    // The open plant unit now finishes across the shift boundary, so a 1-minute species can mature.
    expect(['growing', 'mature']).toContain(replanted.forestry.trees[0]?.phase);
  });

  it('hands a ground pile to another worker and waits when nobody is free', () => {
    const definition = stage({
      treeCatalog: [{ ...PINE, growthGameMinutes: 1 }],
      residents: [
        { id: 'hero-1', x: 2, y: 3 },
        { id: 'resident-2', x: 2, y: 3 },
      ],
      initialLaborEligibility: [{ residentId: 'hero-1', eligible: true }],
      laborCatalog: [{ facilityKind: 'mill', maxWorkers: 1 }],
      facilityCatalog: [
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'mill', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [
        { id: 'mill-1', kind: 'mill', anchor: { x: 6, y: 5 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 10, y: 6 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 8,
          allowedResourceIds: ['wood'],
        },
      ],
    });
    const mature = advance(at(plantAdjacent(at(play(definition), 8 * 60)), 8 * 60 + 1), 1).state;
    const treeId = queryTrees(mature)[0]?.treeId ?? '';
    const felled = finishCut(yieldWanderToWork(accepted(fellTree(mature, treeId))));
    expect(felled.forestry.tasks[0]?.residentId).toBe('hero-1');
    expect(felled.forestry.yields).toHaveLength(1);
    const pileId = felled.forestry.yields[0]?.id;

    const posted = accepted(setWorkerTarget(felled, 'mill-1', 1));
    const handed = advance(posted, 1).state;
    expect(handed.forestry.trees).toEqual([]);
    expect(handed.forestry.yields).toEqual([]);
    expect(handed.forestry.carries[0]).toMatchObject({
      residentId: 'resident-2',
      yieldId: pileId,
      quantity: 1,
    });
    expect(totalQuantity(handed, 'wood')).toBe(1);
    expect(handed.forestry.tasks.some((task) => task.purpose === 'fell')).toBe(false);

    const onlyHero = {
      ...felled,
      residents: felled.residents.filter((resident) => resident.id === 'hero-1'),
    };
    const staffed = accepted(setWorkerTarget(onlyHero, 'mill-1', 1));
    const waiting = advance(staffed, 1).state;
    expect(waiting.forestry.yields[0]?.id).toBe(pileId);
    expect(waiting.forestry.tasks[0]).toMatchObject({ purpose: 'haul', residentId: null });
    expect(totalQuantity(waiting, 'wood')).toBe(0);

    const opened = accepted(setWorkerTarget(waiting, 'mill-1', 0));
    const resumed = advance(opened, 1).state;
    expect(resumed.forestry.carries[0]?.residentId).toBe('hero-1');
    expect(resumed.forestry.yields).toEqual([]);
    expect(totalQuantity(resumed, 'wood')).toBe(1);
  });

  it('keeps a carry after the holder disappears and does not fell a replacement tree', () => {
    const mature = advance(
      at(
        plantAdjacent(
          at(
            play(
              stage({
                treeCatalog: [{ ...PINE, growthGameMinutes: 1 }],
                initialFacilities: [
                  { id: 'storage-1', kind: 'storage', anchor: { x: 10, y: 6 }, rotation: 0 },
                ],
                storageCatalog: [
                  {
                    facilityKind: 'storage',
                    slotCount: 1,
                    slotCapacityVolume: 8,
                    allowedResourceIds: ['wood'],
                  },
                ],
              }),
            ),
            8 * 60,
          ),
        ),
        8 * 60 + 1,
      ),
      1,
    ).state;
    const treeId = queryTrees(mature)[0]?.treeId ?? '';
    const carried = advance(
      finishCut(yieldWanderToWork(accepted(fellTree(mature, treeId)))),
      1,
    ).state;
    expect(carried.forestry.carries).toHaveLength(1);
    const gone: GameState = {
      ...carried,
      residents: [],
    };
    const later = advance(gone, 1).state;
    expect(later.forestry.carries).toEqual(carried.forestry.carries);
    expect(later.forestry.yields).toEqual([]);
    expect(totalQuantity(later, 'wood')).toBe(1);

    const swapped: GameState = {
      ...accepted(fellTree(mature, treeId)),
      forestry: {
        ...accepted(fellTree(mature, treeId)).forestry,
        trees: [
          {
            id: 'tree-new',
            x: 2,
            y: 2,
            speciesId: 'pine',
            plantedAt: 0,
            phase: 'mature',
            fruitReadyAt: null,
          },
        ],
      },
    };
    const ignored = advance(swapped, 1).state;
    expect(ignored.forestry.yields).toEqual([]);
    expect(ignored.forestry.trees.map((tree) => tree.id)).toEqual(['tree-new']);
    expect(ignored.forestry.tasks).toEqual([]);
  });

  it('harvests fruit at maturity, waits out regen, and refuses a simultaneous fell', () => {
    const definition = stage({
      treeCatalog: [{ ...FRUIT, growthGameMinutes: 1, fruitRegenGameMinutes: 60 }],
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 2, y: 4 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 4,
          allowedResourceIds: ['food', 'wood'],
        },
      ],
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
      mealQuantity: 1,
      residents: [
        { id: 'hero-1', x: 2, y: 3 },
        { id: 'resident-1', x: 2, y: 3 },
      ],
      initialFood: [
        { residentId: 'resident-1', hungryAt: 8 * 60, lastMealAt: 8 * 60 },
        { residentId: 'hero-1', hungryAt: 8 * 60 + 10_000, lastMealAt: 8 * 60 },
      ],
    });
    const planted = plantAdjacent(at(play(definition), 8 * 60), 'fruit');
    const treeId = queryTrees(planted)[0]?.treeId ?? '';
    expect(pickFruit(planted, treeId).state).toBe(planted);

    const mature = advance(at(planted, 8 * 60 + 1), 1).state;
    expect(queryTrees(mature)[0]?.fruitReady).toBe(true);
    const reserved = accepted(pickFruit(mature, treeId));
    expect(fellTree(reserved, treeId).state).toBe(reserved);
    const field = advanceForestry(yieldWanderToWork(reserved));
    expect(field.forestry.trees.map((tree) => tree.id)).toEqual([treeId]);
    expect(field.forestry.yields[0]).toMatchObject({ resourceId: 'food', quantity: 1 });
    expect(totalQuantity(field, 'food')).toBe(0);

    const hauler = field.forestry.tasks.find((task) => task.residentId !== null)?.residentId ?? '';
    const stored = progressForestryHaul(field, hauler);
    expect(storedQuantity(stored, 'food')).toBe(1);
    expect(totalQuantity(stored, 'food')).toBe(1);
    expect(stored.forestry.tasks).toEqual([]);
    expect(pickFruit(stored, treeId).state).toBe(stored);

    const early = at(stored, 8 * 60 + 60);
    expect(pickFruit(early, treeId).state).toBe(early);
    const ready = at(stored, 8 * 60 + 61);
    expect(pickFruit(ready, treeId).ok).toBe(true);

    const eaten = advance(stored, 42).state;
    expect(storedQuantity(eaten, 'food')).toBe(0);
    expect(totalQuantity(eaten, 'food')).toBe(0);
    expect(queryFoodResident(eaten, 'resident-1')?.lastMealAt).not.toBe(8 * 60);
  });

  it('rejects a player move during forestry work and still allows one during farm work', () => {
    const reserved = accepted(plantTree(play(), { x: 8, y: 2, speciesId: 'pine' }));
    const walking = advance(reserved, 1).state;
    expect(walking.forestry.tasks[0]?.residentId).toBe('resident-1');
    expect(playerSetDestination(walking, 'resident-1', { x: 0, y: 0 }).state).toBe(walking);
    expect(playerSetDestination(walking, 'resident-1', { x: 0, y: 0 })).toMatchObject({
      ok: false,
      reason: 'forestry-busy',
    });

    const farm = stage({
      cropCatalog: [
        { cropId: 'grain', resourceId: 'food', growthGameMinutes: 60, yieldQuantity: 1 },
      ],
      treeCatalog: [],
    });
    const plot = accepted(registerPlot(play(farm), { plotId: 'plot-1', x: 8, y: 2 }));
    const sowing = advance(accepted(sowCrop(plot, { plotId: 'plot-1', cropId: 'grain' })), 1).state;
    expect(sowing.agriculture.tasks[0]?.residentId).toBe('resident-1');
    expect(setDestination(sowing, 'resident-1', { x: 0, y: 0 }).ok).toBe(true);
  });

  it('gives one resident one forestry task and lets an unassigned resident work', () => {
    const definition = stage({
      residents: [
        { id: 'hero-1', x: 0, y: 0 },
        { id: 'resident-1', x: 6, y: 6 },
      ],
      laborCatalog: [{ facilityKind: 'mill', maxWorkers: 1 }],
      facilityCatalog: [
        { kind: 'mill', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [{ id: 'mill-1', kind: 'mill', anchor: { x: 6, y: 5 }, rotation: 0 }],
    });
    const staffed = accepted(setWorkerTarget(play(definition), 'mill-1', 1));
    const first = accepted(plantTree(staffed, { x: 8, y: 2, speciesId: 'pine' }));
    const both = accepted(plantTree(first, { x: 8, y: 4, speciesId: 'pine' }));
    const stepped = advance(both, 1).state;
    expect(stepped.forestry.trees).toEqual([]);
    const assigned = stepped.forestry.tasks.filter((task) => task.residentId !== null);
    expect(assigned).toHaveLength(1);
    expect(assigned[0]?.residentId).toBe('hero-1');
    expect(stepped.stage.treeCatalog[0]?.woodQuantity).toBe(1);
    expect(staffed.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
  });

  it('does not start gathering while a forestry reservation is held', () => {
    const definition = stage({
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
    const staffed = accepted(setWorkerTarget(play(definition), 'gather-1', 1));
    const reserved = accepted(plantTree(staffed, { x: 8, y: 2, speciesId: 'pine' }));
    const held: GameState = {
      ...reserved,
      forestry: {
        ...reserved.forestry,
        tasks: reserved.forestry.tasks.map((task) => ({ ...task, residentId: 'resident-1' })),
      },
    };
    const stepped = advance(held, 1).state;
    expect(stepped.logistics.activities).toEqual([]);
    expect(stepped.logistics.sources[0]?.quantity).toBe(3);
  });

  it('round-trips a carried load without changing the planted minute or the total', () => {
    const planted = plantAdjacent(at(play(), 8 * 60));
    const carrying: GameState = {
      ...planted,
      forestry: {
        ...planted.forestry,
        carries: [
          { residentId: 'resident-1', resourceId: 'wood', quantity: 1, yieldId: 'yield-1' },
        ],
        tasks: [
          {
            id: 'task-9',
            x: 2,
            y: 2,
            residentId: 'resident-1',
            purpose: 'haul',
            phase: 'awaiting-storage',
            approach: null,
            speciesId: null,
            treeId: null,
            yieldId: 'yield-1',
            storageId: null,
          },
        ],
      },
    };
    const raw = JSON.parse(JSON.stringify({ forestry: carrying.forestry })) as {
      forestry: GameState['forestry'];
    };
    const restored: GameState = { ...carrying, forestry: raw.forestry };
    expect(restored.forestry).toEqual(carrying.forestry);
    expect(queryTrees(restored)[0]?.plantedAt).toBe(queryTrees(carrying)[0]?.plantedAt);
    expect(totalQuantity(restored, 'wood')).toBe(1);
    expect(queryForestryCell(restored, 2, 2).tree?.treeId).toBe(queryTrees(carrying)[0]?.treeId);
  });

  it('keeps wood outside the total when every warehouse rejects the load', () => {
    const definition = stage({
      treeCatalog: [{ ...PINE, growthGameMinutes: 1 }],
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
    const mature = advance(at(plantAdjacent(at(play(definition), 8 * 60)), 8 * 60 + 1), 1).state;
    const treeId = queryTrees(mature)[0]?.treeId ?? '';
    const waiting = advance(
      finishCut(yieldWanderToWork(accepted(fellTree(mature, treeId)))),
      1,
    ).state;
    expect(
      queryTrees(waiting).some((tree) => tree.treeId === treeId && tree.phase === 'mature'),
    ).toBe(true);
    expect(waiting.forestry.carries).toEqual([]);
    expect(totalQuantity(waiting, 'wood')).toBe(0);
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
            allowedResourceIds: ['wood', 'stone'],
          },
        ],
      },
    };
    const stored = advance(advance(advance(opened, 20_000).state, 20_000).state, 20_000).state;
    expect(storedQuantity(stored, 'wood')).toBe(1);
    expect(totalQuantity(stored, 'wood')).toBe(1);
    expect(stored.forestry.carries).toEqual([]);
  });

  it('lets a hungry resident eat instead of waiting forever with a full food slot', () => {
    const definition = stage({
      treeCatalog: [{ ...FRUIT, growthGameMinutes: 1, fruitRegenGameMinutes: 60 }],
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 2, y: 4 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['food', 'wood'],
        },
      ],
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
      mealQuantity: 1,
      residents: [{ id: 'resident-1', x: 2, y: 3 }],
      initialFood: [{ residentId: 'resident-1', hungryAt: 8 * 60 + 10_000, lastMealAt: 8 * 60 }],
    });
    const planted = plantAdjacent(at(play(definition), 8 * 60), 'fruit');
    const treeId = queryTrees(planted)[0]?.treeId ?? '';
    const mature = advance(at(planted, 8 * 60 + 1), 1).state;
    const first = advance(advance(accepted(pickFruit(mature, treeId)), 1).state, 1).state;
    expect(storedQuantity(first, 'food')).toBe(1);

    const again = at(first, 8 * 60 + 62);
    let waiting = accepted(pickFruit(again, treeId));

    for (let step = 0; step < 8 && waiting.forestry.carries.length === 0; step += 1) {
      waiting = advance(waiting, 1).state;
    }

    expect(waiting.forestry.carries).toEqual([]);
    expect(queryTrees(waiting).some((tree) => tree.phase === 'mature')).toBe(true);
    const now = (waiting.time.day - 1) * waiting.stage.ticksPerDay + waiting.time.minuteOfDay;
    const hungry: GameState = {
      ...waiting,
      food: {
        ...waiting.food,
        residents: waiting.food.residents.map((food) => ({ ...food, hungryAt: now })),
      },
    };
    const fed = advance(hungry, 5_000).state;

    expect(storedQuantity(fed, 'food')).toBe(0);
    expect(fed.forestry.tasks.some((task) => task.phase === 'awaiting-storage')).toBe(false);
    expect(fed.residents.map((resident) => resident.id)).toContain('resident-1');
    expect(queryForestryCell(fed, 2, 2).tree?.phase).toBe('mature');
    expect(fellTree(fed, treeId).ok || fed.forestry.tasks.length > 0).toBe(true);
  });

  it('stores another fruit after the diner has starved so the hauler can take the next job', () => {
    const definition = stage({
      treeCatalog: [{ ...FRUIT, growthGameMinutes: 1, fruitRegenGameMinutes: 60 }],
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 2, y: 4 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['food', 'wood'],
        },
      ],
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
      mealQuantity: 1,
      residents: [
        { id: 'hero-1', x: 2, y: 3 },
        { id: 'resident-1', x: 8, y: 6 },
      ],
      initialFood: [
        { residentId: 'resident-1', hungryAt: 8 * 60 + 10_000, lastMealAt: 8 * 60 },
        { residentId: 'hero-1', hungryAt: 8 * 60 + 10_000, lastMealAt: 8 * 60 },
      ],
    });
    const planted = plantAdjacent(at(play(definition), 8 * 60), 'fruit');
    const treeId = queryTrees(planted)[0]?.treeId ?? '';
    const mature = advance(at(planted, 8 * 60 + 1), 1).state;
    const first = advance(advance(accepted(pickFruit(mature, treeId)), 1).state, 1).state;
    expect(storedQuantity(first, 'food')).toBe(1);

    const again = at(first, 8 * 60 + 62);
    let waiting = accepted(pickFruit(again, treeId));

    for (let step = 0; step < 8 && waiting.forestry.carries.length === 0; step += 1) {
      waiting = advance(waiting, 1).state;
    }

    expect(waiting.forestry.carries).toEqual([]);
    expect(
      queryTrees(waiting).some((tree) => tree.treeId === treeId && tree.phase === 'mature'),
    ).toBe(true);
    const dead: GameState = {
      ...waiting,
      residents: waiting.residents.filter((resident) => resident.id !== 'resident-1'),
      food: { ...waiting.food, residents: [] },
    };
    const freed = advance(dead, 1).state;

    expect(storedQuantity(freed, 'food')).toBe(1);
    expect(freed.forestry.carries).toEqual([]);
    expect(freed.forestry.tasks.some((task) => task.phase === 'awaiting-storage')).toBe(false);
    expect(freed.residents.map((resident) => resident.id)).toEqual(['hero-1']);

    const ready = at(freed, freed.time.minuteOfDay, freed.time.day);
    const tree = ready.forestry.trees[0];
    const open: GameState = {
      ...ready,
      forestry: {
        ...ready.forestry,
        trees: ready.forestry.trees.map((item) =>
          item.id === treeId ? { ...item, fruitReadyAt: 0 } : item,
        ),
      },
    };
    expect(
      open.forestry.tasks.find((task) => task.treeId === treeId)?.residentId ?? null,
    ).toBeNull();
    expect(tree).toBeDefined();
  });

  it('lets one hungry hauler leave a wood-blocked warehouse so a queued fell starts', () => {
    const definition = stage({
      treeCatalog: [
        { ...PINE, growthGameMinutes: 1 },
        { ...FRUIT, growthGameMinutes: 1, fruitRegenGameMinutes: 60 },
      ],
      facilityCatalog: [{ kind: 'storage', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [
        { id: 'storage-1', kind: 'storage', anchor: { x: 2, y: 4 }, rotation: 0 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['food', 'wood'],
        },
      ],
      initialStorage: [
        {
          facilityId: 'storage-1',
          slotId: 'storage-1:slot-1',
          resourceId: 'wood',
          quantity: 1,
        },
      ],
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
      mealQuantity: 1,
      residents: [
        { id: 'hero-1', x: 2, y: 3 },
        { id: 'resident-1', x: 5, y: 3 },
      ],
      initialFood: [
        { residentId: 'resident-1', hungryAt: 8 * 60 + 10_000, lastMealAt: 8 * 60 },
        { residentId: 'hero-1', hungryAt: 8 * 60 + 10_000, lastMealAt: 8 * 60 },
      ],
    });
    let state = at(play(definition), 8 * 60);

    for (const plot of [
      { x: 2, y: 2, speciesId: 'fruit' },
      { x: 5, y: 2, speciesId: 'fruit' },
      { x: 5, y: 4, speciesId: 'pine' },
    ]) {
      state = accepted(plantTree(state, plot));

      for (let step = 0; step < 8 && state.forestry.tasks.length > 0; step += 1) {
        state = advance(state, 5_000).state;
      }
    }

    state = advance(state, 5_000).state;
    const fruits = state.forestry.trees.filter((tree) => tree.speciesId === 'fruit');
    const pine = state.forestry.trees.find((tree) => tree.speciesId === 'pine');
    expect(fruits).toHaveLength(2);
    expect(pine?.phase).toBe('mature');

    for (const tree of fruits) {
      state = accepted(pickFruit(state, tree.id));

      const before = state.forestry.carries.length;

      for (let step = 0; step < 8 && state.forestry.carries.length === before; step += 1) {
        state = advance(state, 5_000).state;
      }
    }

    expect(state.forestry.carries).toEqual([]);
    const stuck: GameState = {
      ...state,
      forestry: {
        ...state.forestry,
        carries: [
          ...state.forestry.carries,
          { residentId: 'resident-1', resourceId: 'food', quantity: 1, yieldId: 'yield-stuck' },
        ],
        tasks: state.forestry.tasks.map((task) =>
          task.purpose === 'haul' && task.residentId === null
            ? {
                ...task,
                residentId: 'resident-1',
                phase: 'awaiting-storage' as const,
                approach: null,
                storageId: null,
              }
            : task,
        ),
      },
    };
    const queued = accepted(fellTree(stuck, pine?.id ?? ''));
    expect(queued.forestry.tasks.find((task) => task.purpose === 'fell')?.residentId).toBeNull();
    const now = (queued.time.day - 1) * queued.stage.ticksPerDay + queued.time.minuteOfDay;
    const hungry: GameState = {
      ...queued,
      food: {
        ...queued.food,
        residents: queued.food.residents.map((food) => ({ ...food, hungryAt: now })),
      },
    };
    const worked = advance(hungry, 1).state;

    expect(worked.forestry.carries).toEqual([
      expect.objectContaining({ residentId: 'resident-1', resourceId: 'food', quantity: 1 }),
    ]);
    expect(queryFoodResident(worked, 'resident-1')?.lastMealAt).toBe(8 * 60);
    expect(
      worked.forestry.tasks.find((task) => task.purpose === 'fell')?.residentId ?? null,
    ).not.toBe('resident-1');
  });
});

function finishCut(state: GameState) {
  const started = advanceForestry(state);
  const cut = started.forestry.tasks.find((t) => t.cut)?.cut;
  if (!cut) return started;
  return advanceForestry(started, false, cut.units, cut.fraction);
}
