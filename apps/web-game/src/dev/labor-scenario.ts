import type { StageDefinition } from 'game-core';
import { MVP_STAGE } from 'game-core';

/** Dev-only city. It is not the MVP stage and is not the production opening play. */
export function laborScenarioStage(): StageDefinition {
  const width = 16;
  const height = 16;

  return {
    ...MVP_STAGE,
    stageId: 'dev-labor-scenario',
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
      ...MVP_STAGE.facilityCatalog,
      { kind: 'test-labor', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'labor-1', kind: 'test-labor', anchor: { x: 6, y: 6 }, rotation: 0 },
      { id: 'labor-2', kind: 'test-labor', anchor: { x: 2, y: 2 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-1', x: 10, y: 6 },
      { id: 'resident-2', x: 11, y: 6 },
      { id: 'resident-3', x: 12, y: 6 },
    ],
    resourceCatalog: [],
    storageCatalog: [],
    initialStorage: [],
    // Four seats and three residents: the old third seat was a hero outside the general target.
    laborCatalog: [{ facilityKind: 'test-labor', maxWorkers: 4 }],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-2', eligible: true },
      { residentId: 'resident-3', eligible: true },
    ],
  };
}
