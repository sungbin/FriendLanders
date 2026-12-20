import { MVP_STAGE, type StageDefinition } from 'game-core';
import { flatWorld } from './world';

function millStage(
  id: string,
  loads: number[],
  blocked: boolean,
  workers: number,
): StageDefinition {
  const residents = Array.from({ length: workers }, (_, i) => ({
    id: 'resident-' + (i + 1),
    x: 3,
    y: 3 + i * 3,
  }));
  return {
    ...MVP_STAGE,
    stageId: id,
    world: flatWorld(16, 16, []),
    initialMinuteOfDay: 480,
    workStartMinute: 0,
    workEndMinute: 1439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    facilityCatalog: ['mill', 'storage'].map((kind) => ({
      kind,
      width: 1,
      depth: 1,
      rotationAllowed: false,
    })),
    initialFacilities: [
      ...loads.map((_, i) => ({
        id: 'mill-' + (i + 1),
        kind: 'mill',
        anchor: { x: 2, y: 3 + i * 3 },
        rotation: 0 as const,
      })),
      { id: 'storage-1', kind: 'storage', anchor: { x: 12, y: 4 }, rotation: 0 },
    ],
    residents,
    initialLaborEligibility: residents.map((r) => ({ residentId: r.id, eligible: true })),
    laborCatalog: [{ facilityKind: 'mill', maxWorkers: 2 }],
    resourceCatalog: ['plank', 'wood', 'stone', 'food'].map((id) => ({ id, unitVolume: 1 })),
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 1,
        allowedResourceIds: ['plank', 'wood', 'stone'],
      },
    ],
    initialStorage: blocked
      ? [{ facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'stone', quantity: 1 }]
      : [],
    productionCatalog: [
      {
        facilityKind: 'mill',
        jobId: 'saw',
        inputs: [{ resourceId: 'wood', quantity: 1 }],
        outputs: [{ resourceId: 'plank', quantity: 1 }],
        outputCapacity: 4,
      },
    ],
    initialOutputBuffer: loads.map((quantity, i) => ({
      facilityId: 'mill-' + (i + 1),
      resourceId: 'plank',
      quantity,
    })),
    initialSources: [],
    gatheringCatalog: [],
    constructionCatalog: [],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
    mealQuantity: 1,
    initialFood: residents.map((r) => ({ residentId: r.id, hungryAt: 100000, lastMealAt: 480 })),
  };
}
export const buffer = { createStage: () => millStage('fg09-buffer', [4], false, 2) };
export const queue = { createStage: () => millStage('fg09-queue', [1, 1], true, 2) };
export const interrupt = { createStage: () => millStage('fg09-interrupt', [1], false, 1) };
export const recovery = { createStage: () => millStage('fg09-recovery', [1], false, 2) };
