import type { StageDefinition } from 'game-core';
import { MVP_STAGE } from 'game-core';

/** Dev-only construction loop. It is not the MVP stage. */
export function constructionScenarioStage(): StageDefinition {
  const width = 16;
  const height = 16;

  return {
    ...MVP_STAGE,
    stageId: 'dev-construction-scenario',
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
      { kind: 'builders-workshop', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 2, y: 2 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 11, y: 4 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 8, y: 4 }],
    resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [
      {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 2,
      },
    ],
    laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 2 }],
    heroCatalog: [],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    initialAcquiredHeroes: [],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [{ facilityKind: 'storage', resourceId: 'wood', quantity: 1 }],
  };
}
