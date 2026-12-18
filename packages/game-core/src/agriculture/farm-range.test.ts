import { describe, expect, it } from 'vitest';

import { farmsManagingPlot } from './query';

describe('farmsManagingPlot', () => {
  const west = { id: 'farm-w', cells: [{ x: 0, y: 0 }] };
  const east = { id: 'farm-e', cells: [{ x: 10, y: 0 }] };

  it('gives every plot to the only farm', () => {
    expect(farmsManagingPlot([west], { x: 9, y: 9 })).toEqual(['farm-w']);
  });

  it('gives a plot to the nearer farm and shares a tie', () => {
    expect(farmsManagingPlot([west, east], { x: 1, y: 0 })).toEqual(['farm-w']);
    expect(farmsManagingPlot([west, east], { x: 5, y: 0 })).toEqual(['farm-w', 'farm-e']);
  });
});
