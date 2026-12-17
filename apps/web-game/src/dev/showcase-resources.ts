import type { GameState, StageDefinition } from 'game-core';
import { MVP_STAGE, placeFacility, registerPlot } from 'game-core';

/** Dev-only board of every resource visual the renderer already draws. */
export const SHOWCASE_RESOURCE_ID = 'dev-showcase-resources';

export const RESOURCE_WIDTH = 16;
export const RESOURCE_HEIGHT = 20;

/** Mid-board. The opening view is high enough to hold every row. */
export const RESOURCE_VIEW_TARGET = { x: 7, z: 9 } as const;

export const RESOURCE_VIEW_HEIGHT = 24;

const OPENING_MINUTE = 10 * 60;
const ADULT_AGE = 18 * 1_440;
const ELDERLY_AGE = 60 * 1_440;
const GROWTH_MINUTES = 20_000;

/** The four resources the current catalogs actually use. */
const RESOURCES = ['wood', 'stone', 'food', 'plank'] as const;

const COLUMNS = [
  { resourceId: 'wood', x: 1 },
  { resourceId: 'stone', x: 4 },
  { resourceId: 'food', x: 7 },
  { resourceId: 'plank', x: 10 },
] as const;

const TREE_Y = 18;
const PILE_Y = 16;
const CARRY_Y = 14;
const FIELD_Y = 12;
const MILL_Y = 7;

/** One paused sheet of resource states. Nobody is assigned work. */
export function showcaseResourceStage(): StageDefinition {
  const width = RESOURCE_WIDTH;
  const height = RESOURCE_HEIGHT;
  const terrain = Array.from({ length: width * height }, () => ({
    kind: 'ground',
    buildable: true,
    walkable: true,
  }));
  const people = COLUMNS.map((column) => ({
    id: `resident-${column.resourceId}`,
    x: column.x,
    y: CARRY_Y,
  }));

  return {
    ...MVP_STAGE,
    stageId: SHOWCASE_RESOURCE_ID,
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
      naturalElements: [{ id: 'grove-1', x: 13, y: TREE_Y, kind: 'timber' }],
    },
    facilityCatalog: [
      { kind: 'simple-facility', width: 2, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-mill', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'storage-empty', kind: 'storage', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-partial', kind: 'storage', anchor: { x: 4, y: 0 }, rotation: 0 },
      { id: 'storage-full', kind: 'storage', anchor: { x: 8, y: 0 }, rotation: 0 },
      { id: 'mill-empty', kind: 'test-mill', anchor: { x: 0, y: MILL_Y }, rotation: 0 },
      { id: 'mill-input', kind: 'test-mill', anchor: { x: 4, y: MILL_Y }, rotation: 0 },
      { id: 'mill-output', kind: 'test-mill', anchor: { x: 8, y: MILL_Y }, rotation: 0 },
      { id: 'mill-both', kind: 'test-mill', anchor: { x: 12, y: MILL_Y }, rotation: 0 },
    ],
    residents: people.map((person) => ({
      id: person.id,
      x: person.x,
      y: person.y,
      sex: 'female' as const,
      bornAtMinute: -30_000,
    })),
    resourceCatalog: RESOURCES.map((id) => ({ id, unitVolume: 1 })),
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 4,
        slotCapacityVolume: 40,
        allowedResourceIds: [...RESOURCES],
      },
    ],
    initialStorage: [
      {
        facilityId: 'storage-partial',
        slotId: 'storage-partial:slot-1',
        resourceId: 'wood',
        quantity: 1,
      },
      {
        facilityId: 'storage-partial',
        slotId: 'storage-partial:slot-3',
        resourceId: 'food',
        quantity: 4,
      },
      ...RESOURCES.map((resourceId, index) => ({
        facilityId: 'storage-full',
        slotId: `storage-full:slot-${index + 1}`,
        resourceId,
        quantity: 4,
      })),
    ],
    laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 1 }],
    initialLaborEligibility: people.map((person) => ({
      residentId: person.id,
      eligible: true,
    })),
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [
      { id: 'grove-1', x: 13, y: TREE_Y, kind: 'timber', resourceId: 'wood', quantity: 4 },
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
    initialFood: people.map((person) => ({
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

/**
 * Rows from north to south: fruit and timber, ground piles, carriers,
 * the field harvest, then empty / partial / full storage, the four mill stocks,
 * and the house site.
 */
export function prepareShowcaseResources(state: GameState): GameState {
  let current = applied(
    placeFacility(state, { kind: 'simple-facility', anchor: { x: 12, y: 0 }, rotation: 0 }),
    'house site',
  );
  const foodColumn = COLUMNS.find((column) => column.resourceId === 'food');

  if (foodColumn === undefined) {
    throw new Error('food column missing');
  }

  current = applied(
    registerPlot(current, { plotId: 'plot-food', x: foodColumn.x, y: FIELD_Y }),
    'food field',
  );

  const now = OPENING_MINUTE;
  current = {
    ...current,
    agriculture: {
      ...current.agriculture,
      yields: [{ plotId: 'plot-food', resourceId: 'food', quantity: 3 }],
    },
    forestry: {
      trees: [
        tree('pine-mature', 1, TREE_Y, 'pine', now - GROWTH_MINUTES, 'mature', null),
        tree('fruit-ready', foodColumn.x, TREE_Y, 'fruit', now - GROWTH_MINUTES, 'mature', 0),
      ],
      yields: COLUMNS.map((column) => ({
        id: `yield-${column.resourceId}`,
        x: column.x,
        y: PILE_Y,
        resourceId: column.resourceId,
        quantity: 3,
      })),
      carries: COLUMNS.map((column) => ({
        residentId: `resident-${column.resourceId}`,
        resourceId: column.resourceId,
        quantity: 1,
        yieldId: `yield-${column.resourceId}`,
      })),
      tasks: [],
      nextSerial: 20,
    },
    constructionProgress: {
      ...current.constructionProgress,
      siteStock: [{ orderId: 'order-1', resourceId: 'wood', quantity: 1 }],
    },
    production: {
      ...current.production,
      inputStock: [
        { facilityId: 'mill-input', resourceId: 'wood', quantity: 2 },
        { facilityId: 'mill-both', resourceId: 'wood', quantity: 2 },
      ],
      outputBuffer: [
        { facilityId: 'mill-output', resourceId: 'plank', quantity: 2 },
        { facilityId: 'mill-both', resourceId: 'plank', quantity: 2 },
      ],
    },
  };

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
