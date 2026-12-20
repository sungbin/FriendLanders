import { createPlay, MVP_STAGE, storeResource } from 'game-core';
import { describe, expect, it } from 'vitest';

import productDocument from '../../../../packages/game-content/src/town-balance.json';
import { townDisplayCapacity } from './storage-settings';
import { townStage } from './town';
import { showcaseMorningStage } from '../dev/showcase-morning';
import { STACK_QUANTITIES, STORAGE_SLOT_CAPACITY } from '../dev/graphic-showcase/facts';
import { buildingStock } from '../presentation/stock/building-stock';
import { bayCount, pack, tierCount } from '../presentation/stock/packing';
import { stockStage } from '../presentation/stock/stock-stage';

function productCapacity() {
  return productDocument.defaults;
}

function emptyTown(capacity: number) {
  const stage = {
    ...townStage(MVP_STAGE, false, { storage: { sharedCapacityVolume: capacity } }),
    initialStorage: [],
  };
  return createPlay(stage, { playId: `gfx-${capacity}` });
}

describe('town balance graphics', () => {
  it('packs a warehouse into 6 bays and 4 tiers without a seventh bay', () => {
    const capacity = productCapacity().storage.sharedCapacityVolume;
    expect(bayCount).toBe(6);
    expect(tierCount).toBe(4);
    const layers = pack([{ role: 'stored', resourceId: 'wood', quantity: capacity }], capacity);
    expect(layers).toHaveLength(24);
    expect(layers.flat().reduce((sum, item) => sum + item.count, 0)).toBe(capacity);
  });

  it('keeps the remainder when capacity 301 is packed into 24 layers', () => {
    const layers = pack([{ role: 'stored', resourceId: 'wood', quantity: 301 }], 301);
    expect(layers.length).toBeLessThanOrEqual(24);
    expect(layers.flat().reduce((sum, item) => sum + item.count, 0)).toBe(301);
    expect(layers.length).toBeGreaterThan(0);
  });

  it('changes mill display stages from the buffer capacity and ignores warehouse capacity', () => {
    expect(stockStage(0, 12)).toBe(0);
    expect(stockStage(10, 12)).toBe(4);
    expect(stockStage(3, 3)).toBe(4);
    expect(stockStage(3, 12)).toBe(1);
    expect(townDisplayCapacity('test-mill', 'plank', 'output')).toBe(
      productCapacity().facilities['test-mill'].outputCapacity,
    );
    expect(townDisplayCapacity('builders-workshop', 'plank', 'input')).toBe(
      productCapacity().facilities['builders-workshop'].displayReferenceQuantity.plank,
    );
  });

  it('changes live mill stack stage when the play buffer capacity changes', () => {
    const small = createPlay(
      {
        ...townStage(showcaseMorningStage(), true, {
          facilities: { 'test-mill': { outputResourceId: 'plank', outputCapacity: 3 } },
        }),
        initialOutputBuffer: [{ facilityId: 'mill-1', resourceId: 'plank', quantity: 3 }],
      },
      { playId: 'mill-stage-3' },
    );
    const wide = createPlay(
      {
        ...townStage(showcaseMorningStage(), true, {
          storage: { sharedCapacityVolume: 301 },
          facilities: { 'test-mill': { outputResourceId: 'plank', outputCapacity: 12 } },
        }),
        initialOutputBuffer: [{ facilityId: 'mill-1', resourceId: 'plank', quantity: 3 }],
      },
      { playId: 'mill-stage-12' },
    );
    expect(
      buildingStock(small, 'mill-1')?.lines.find((line) => line.role === 'output')?.stage,
    ).toBe(4);
    expect(buildingStock(wide, 'mill-1')?.lines.find((line) => line.role === 'output')?.stage).toBe(
      1,
    );
    expect(buildingStock(wide, 'storage-1')?.capacityVolume).toBe(301);
  });

  it('marks a warehouse full only when shared remaining volume is zero', () => {
    let state = emptyTown(12);
    const partial = storeResource(state, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 10,
    });
    if (!partial.ok) throw new Error(partial.reason);
    const partialStock = buildingStock(partial.state, 'storage-1')!;
    expect(partialStock.lines[0]?.stage).toBe(4);
    expect(partialStock.sharedFreeVolume).toBe(2);
    expect(partialStock.lines[0]?.status).not.toBe('full');

    const full = storeResource(partial.state, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 2,
    });
    if (!full.ok) throw new Error(full.reason);
    const fullStock = buildingStock(full.state, 'storage-1')!;
    expect(fullStock.usedVolume).toBe(12);
    expect(fullStock.capacityVolume).toBe(12);
    expect(fullStock.sharedFreeVolume).toBe(0);
    expect(fullStock.lines[0]?.status).toBe('full');
  });

  it('reads G05 and G06 example quantities from the product warehouse capacity', () => {
    const capacity = productCapacity().storage.sharedCapacityVolume;
    const slot = Math.ceil(capacity / 6);
    expect(STORAGE_SLOT_CAPACITY).toBe(slot);
    expect(STACK_QUANTITIES).toEqual([0, 1, 2, 3, 4].map((tier) => Math.floor((tier * slot) / 4)));
    const mixed = pack(
      [
        { role: 'stored', resourceId: 'carrot', quantity: 5 },
        { role: 'stored', resourceId: 'wheat', quantity: 5 },
      ],
      capacity,
    );
    expect(mixed).toEqual([
      [
        { id: 'carrot', count: 5 },
        { id: 'wheat', count: 5 },
      ],
    ]);
  });
});
