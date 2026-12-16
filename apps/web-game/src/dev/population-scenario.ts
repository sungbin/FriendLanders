import type { StageDefinition } from 'game-core';
import { MVP_STAGE } from 'game-core';

/**
 * Dev-only population scene.
 * Age bounds, birth chance, and the aging roll are scene values.
 * Storage is roomy so a full warehouse does not hide the morning.
 * This is not the MVP city.
 */
export function populationScenarioStage(): StageDefinition {
  const width = 16;
  const height = 16;
  const opening = 7 * 60 + 50;

  return {
    ...MVP_STAGE,
    stageId: 'dev-population-scenario',
    initialMinuteOfDay: opening,
    adultAtMinute: 120,
    elderlyAtMinute: 1_000,
    populationSeed: 1,
    birthChancePerDay: 1,
    agingDeathChancePerDay: 1,
    maxBirthsPerJudgment: 1,
    housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
    housingSeed: 1,
    world: {
      width,
      height,
      cellSize: 1,
      terrain: Array.from({ length: width * height }, () => ({
        kind: 'ground',
        buildable: true,
        walkable: true,
      })),
      naturalElements: [{ id: 'tree-1', x: 8, y: 8, kind: 'timber' }],
    },
    facilityCatalog: [
      { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'house-1', kind: 'house', anchor: { x: 3, y: 3 }, rotation: 0 },
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 6, y: 8 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 10, y: 8 }, rotation: 0 },
    ],
    residents: [
      { id: 'elder-1', x: 4, y: 4, sex: 'male', bornAtMinute: opening - 1_000 },
      { id: 'woman-1', x: 5, y: 5, sex: 'female', bornAtMinute: opening - 200 },
      { id: 'man-1', x: 8, y: 5, sex: 'male', bornAtMinute: opening - 200 },
      { id: 'child-1', x: 12, y: 12, sex: 'female', bornAtMinute: opening },
    ],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 4,
        slotCapacityVolume: 8,
        allowedResourceIds: ['wood', 'food'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 8 },
    ],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    initialLaborEligibility: [
      { residentId: 'woman-1', eligible: true },
      { residentId: 'child-1', eligible: true },
    ],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 8, y: 8, kind: 'timber', resourceId: 'wood', quantity: 4 }],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    initialFood: [
      { residentId: 'elder-1', hungryAt: opening, lastMealAt: opening },
      { residentId: 'woman-1', hungryAt: opening, lastMealAt: opening },
      { residentId: 'man-1', hungryAt: opening, lastMealAt: opening },
      { residentId: 'child-1', hungryAt: opening, lastMealAt: opening },
    ],
  };
}
