import type { GameState, StageDefinition } from 'game-core';
import {
  advance,
  MVP_STAGE,
  placeFacility,
  placeRoad,
  plantTree,
  registerPlot,
  setWorkerTarget,
  sowCrop,
} from 'game-core';

/** Dev-only visual review scene. It is not a product stage and has no pass/fail script. */
export const SHOWCASE_VILLAGE_ID = 'dev-showcase-village';

export const SHOWCASE_VILLAGE_WIDTH = 18;
export const SHOWCASE_VILLAGE_HEIGHT = 14;

/** Ground point the opening view looks at. The seeded layout itself stays put. */
export const SHOWCASE_VIEW_TARGET = { x: 10.543, z: 7.481 } as const;

const OPENING_MINUTE = 10 * 60;
const ADULT_AGE = 18 * 1_440;
const ELDERLY_AGE = 60 * 1_440;

type ResidentSeed = {
  id: string;
  x: number;
  y: number;
  sex: 'male' | 'female';
  bornAtMinute: number;
  eligible: boolean;
};

const RESIDENTS: readonly ResidentSeed[] = [
  { id: 'resident-01', x: 4, y: 9, sex: 'male', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-02', x: 4, y: 10, sex: 'female', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-03', x: 8, y: 10, sex: 'male', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-04', x: 8, y: 9, sex: 'female', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-05', x: 8, y: 5, sex: 'male', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-06', x: 8, y: 4, sex: 'female', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-07', x: 12, y: 3, sex: 'male', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-08', x: 12, y: 4, sex: 'female', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-09', x: 12, y: 7, sex: 'male', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-10', x: 13, y: 8, sex: 'female', bornAtMinute: -30_000, eligible: true },
  { id: 'resident-11', x: 2, y: 7, sex: 'male', bornAtMinute: 400, eligible: false },
  { id: 'resident-12', x: 3, y: 7, sex: 'female', bornAtMinute: 450, eligible: false },
  { id: 'resident-13', x: 4, y: 7, sex: 'male', bornAtMinute: -90_000, eligible: true },
  { id: 'resident-14', x: 8, y: 7, sex: 'female', bornAtMinute: -90_000, eligible: true },
];

/** A compact grown village for looking at the current models, roads, and work. */
export function showcaseVillageStage(): StageDefinition {
  const width = SHOWCASE_VILLAGE_WIDTH;
  const height = SHOWCASE_VILLAGE_HEIGHT;
  const terrain = Array.from({ length: width * height }, () => ({
    kind: 'ground',
    buildable: true,
    walkable: true,
  }));
  const paint = (x: number, y: number, kind: string): void => {
    terrain[y * width + x] = { kind, buildable: false, walkable: false };
  };
  paint(0, 13, 'water');
  paint(1, 13, 'water');

  return {
    ...MVP_STAGE,
    stageId: SHOWCASE_VILLAGE_ID,
    initialDay: 1,
    initialMinuteOfDay: OPENING_MINUTE,
    adultAtMinute: ADULT_AGE,
    elderlyAtMinute: ELDERLY_AGE,
    birthChancePerDay: 0,
    agingDeathChancePerDay: 0,
    world: {
      width,
      height,
      cellSize: 1,
      terrain,
      naturalElements: [
        { id: 'grove-1', x: 15, y: 11, kind: 'timber' },
        { id: 'grove-2', x: 16, y: 10, kind: 'timber' },
        { id: 'grove-3', x: 15, y: 9, kind: 'timber' },
      ],
    },
    facilityCatalog: [
      { kind: 'simple-facility', width: 2, depth: 1, rotationAllowed: false },
      { kind: 'builders-workshop', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-gather', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-mill', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'house-1', kind: 'simple-facility', anchor: { x: 1, y: 10 }, rotation: 0 },
      { id: 'house-2', kind: 'simple-facility', anchor: { x: 1, y: 8 }, rotation: 0 },
      { id: 'house-3', kind: 'simple-facility', anchor: { x: 1, y: 6 }, rotation: 0 },
      { id: 'house-4', kind: 'simple-facility', anchor: { x: 1, y: 4 }, rotation: 0 },
      { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 5, y: 9 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 5, y: 5 }, rotation: 0 },
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 10, y: 9 }, rotation: 0 },
      { id: 'mill-1', kind: 'test-mill', anchor: { x: 10, y: 4 }, rotation: 0 },
    ],
    residents: RESIDENTS.map((resident) => ({
      id: resident.id,
      x: resident.x,
      y: resident.y,
      sex: resident.sex,
      bornAtMinute: resident.bornAtMinute,
    })),
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
      { id: 'plank', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 4,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood', 'stone', 'food', 'plank'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 18 },
      { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'stone', quantity: 10 },
      { facilityId: 'storage-1', slotId: 'storage-1:slot-3', resourceId: 'food', quantity: 16 },
      { facilityId: 'storage-1', slotId: 'storage-1:slot-4', resourceId: 'plank', quantity: 3 },
    ],
    laborCatalog: [
      { facilityKind: 'builders-workshop', maxWorkers: 2 },
      { facilityKind: 'test-gather', maxWorkers: 2 },
      { facilityKind: 'test-mill', maxWorkers: 2 },
    ],
    initialLaborEligibility: RESIDENTS.map((resident) => ({
      residentId: resident.id,
      eligible: resident.eligible,
    })),
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [
      { id: 'grove-1', x: 15, y: 11, kind: 'timber', resourceId: 'wood', quantity: 6 },
      { id: 'grove-2', x: 16, y: 10, kind: 'timber', resourceId: 'wood', quantity: 6 },
      { id: 'grove-3', x: 15, y: 9, kind: 'timber', resourceId: 'wood', quantity: 6 },
    ],
    constructionCatalog: [{ facilityKind: 'simple-facility', resourceId: 'wood', quantity: 2 }],
    productionCatalog: [
      {
        facilityKind: 'test-mill',
        jobId: 'dev-saw',
        inputs: [{ resourceId: 'wood', quantity: 1 }],
        outputs: [{ resourceId: 'plank', quantity: 1 }],
        outputCapacity: 4,
      },
    ],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 800 }],
    mealQuantity: 1,
    initialFood: RESIDENTS.map((resident) => ({
      residentId: resident.id,
      hungryAt: OPENING_MINUTE + 800,
      lastMealAt: OPENING_MINUTE,
    })),
    housingCatalog: [{ facilityKind: 'simple-facility', residentCapacity: 4 }],
    housingSeed: 1,
    cropCatalog: [{ cropId: 'grain', resourceId: 'food', growthGameMinutes: 90, yieldQuantity: 1 }],
    treeCatalog: [
      {
        speciesId: 'pine',
        growthGameMinutes: 90,
        woodResourceId: 'wood',
        woodQuantity: 1,
        fruitResourceId: null,
        fruitQuantity: 0,
        fruitRegenGameMinutes: 0,
      },
      {
        speciesId: 'fruit',
        growthGameMinutes: 90,
        woodResourceId: 'wood',
        woodQuantity: 1,
        fruitResourceId: 'food',
        fruitQuantity: 1,
        fruitRegenGameMinutes: 1_440,
      },
    ],
  };
}

const ROADS: readonly { x: number; y: number }[] = [
  ...range(1, 13).map((x) => ({ x, y: 7 })),
  ...range(4, 11).map((y) => ({ x: 4, y })),
  ...range(3, 11).map((y) => ({ x: 8, y })),
  ...range(2, 12).map((y) => ({ x: 12, y })),
  { x: 13, y: 2 },
  { x: 13, y: 3 },
  { x: 13, y: 8 },
  { x: 14, y: 8 },
];

const PLOTS = [
  { id: 'plot-1', x: 14, y: 2 },
  { id: 'plot-2', x: 15, y: 2 },
  { id: 'plot-3', x: 16, y: 2 },
  { id: 'plot-4', x: 14, y: 3 },
  { id: 'plot-5', x: 15, y: 3 },
];

/** Roads, staffing, one open build, fields, and plantings, then a short work morning. */
export function prepareShowcaseVillage(state: GameState): GameState {
  let current = state;

  const seen = new Set<string>();

  for (const road of ROADS) {
    const key = `${road.x},${road.y}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    current = applied(placeRoad(current, road), `road ${key}`);
  }

  current = applied(setWorkerTarget(current, 'workshop-1', 2), 'workshop staff');
  current = applied(setWorkerTarget(current, 'gather-1', 2), 'gather staff');
  current = applied(setWorkerTarget(current, 'mill-1', 2), 'mill staff');
  current = applied(
    placeFacility(current, { kind: 'simple-facility', anchor: { x: 15, y: 8 }, rotation: 0 }),
    'house site',
  );

  for (const plot of PLOTS) {
    current = applied(registerPlot(current, { plotId: plot.id, x: plot.x, y: plot.y }), plot.id);
  }

  for (const plot of PLOTS.slice(0, 2)) {
    current = applied(sowCrop(current, { plotId: plot.id, cropId: 'grain' }), `sow ${plot.id}`);
  }

  for (const tree of [
    { x: 16, y: 12, speciesId: 'pine' },
    { x: 14, y: 12, speciesId: 'pine' },
  ]) {
    current = applied(plantTree(current, tree), `plant ${tree.x},${tree.y}`);
  }

  const minuteMs = 60_000 / 1_440;

  for (let minute = 0; minute < 18; minute += 1) {
    const stepped = advance(current, minuteMs);

    if (!stepped.ok) {
      throw new Error('showcase advance was rejected');
    }

    current = stepped.state;
  }

  return current;
}

function applied(
  result: { ok: boolean; state: GameState; reason?: string },
  label: string,
): GameState {
  if (!result.ok) {
    throw new Error(`${label} failed (${result.reason ?? 'unknown'})`);
  }

  return result.state;
}

function range(from: number, to: number): number[] {
  const values: number[] = [];

  for (let value = from; value <= to; value += 1) {
    values.push(value);
  }

  return values;
}
