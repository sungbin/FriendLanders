import { describe, expect, it } from 'vitest';

import { stockStage, tierVisible } from './stock-stage';

describe('stock stage', () => {
  it('hides an empty stack and shows at least one tier for any positive quantity', () => {
    expect(stockStage(0, 100)).toBe(0);
    expect(stockStage(-1, 100)).toBe(0);
    expect(stockStage(1, null)).toBe(1);
    expect(stockStage(4, 0)).toBe(1);
  });

  it('follows the 25, 50, and 75 percent boundaries', () => {
    expect(stockStage(1, 100)).toBe(1);
    expect(stockStage(25, 100)).toBe(1);
    expect(stockStage(26, 100)).toBe(2);
    expect(stockStage(50, 100)).toBe(2);
    expect(stockStage(51, 100)).toBe(3);
    expect(stockStage(75, 100)).toBe(3);
    expect(stockStage(76, 100)).toBe(4);
    expect(stockStage(100, 100)).toBe(4);
  });

  it('clamps the model at four tiers when the stored quantity exceeds capacity', () => {
    expect(stockStage(140, 100)).toBe(4);
  });

  it('shows every tier up to the current stage together', () => {
    expect([1, 2, 3, 4].filter((tier) => tierVisible(tier as 1 | 2 | 3 | 4, 3))).toEqual([1, 2, 3]);
    expect(tierVisible(1, 0)).toBe(false);
  });
});
