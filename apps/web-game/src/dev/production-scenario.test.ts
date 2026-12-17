import { createPlay, MVP_STAGE, totalQuantity } from 'game-core';
import { describe, expect, it } from 'vitest';

import { productionScenarioStage } from './production-scenario';

describe('dev production scenario', () => {
  it('keeps its definitions on the scenario stage and leaves the MVP city unchanged', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.productionCatalog).toEqual([]);
    expect(mvp.stage.resourceCatalog.map((resource) => resource.id)).toEqual([
      'wood',
      'stone',
      'food',
    ]);
    expect(totalQuantity(mvp, 'wood')).toBe(24);

    const stage = productionScenarioStage();
    expect(stage.stageId).not.toBe(MVP_STAGE.stageId);
    const state = createPlay(stage, { playId: 'dev' });
    expect(state.labor.facilities.map((facility) => facility.facilityId)).toEqual(['mill-1']);
    expect(state.labor.facilities[0]?.generalTarget).toBe(0);
    expect(totalQuantity(state, 'wood')).toBe(2);
    expect(totalQuantity(state, 'plank')).toBe(0);
    expect(state.construction.facilities.map((facility) => facility.id).sort()).toEqual([
      'mill-1',
      'storage-1',
    ]);
    expect(state.economy.storage[0]?.slots).toHaveLength(2);
  });
});
