import { describe, expect, it } from 'vitest';

import { resourceHudEntries } from './resource-hud';

describe('resource HUD entries', () => {
  it('labels the provisional resources and keeps their quantities', () => {
    expect(
      resourceHudEntries([
        { id: 'wood', quantity: 24 },
        { id: 'stone', quantity: 16 },
        { id: 'food', quantity: 8 },
      ]),
    ).toEqual([
      { id: 'wood', label: 'Wood', quantity: 24 },
      { id: 'stone', label: 'Stone', quantity: 16 },
      { id: 'food', label: 'Food', quantity: 8 },
    ]);
  });

  it('adds a row for a new resource and shows zero', () => {
    expect(
      resourceHudEntries([
        { id: 'wood', quantity: 0 },
        { id: 'plank', quantity: 3 },
      ]),
    ).toEqual([
      { id: 'wood', label: 'Wood', quantity: 0 },
      { id: 'plank', label: 'plank', quantity: 3 },
    ]);
  });
});
