import type { StageDefinition } from 'game-core';
import { MVP_STAGE } from 'game-core';

/** Dev-only food loop. It is not the MVP stage. */
export function foodScenarioStage(): StageDefinition {
  const width = 16;
  const height = 16;
  const start = 7 * 60 + 50;
  const nextMorning = 8 * 60;
  const threeDays = 3 * MVP_STAGE.ticksPerDay;

  return {
    ...MVP_STAGE,
    stageId: 'dev-food-scenario',
    world: {
      width,
      height,
      cellSize: 1,
      terrain: Array.from({ length: width * height }, () => ({
        kind: 'ground',
        buildable: true,
        walkable: true,
      })),
      naturalElements: [],
    },
    facilityCatalog: [
      { kind: 'pantry', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'pantry-1', kind: 'pantry', anchor: { x: 2, y: 2 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 12, y: 4 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-1', x: 4, y: 3 },
      { id: 'resident-doomed', x: 8, y: 8 },
      { id: 'resident-safe', x: 8, y: 10 },
      { id: 'hero-1', x: 6, y: 6 },
    ],
    resourceCatalog: [
      { id: 'food', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 40,
        allowedResourceIds: ['food'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 2 },
    ],
    initialOutputBuffer: [
      { facilityId: 'pantry-1', resourceId: 'food', quantity: 1 },
      { facilityId: 'pantry-1', resourceId: 'stone', quantity: 1 },
    ],
    laborCatalog: [],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-doomed', eligible: true },
      { residentId: 'resident-safe', eligible: true },
    ],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 2 }],
    mealQuantity: 1,
    initialFood: [
      { residentId: 'resident-1', hungryAt: start, lastMealAt: start },
      { residentId: 'resident-doomed', hungryAt: 0, lastMealAt: nextMorning - threeDays },
      { residentId: 'resident-safe', hungryAt: start, lastMealAt: nextMorning - threeDays + 1 },
      // Formerly meal-exempt. A recent meal keeps the three demonstration rations for the other residents.
      { residentId: 'hero-1', hungryAt: start + threeDays, lastMealAt: start },
    ],
    initialDay: 1,
    initialMinuteOfDay: start,
  };
}
