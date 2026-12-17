import type { GameState, StageDefinition } from 'game-core';
import { MVP_STAGE, placeFacility, placeRoad, registerPlot, setDestination } from 'game-core';

/** Dev-only catalog of every current model. It is not a product stage. */
export const SHOWCASE_GALLERY_ID = 'dev-showcase-gallery';

export const GALLERY_WIDTH = 18;
export const GALLERY_HEIGHT = 14;

/** Center of the board. The opening view is pulled back far enough to hold it. */
export const GALLERY_VIEW_TARGET = { x: 9, z: 7 } as const;

export const GALLERY_VIEW_HEIGHT = 18;

/** The walking resident and the cell the move marker points at. */
export const GALLERY_MOVE = { residentId: 'resident-walk', x: 16, y: 8 } as const;

const OPENING_MINUTE = 10 * 60;
const ADULT_AGE = 18 * 1_440;
const ELDERLY_AGE = 60 * 1_440;
const GROWTH_MINUTES = 20_000;

type Person = {
  id: string;
  x: number;
  y: number;
  sex: 'male' | 'female';
  bornAtMinute: number;
};

const PEOPLE: readonly Person[] = [
  { id: 'resident-man', x: 1, y: 8, sex: 'male', bornAtMinute: -30_000 },
  { id: 'resident-woman', x: 2, y: 8, sex: 'female', bornAtMinute: -30_000 },
  { id: 'resident-boy', x: 3, y: 8, sex: 'male', bornAtMinute: 400 },
  { id: 'resident-girl', x: 4, y: 8, sex: 'female', bornAtMinute: 450 },
  { id: 'resident-elder-m', x: 5, y: 8, sex: 'male', bornAtMinute: -90_000 },
  { id: 'resident-elder-f', x: 6, y: 8, sex: 'female', bornAtMinute: -90_000 },
  { id: 'resident-log', x: 8, y: 8, sex: 'male', bornAtMinute: -30_000 },
  { id: 'resident-stone', x: 9, y: 8, sex: 'female', bornAtMinute: -30_000 },
  { id: 'resident-food', x: 10, y: 8, sex: 'male', bornAtMinute: -30_000 },
  { id: 'resident-plank', x: 11, y: 8, sex: 'female', bornAtMinute: -30_000 },
  { id: GALLERY_MOVE.residentId, x: 13, y: 8, sex: 'male', bornAtMinute: -30_000 },
];

/** One of every model, posed for a design look. The clock stays at mid-morning. */
export function showcaseGalleryStage(): StageDefinition {
  const width = GALLERY_WIDTH;
  const height = GALLERY_HEIGHT;
  const terrain = Array.from({ length: width * height }, () => ({
    kind: 'ground',
    buildable: true,
    walkable: true,
  }));
  const paint = (x: number, y: number, kind: string, walkable: boolean): void => {
    terrain[y * width + x] = { kind, buildable: false, walkable };
  };

  for (const x of [0, 1, 2]) {
    paint(x, 13, 'water', false);
  }

  paint(4, 13, 'restricted', true);
  paint(5, 13, 'restricted', true);

  return {
    ...MVP_STAGE,
    stageId: SHOWCASE_GALLERY_ID,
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
      naturalElements: [{ id: 'grove-1', x: 15, y: 12, kind: 'timber' }],
    },
    facilityCatalog: [
      { kind: 'simple-facility', width: 2, depth: 1, rotationAllowed: false },
      { kind: 'builders-workshop', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-gather', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-mill', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'house-1', kind: 'simple-facility', anchor: { x: 1, y: 4 }, rotation: 0 },
      { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 4, y: 4 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 8, y: 4 }, rotation: 0 },
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 12, y: 4 }, rotation: 0 },
      { id: 'mill-1', kind: 'test-mill', anchor: { x: 15, y: 4 }, rotation: 0 },
    ],
    residents: PEOPLE.map((person) => ({
      id: person.id,
      x: person.x,
      y: person.y,
      sex: person.sex,
      bornAtMinute: person.bornAtMinute,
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
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 6 },
      { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'stone', quantity: 6 },
      { facilityId: 'storage-1', slotId: 'storage-1:slot-3', resourceId: 'food', quantity: 6 },
      { facilityId: 'storage-1', slotId: 'storage-1:slot-4', resourceId: 'plank', quantity: 4 },
    ],
    laborCatalog: [
      { facilityKind: 'builders-workshop', maxWorkers: 2 },
      { facilityKind: 'test-gather', maxWorkers: 2 },
      { facilityKind: 'test-mill', maxWorkers: 2 },
    ],
    initialLaborEligibility: PEOPLE.map((person) => ({
      residentId: person.id,
      eligible: person.bornAtMinute < 0,
    })),
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [
      { id: 'grove-1', x: 15, y: 12, kind: 'timber', resourceId: 'wood', quantity: 4 },
    ],
    constructionCatalog: [
      { facilityKind: 'simple-facility', resourceId: 'wood', quantity: 2 },
      { facilityKind: 'builders-workshop', resourceId: 'wood', quantity: 2 },
    ],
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
    initialFood: PEOPLE.map((person) => ({
      residentId: person.id,
      hungryAt: OPENING_MINUTE + 800,
      lastMealAt: OPENING_MINUTE,
    })),
    housingCatalog: [{ facilityKind: 'simple-facility', residentCapacity: 4 }],
    housingSeed: 1,
    cropCatalog: [
      { cropId: 'grain', resourceId: 'food', growthGameMinutes: GROWTH_MINUTES, yieldQuantity: 2 },
    ],
    treeCatalog: [
      {
        speciesId: 'pine',
        growthGameMinutes: GROWTH_MINUTES,
        woodResourceId: 'wood',
        woodQuantity: 2,
        fruitResourceId: null,
        fruitQuantity: 0,
        fruitRegenGameMinutes: 0,
      },
      {
        speciesId: 'fruit',
        growthGameMinutes: GROWTH_MINUTES,
        woodResourceId: 'wood',
        woodQuantity: 1,
        fruitResourceId: 'food',
        fruitQuantity: 1,
        fruitRegenGameMinutes: 1_440,
      },
    ],
  };
}

/** Roads, scaffolds, fields, trees, carried goods, and one walker. No workers are assigned. */
export function prepareShowcaseGallery(state: GameState): GameState {
  let current = state;

  for (let x = 0; x < GALLERY_WIDTH; x += 1) {
    current = applied(placeRoad(current, { x, y: 0 }), `road ${x},0`);
  }

  current = applied(placeRoad(current, { x: 8, y: 1 }), 'road spur 1');
  current = applied(placeRoad(current, { x: 8, y: 2 }), 'road spur 2');
  current = applied(
    placeFacility(current, { kind: 'simple-facility', anchor: { x: 1, y: 1 }, rotation: 0 }),
    'house site',
  );
  current = applied(
    placeFacility(current, { kind: 'builders-workshop', anchor: { x: 4, y: 1 }, rotation: 0 }),
    'workshop site',
  );

  for (const plot of [
    { id: 'plot-empty', x: 1, y: 10 },
    { id: 'plot-growing', x: 3, y: 10 },
    { id: 'plot-mature', x: 5, y: 10 },
    { id: 'plot-yield', x: 7, y: 10 },
  ]) {
    current = applied(registerPlot(current, { plotId: plot.id, x: plot.x, y: plot.y }), plot.id);
  }

  const now = OPENING_MINUTE;
  const halfway = now - GROWTH_MINUTES / 2;
  current = {
    ...current,
    agriculture: {
      ...current.agriculture,
      plots: current.agriculture.plots.map((plot) => {
        if (plot.id === 'plot-growing') {
          return { ...plot, cropId: 'grain', sownAt: halfway, phase: 'growing' as const };
        }

        if (plot.id === 'plot-mature') {
          return {
            ...plot,
            cropId: 'grain',
            sownAt: now - GROWTH_MINUTES,
            phase: 'mature' as const,
          };
        }

        return plot;
      }),
      yields: [{ plotId: 'plot-yield', resourceId: 'food', quantity: 2 }],
    },
    forestry: {
      trees: [
        tree('pine-sapling', 1, 12, 'pine', now, 'growing', null),
        tree('pine-growing', 3, 12, 'pine', halfway, 'growing', null),
        tree('pine-mature', 5, 12, 'pine', now - GROWTH_MINUTES, 'mature', null),
        tree('fruit-sapling', 7, 12, 'fruit', now, 'growing', null),
        tree('fruit-bare', 9, 12, 'fruit', now - GROWTH_MINUTES, 'mature', now + GROWTH_MINUTES),
        tree('fruit-ready', 11, 12, 'fruit', now - GROWTH_MINUTES, 'mature', 0),
      ],
      yields: [{ id: 'yield-logs', x: 13, y: 12, resourceId: 'wood', quantity: 3 }],
      carries: [
        { residentId: 'resident-log', resourceId: 'wood', quantity: 1, yieldId: 'yield-logs' },
        { residentId: 'resident-stone', resourceId: 'stone', quantity: 1, yieldId: 'shown-stone' },
        { residentId: 'resident-food', resourceId: 'food', quantity: 1, yieldId: 'shown-food' },
        { residentId: 'resident-plank', resourceId: 'plank', quantity: 1, yieldId: 'shown-plank' },
      ],
      tasks: [],
      nextSerial: 20,
    },
    constructionProgress: {
      ...current.constructionProgress,
      siteStock: [
        { orderId: 'order-1', resourceId: 'wood', quantity: 1 },
        { orderId: 'order-2', resourceId: 'wood', quantity: 2 },
      ],
      work: [{ orderId: 'order-2', remainingUnits: 62_500_000n, remainingFraction: 0 }],
    },
    production: {
      ...current.production,
      inputStock: [{ facilityId: 'mill-1', resourceId: 'wood', quantity: 2 }],
      outputBuffer: [{ facilityId: 'mill-1', resourceId: 'plank', quantity: 2 }],
    },
  };

  current = applied(
    setDestination(current, GALLERY_MOVE.residentId, { x: GALLERY_MOVE.x, y: GALLERY_MOVE.y }),
    'walker',
  );
  return current;
}

function tree(
  id: string,
  x: number,
  y: number,
  speciesId: string,
  plantedAt: number,
  phase: 'growing' | 'mature',
  fruitReadyAt: number | null,
): GameState['forestry']['trees'][number] {
  return { id, x, y, speciesId, plantedAt, phase, fruitReadyAt };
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
