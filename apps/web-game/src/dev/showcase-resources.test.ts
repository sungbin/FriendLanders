import {
  advance,
  checkLogisticsInvariants,
  createPlay,
  queryConstructionOrders,
  queryForestryYields,
  queryPlots,
  queryTrees,
} from 'game-core';
import { describe, expect, it } from 'vitest';

import { prepareShowcaseResources, showcaseResourceStage } from './showcase-resources';

describe('showcase resources', () => {
  it('poses every current resource visual and assigns no work', () => {
    const opened = prepareShowcaseResources(
      createPlay(showcaseResourceStage(), { playId: 'resources' }),
    );

    expect(opened.residents.filter((resident) => resident.status === 'moving')).toHaveLength(0);
    expect(queryTrees(opened).map((tree) => `${tree.speciesId}:${tree.fruitReady}`)).toEqual([
      'pine:false',
      'fruit:true',
    ]);
    expect(queryForestryYields(opened)).toEqual([
      { id: 'yield-wood', x: 1, y: 16, resourceId: 'wood', quantity: 3 },
      { id: 'yield-stone', x: 4, y: 16, resourceId: 'stone', quantity: 3 },
      { id: 'yield-food', x: 7, y: 16, resourceId: 'food', quantity: 3 },
      { id: 'yield-plank', x: 10, y: 16, resourceId: 'plank', quantity: 3 },
    ]);
    expect(opened.forestry.carries.map((carry) => carry.resourceId)).toEqual([
      'wood',
      'stone',
      'food',
      'plank',
    ]);
    expect(queryPlots(opened)).toEqual([
      expect.objectContaining({
        plotId: 'plot-food',
        x: 7,
        y: 12,
        yieldQuantity: 3,
        yieldResourceId: 'food',
      }),
    ]);
    expect(opened.logistics.sources).toEqual([
      expect.objectContaining({ id: 'grove-1', resourceId: 'wood', quantity: 4 }),
    ]);
    const stored = (facilityId: string) =>
      opened.economy.storage
        .find((facility) => facility.facilityId === facilityId)
        ?.slots.map((slot) => ({ resourceId: slot.resourceId, quantity: slot.quantity }));
    expect(stored('storage-empty')).toEqual([
      { resourceId: null, quantity: 0 },
      { resourceId: null, quantity: 0 },
      { resourceId: null, quantity: 0 },
      { resourceId: null, quantity: 0 },
    ]);
    expect(stored('storage-partial')).toEqual([
      { resourceId: 'wood', quantity: 1 },
      { resourceId: null, quantity: 0 },
      { resourceId: 'food', quantity: 4 },
      { resourceId: null, quantity: 0 },
    ]);
    expect(stored('storage-full')).toEqual([
      { resourceId: 'wood', quantity: 4 },
      { resourceId: 'stone', quantity: 4 },
      { resourceId: 'food', quantity: 4 },
      { resourceId: 'plank', quantity: 4 },
    ]);
    expect(opened.production.inputStock).toEqual([
      { facilityId: 'mill-input', resourceId: 'wood', quantity: 2 },
      { facilityId: 'mill-both', resourceId: 'wood', quantity: 2 },
    ]);
    expect(opened.production.outputBuffer).toEqual([
      { facilityId: 'mill-output', resourceId: 'plank', quantity: 2 },
      { facilityId: 'mill-both', resourceId: 'plank', quantity: 2 },
    ]);
    expect(opened.constructionProgress.siteStock).toEqual([
      { orderId: 'order-1', resourceId: 'wood', quantity: 1 },
    ]);
    expect(queryConstructionOrders(opened).map((order) => order.kind)).toEqual(['simple-facility']);
    expect(opened.labor.facilities.every((facility) => facility.generalTarget === 0)).toBe(true);
    expect(opened.forestry.tasks).toEqual([]);
    expect(opened.agriculture.tasks).toEqual([]);
    expect(checkLogisticsInvariants(opened)).toEqual([]);
    expect(advance(opened, 1_000).ok).toBe(true);
  });
});
