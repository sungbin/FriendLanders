import { describe, expect, it } from 'vitest';

import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import { storedQuantity, totalQuantity } from './query';

describe('provisional MVP resource content', () => {
  it('stocks the finished storehouse without giving the workshop storage slots', () => {
    const state = createPlay(MVP_STAGE, { playId: 'mvp' });

    expect(state.stage.resourceCatalog.map((resource) => resource.id)).toEqual([
      'wood',
      'stone',
      'food',
    ]);
    expect(state.stage.resourceCatalog.every((resource) => resource.unitVolume === 1)).toBe(true);
    expect(state.economy.storage.map((facility) => facility.facilityId)).toEqual(['storage-1']);
    expect(state.economy.storage[0]?.slots.map((slot) => slot.id)).toEqual([
      'storage-1:slot-1',
      'storage-1:slot-2',
      'storage-1:slot-3',
    ]);
    expect(state.economy.storage[0]?.slots.map((slot) => [slot.resourceId, slot.quantity])).toEqual(
      [
        ['wood', 24],
        ['stone', 16],
        ['food', 8],
      ],
    );
    expect(totalQuantity(state, 'wood')).toBe(storedQuantity(state, 'wood'));
    expect(totalQuantity(state, 'wood')).toBe(24);
    expect(totalQuantity(state, 'stone')).toBe(16);
    expect(totalQuantity(state, 'food')).toBe(8);
    expect(totalQuantity(state, 'missing')).toBe(0);
  });

  it('keeps the starting stock across time and across plays', () => {
    const first = createPlay(MVP_STAGE, { playId: 'a' });
    const second = createPlay(MVP_STAGE, { playId: 'b' });
    const moved = advance(first, 60_000);

    expect(moved.ok).toBe(true);

    if (!moved.ok) {
      throw new Error('Expected time to advance.');
    }

    expect(totalQuantity(moved.state, 'food')).toBe(8);
    expect(first.economy).not.toBe(second.economy);
    expect(first.stage.resourceCatalog).not.toBe(second.stage.resourceCatalog);
    expect(totalQuantity(second, 'wood')).toBe(24);
  });
});
