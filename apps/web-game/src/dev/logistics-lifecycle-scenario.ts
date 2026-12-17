import type { StageDefinition } from 'game-core';

import { forestryScenarioStage } from './forestry-scenario';

/**
 * Dev-only lifecycle scene. Capacity here is a test fixture, not a product balance.
 * The capacity-1 forestry scene stays available as forestryScenario.
 */
export function logisticsLifecycleScenarioStage(): StageDefinition {
  return {
    ...forestryScenarioStage(),
    stageId: 'dev-logistics-lifecycle',
  };
}

/** Dev-only forestry scene with room to keep hauling. Not a balance change. */
export function forestryRoomyScenarioStage(): StageDefinition {
  const base = forestryScenarioStage();

  return {
    ...base,
    stageId: 'dev-forestry-roomy',
    storageCatalog: base.storageCatalog.map((definition) => ({
      ...definition,
      slotCount: 4,
      slotCapacityVolume: 8,
    })),
    initialStorage: [],
  };
}
