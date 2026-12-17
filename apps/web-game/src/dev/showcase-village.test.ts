import { createPlay, lifeStage, totalQuantity } from 'game-core';
import { describe, expect, it } from 'vitest';

import { prepareShowcaseVillage, showcaseVillageStage } from './showcase-village';

describe('showcase village', () => {
  it('opens a staffed daytime village without a new rule', () => {
    const opened = prepareShowcaseVillage(createPlay(showcaseVillageStage(), { playId: 'look' }));

    expect(opened.residents).toHaveLength(14);
    expect(
      opened.residents.filter((resident) => lifeStage(opened, resident) === 'child'),
    ).toHaveLength(2);
    expect(
      opened.residents.filter((resident) => lifeStage(opened, resident) === 'elderly'),
    ).toHaveLength(2);
    expect(opened.construction.facilities.map((facility) => facility.kind).sort()).toEqual([
      'builders-workshop',
      'simple-facility',
      'simple-facility',
      'simple-facility',
      'simple-facility',
      'storage',
      'test-gather',
      'test-mill',
    ]);
    expect(opened.construction.orders).toHaveLength(1);
    expect(opened.construction.roads.length).toBeGreaterThan(20);
    expect(opened.agriculture.plots).toHaveLength(5);
    expect(opened.forestry.tasks.length).toBeGreaterThan(0);
    expect(opened.time.minuteOfDay).toBeGreaterThan(10 * 60);
    expect(opened.time.minuteOfDay).toBeLessThan(11 * 60);
    expect(totalQuantity(opened, 'wood')).toBeGreaterThan(0);
    expect(totalQuantity(opened, 'stone')).toBeGreaterThan(0);
    expect(totalQuantity(opened, 'food')).toBeGreaterThan(0);
    expect(
      opened.residents.some((resident) => resident.status === 'moving') ||
        opened.logistics.activities.length > 0 ||
        opened.constructionProgress.tasks.length > 0,
    ).toBe(true);
  });
});
