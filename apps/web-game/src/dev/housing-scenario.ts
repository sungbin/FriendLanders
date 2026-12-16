import type { StageDefinition } from 'game-core';
import { MVP_STAGE } from 'game-core';

/**
 * Dev-only housing and sleep scene.
 * Storage is roomy so a full warehouse does not hide the walk home.
 * This is not the MVP city.
 */
export function housingScenarioStage(): StageDefinition {
  const width = 16;
  const height = 16;

  return {
    ...MVP_STAGE,
    stageId: 'dev-housing-scenario',
    initialMinuteOfDay: 16 * 60 + 20,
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
      { id: 'house-1', kind: 'house', anchor: { x: 2, y: 2 }, rotation: 0 },
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 4, y: 8 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 6 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-1', x: 7, y: 8 },
      { id: 'resident-2', x: 14, y: 14 },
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
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-2', eligible: true },
    ],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 8, y: 8, kind: 'timber', resourceId: 'wood', quantity: 4 }],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    initialFood: [
      { residentId: 'resident-1', hungryAt: 8 * 60, lastMealAt: 8 * 60 },
      { residentId: 'resident-2', hungryAt: 8 * 60, lastMealAt: 8 * 60 },
    ],
  };
}
