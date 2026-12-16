import type { StageDefinition } from 'game-core';
import { MVP_STAGE } from 'game-core';

/** Dev-only production loop. It is not the MVP stage. */
export function productionScenarioStage(): StageDefinition {
  const width = 16;
  const height = 16;

  return {
    ...MVP_STAGE,
    stageId: 'dev-production-scenario',
    initialMinuteOfDay: 8 * 60,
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
      { kind: 'test-mill', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'mill-1', kind: 'test-mill', anchor: { x: 2, y: 2 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 11, y: 4 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 8, y: 4 }],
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
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 2 },
    ],
    laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 2 }],
    heroCatalog: [],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    initialAcquiredHeroes: [],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [
      {
        facilityKind: 'test-mill',
        jobId: 'dev-saw',
        inputs: [{ resourceId: 'wood', quantity: 1 }],
        outputs: [{ resourceId: 'plank', quantity: 1 }],
        outputCapacity: 1,
      },
    ],
  };
}
