import { createPlay, MVP_STAGE, reserveInboundStorage } from 'game-core';
import { describe, expect, it } from 'vitest';

import { buildingStock } from './building-stock';

describe('building stock', () => {
  it('keeps a reservation in the physical pile and reports it separately', () => {
    const started = createPlay(MVP_STAGE, { playId: 'stock' });
    const reserved = reserveInboundStorage(started, {
      haulTaskId: 'haul-1',
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 4,
    });

    expect(reserved.ok).toBe(true);

    const report = buildingStock(reserved.state, 'storage-1');
    const wood = report?.lines.find((line) => line.resourceId === 'wood');

    expect(wood?.quantity).toBe(24);
    expect(wood?.reserved).toBe(4);
    expect(wood?.stage).toBe(3);
    expect(report?.lines.map((line) => line.quantity)).toEqual([24, 16, 8]);
  });

  it('does not copy one building stock onto another facility', () => {
    const state = createPlay(MVP_STAGE, { playId: 'stock-empty' });

    expect(buildingStock(state, 'missing')).toBeNull();
    expect(buildingStock(state, 'storage-1')?.facilityId).toBe('storage-1');
  });
});
