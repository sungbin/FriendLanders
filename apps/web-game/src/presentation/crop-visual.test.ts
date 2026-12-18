import { describe, expect, it } from 'vitest';

import { cropParts, stalkHeight } from './crop-visual';

describe('crop visual parts', () => {
  it('draws furrows on an empty plot and no carried goods', () => {
    const parts = cropParts({
      phase: 'empty',
      progress: 0,
      yieldQuantity: 0,
      yieldResourceId: null,
    });

    expect(parts.some((part) => part.kind === 'soil')).toBe(true);
    expect(parts.filter((part) => part.kind === 'furrow')).toHaveLength(3);
    expect(parts.some((part) => part.kind === 'stalk' || part.kind === 'yield')).toBe(false);
  });

  it('keeps a sow reservation as a sand tile until a farmer tills it', () => {
    expect(
      cropParts({
        phase: 'empty',
        progress: 0,
        yieldQuantity: 0,
        yieldResourceId: null,
        pending: true,
      }),
    ).toEqual([{ kind: 'reserve' }]);
  });

  it('grows stalk height from the query progress and keeps mature stalks full', () => {
    expect(stalkHeight(0, false)).toBeLessThan(stalkHeight(0.5, false));
    expect(stalkHeight(0.5, false)).toBeLessThan(stalkHeight(1, false));
    expect(stalkHeight(0.2, true)).toBe(stalkHeight(1, true));

    const growing = cropParts({
      phase: 'growing',
      progress: 0.5,
      yieldQuantity: 0,
      yieldResourceId: null,
    });
    const stalks = growing.filter((part) => part.kind === 'stalk');
    expect(stalks).toHaveLength(5);
    expect(stalks.every((part) => part.kind === 'stalk' && !part.mature)).toBe(true);
  });

  it('uses one yield token per unit of the queried resource after harvest', () => {
    const parts = cropParts({
      phase: 'empty',
      progress: 0,
      yieldQuantity: 2,
      yieldResourceId: 'food',
    });

    expect(parts.filter((part) => part.kind === 'stalk')).toHaveLength(0);
    expect(parts.filter((part) => part.kind === 'yield')).toEqual([
      { kind: 'yield', resourceId: 'food', index: 0 },
      { kind: 'yield', resourceId: 'food', index: 1 },
    ]);
  });
});
