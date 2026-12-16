import { createPlay, MVP_STAGE, placeFacility, totalQuantity } from 'game-core';
import { describe, expect, it } from 'vitest';

import { constructionScenarioStage } from './construction-scenario';

describe('dev construction scenario', () => {
  it('stays off the MVP city and can register an order before it is built', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.constructionCatalog).toEqual([]);
    expect(totalQuantity(mvp, 'wood')).toBe(24);

    const stage = constructionScenarioStage();
    expect(stage.stageId).not.toBe(MVP_STAGE.stageId);
    const state = createPlay(stage, { playId: 'dev' });
    expect(totalQuantity(state, 'wood')).toBe(2);
    expect(state.labor.facilities.map((facility) => facility.facilityId)).toEqual(['workshop-1']);

    const placed = placeFacility(state, { kind: 'storage', anchor: { x: 6, y: 8 }, rotation: 0 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) {
      return;
    }

    expect(placed.state.construction.orders).toHaveLength(1);
    expect(
      placed.state.construction.facilities.some((facility) => facility.id.startsWith('order-')),
    ).toBe(false);
  });
});
