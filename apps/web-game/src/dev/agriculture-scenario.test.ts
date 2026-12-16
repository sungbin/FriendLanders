import { createPlay, MVP_STAGE, totalQuantity } from 'game-core';
import { describe, expect, it } from 'vitest';

import { agricultureScenarioStage } from './agriculture-scenario';

describe('dev agriculture scenario', () => {
  it('keeps its crop definitions off the MVP city', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.agriculture.plots).toEqual([]);
    expect(totalQuantity(mvp, 'wood')).toBe(24);
    expect(totalQuantity(mvp, 'stone')).toBe(16);
    expect(totalQuantity(mvp, 'food')).toBe(8);

    const state = createPlay(agricultureScenarioStage(), { playId: 'dev' });
    expect(state.time.minuteOfDay).toBe(8 * 60);
    expect(state.stage.cropCatalog.map((crop) => crop.cropId)).toEqual(['grain']);
    expect(state.world.naturalElements.map((element) => element.id)).toEqual(['natural-1']);
    expect(totalQuantity(state, 'food')).toBe(0);
    expect(totalQuantity(state, 'stone')).toBe(1);
  });
});
