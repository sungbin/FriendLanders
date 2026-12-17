import { createPlay, MVP_STAGE, queryFoodResident, totalQuantity } from 'game-core';
import { describe, expect, it } from 'vitest';

import { foodScenarioStage } from './food-scenario';

describe('dev food scenario', () => {
  it('keeps its food definitions off the MVP city', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.food.residents).toEqual([]);
    expect(totalQuantity(mvp, 'wood')).toBe(24);
    expect(totalQuantity(mvp, 'stone')).toBe(16);
    expect(totalQuantity(mvp, 'food')).toBe(8);

    const state = createPlay(foodScenarioStage(), { playId: 'dev' });
    expect(state.time.minuteOfDay).toBe(7 * 60 + 50);
    expect(queryFoodResident(state, 'hero-1')?.status).toBe('satiated');
    expect(queryFoodResident(state, 'resident-1')?.status).toBe('hungry');
    expect(totalQuantity(state, 'food')).toBe(3);
    expect(state.production.outputBuffer.map((stock) => stock.resourceId).sort()).toEqual([
      'food',
      'stone',
    ]);
  });
});
