import {
  advance,
  checkLogisticsInvariants,
  createPlay,
  lifeStage,
  queryConstructionOrders,
  queryForestryYields,
  queryPlots,
  queryTrees,
} from 'game-core';
import { describe, expect, it } from 'vitest';

import { prepareShowcaseGallery, showcaseGalleryStage } from './showcase-gallery';

describe('showcase gallery', () => {
  it('poses every current model without assigning work', () => {
    const opened = prepareShowcaseGallery(createPlay(showcaseGalleryStage(), { playId: 'look' }));

    expect(
      opened.residents.filter((resident) => lifeStage(opened, resident) === 'child'),
    ).toHaveLength(2);
    expect(
      opened.residents.filter((resident) => lifeStage(opened, resident) === 'elderly'),
    ).toHaveLength(2);
    expect(opened.residents.filter((resident) => resident.status === 'moving')).toHaveLength(1);
    expect(opened.construction.facilities.map((facility) => facility.kind).sort()).toEqual([
      'builders-workshop',
      'simple-facility',
      'storage',
      'test-gather',
      'test-mill',
    ]);
    expect(opened.construction.orders.map((order) => order.kind)).toEqual([
      'simple-facility',
      'builders-workshop',
    ]);
    expect(opened.construction.roads.length).toBeGreaterThan(18);
    expect(queryConstructionOrders(opened).map((order) => order.status)).toEqual([
      'selected',
      'building',
    ]);
    expect(queryConstructionOrders(opened)[1]?.progress).toBeCloseTo(0.5, 5);
    expect(opened.world.terrain.some((cell) => cell.kind === 'water')).toBe(true);
    expect(opened.world.terrain.some((cell) => cell.kind === 'restricted')).toBe(true);

    const trees = queryTrees(opened);
    expect(trees.map((tree) => `${tree.speciesId}:${tree.phase}:${tree.fruitReady}`)).toEqual([
      'pine:growing:false',
      'pine:growing:false',
      'pine:mature:false',
      'fruit:growing:false',
      'fruit:mature:false',
      'fruit:mature:true',
    ]);
    expect(trees[0]?.progress).toBe(0);
    expect(trees[1]?.progress).toBeCloseTo(0.5, 5);
    expect(queryForestryYields(opened)).toEqual([
      { id: 'yield-logs', x: 13, y: 12, resourceId: 'wood', quantity: 3 },
    ]);

    const plots = queryPlots(opened);
    expect(plots.map((plot) => plot.phase)).toEqual(['empty', 'growing', 'mature', 'empty']);
    expect(plots[1]?.progress).toBeCloseTo(0.5, 5);
    expect(plots[3]).toMatchObject({ yieldQuantity: 2, yieldResourceId: 'food' });
    expect(opened.forestry.carries.map((carry) => carry.resourceId)).toEqual([
      'wood',
      'stone',
      'food',
      'plank',
    ]);
    expect(opened.production.inputStock).toEqual([
      { facilityId: 'mill-1', resourceId: 'wood', quantity: 2 },
    ]);
    expect(opened.production.outputBuffer).toEqual([
      { facilityId: 'mill-1', resourceId: 'plank', quantity: 2 },
    ]);
    expect(opened.labor.facilities.every((facility) => facility.generalTarget === 0)).toBe(true);
    expect(checkLogisticsInvariants(opened)).toEqual([]);
    expect(advance(opened, 1_000).ok).toBe(true);
  });
});
