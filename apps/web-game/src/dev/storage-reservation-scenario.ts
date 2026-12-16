import type { StageDefinition } from 'game-core';
import { MVP_STAGE } from 'game-core';

/** Dev-only inbound reservation loop. It is not the MVP stage. */
export function storageReservationScenarioStage(): StageDefinition {
  const width = 16;
  const height = 16;

  return {
    ...MVP_STAGE,
    stageId: 'dev-storage-reservation',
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
      { kind: 'test-gather', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 4, y: 4 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 12, y: 4 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-1', x: 8, y: 7 },
      { id: 'resident-2', x: 7, y: 8 },
    ],
    resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 1,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    heroCatalog: [],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-2', eligible: true },
    ],
    initialAcquiredHeroes: [],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 8, y: 8, kind: 'timber', resourceId: 'wood', quantity: 4 }],
  };
}
