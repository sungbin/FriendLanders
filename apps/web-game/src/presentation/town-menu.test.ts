import { describe, expect, it } from 'vitest';

import { categoryOf, cropOffers, housingFigures, workshopRemovalAllowed } from './town-menu';

describe('town build menu', () => {
  it('groups placeable kinds and keeps unknown workplaces together', () => {
    expect(categoryOf('storage')).toBe('basic');
    expect(categoryOf('simple-facility')).toBe('housing');
    expect(categoryOf('farm')).toBe('food');
    expect(categoryOf('forestry-office')).toBe('workshop');
    expect(categoryOf('road')).toBe('road');
    expect(categoryOf('future-mill')).toBe('workshop');
  });

  it('offers rice and carrot when the crop catalog lists them', () => {
    expect(cropOffers(['grain']).map((crop) => [crop.cropId, crop.enabled])).toEqual([
      ['grain', true],
      ['carrot', false],
    ]);
    expect(cropOffers(['grain', 'carrot']).map((crop) => [crop.cropId, crop.enabled])).toEqual([
      ['grain', true],
      ['carrot', true],
    ]);
    expect(cropOffers([]).find((crop) => crop.cropId === 'grain')?.enabled).toBe(false);
  });

  it('counts homes from capacity and leaves residents without a house homeless', () => {
    expect(
      housingFigures(
        [
          { capacity: 4, residents: 3 },
          { capacity: 2, residents: 0 },
        ],
        6,
      ),
    ).toEqual({ homes: 2, capacity: 6, occupied: 3, vacant: 3, homeless: 3 });
  });

  it('keeps the last builders workshop', () => {
    expect(workshopRemovalAllowed(1, 1)).toBe(false);
    expect(workshopRemovalAllowed(2, 1)).toBe(true);
    expect(workshopRemovalAllowed(2, 2)).toBe(false);
  });
});
