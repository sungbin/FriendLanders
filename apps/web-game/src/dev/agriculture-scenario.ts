import type { StageDefinition } from 'game-core';
import { MVP_STAGE } from 'game-core';

/** Dev-only crop loop. It is not the MVP stage. */
export function agricultureScenarioStage(): StageDefinition {
  const width = 16;
  const height = 16;
  const terrain = Array.from({ length: width * height }, () => ({
    kind: 'ground',
    buildable: true,
    walkable: true,
  }));
  const paint = (
    x: number,
    y: number,
    kind: string,
    buildable: boolean,
    walkable: boolean,
  ): void => {
    terrain[y * width + x] = { kind, buildable, walkable };
  };

  paint(0, 0, 'water', false, false);
  paint(1, 0, 'restricted', false, true);

  return {
    ...MVP_STAGE,
    stageId: 'dev-agriculture-scenario',
    world: {
      width,
      height,
      cellSize: 1,
      terrain,
      naturalElements: [{ id: 'natural-1', x: 3, y: 3, kind: 'unspecified' }],
    },
    facilityCatalog: [
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'shed', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'shed-1', kind: 'shed', anchor: { x: 5, y: 1 }, rotation: 0 },
      { id: 'storage-near', kind: 'storage', anchor: { x: 4, y: 4 }, rotation: 0 },
      { id: 'storage-far', kind: 'storage', anchor: { x: 12, y: 4 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-1', x: 4, y: 6 },
      { id: 'hero-1', x: 8, y: 8 },
    ],
    resourceCatalog: [
      { id: 'food', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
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
    laborCatalog: [],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    initialFood: [
      { residentId: 'resident-1', hungryAt: 8 * 60, lastMealAt: 8 * 60 },
      // Formerly meal-exempt. Kept fed so this scene still shows resident-1 eating.
      { residentId: 'hero-1', hungryAt: 8 * 60 + 10_000, lastMealAt: 8 * 60 },
    ],
    initialDay: 1,
    initialMinuteOfDay: 8 * 60,
    cropCatalog: [{ cropId: 'grain', resourceId: 'food', growthGameMinutes: 60, yieldQuantity: 1 }],
  };
}
