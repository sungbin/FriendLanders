import { describe, expect, it } from 'vitest';

import { doorFrontCells, footprintCells } from './grid';

describe('door front', () => {
  it('puts an unrotated door on the south side', () => {
    const cells = footprintCells({ x: 5, y: 5 }, 2, 2, 0);

    expect(doorFrontCells({ x: 5, y: 5 }, 0, cells)).toEqual([
      { x: 5, y: 4 },
      { x: 6, y: 4 },
    ]);
  });

  it('turns the door with the building', () => {
    const north = footprintCells({ x: 5, y: 5 }, 2, 1, 180);

    expect(doorFrontCells({ x: 5, y: 5 }, 180, north)).toEqual([
      { x: 5, y: 6 },
      { x: 4, y: 6 },
    ]);
  });

  it('keeps 1x1, 2x2, and 3x3 on the same cells while the door walks around', () => {
    const anchor = { x: 5, y: 5 };

    for (const size of [1, 2, 3]) {
      const resting = footprintCells(anchor, size, size, 0);

      for (const rotation of [90, 180, 270] as const) {
        expect(footprintCells(anchor, size, size, rotation)).toEqual(resting);
      }
    }

    const square = footprintCells(anchor, 2, 2, 90);

    expect(doorFrontCells(anchor, 90, square)).toEqual([
      { x: 4, y: 5 },
      { x: 4, y: 6 },
    ]);
    expect(doorFrontCells(anchor, 180, square)).toEqual([
      { x: 5, y: 7 },
      { x: 6, y: 7 },
    ]);
    expect(doorFrontCells(anchor, 270, square)).toEqual([
      { x: 7, y: 5 },
      { x: 7, y: 6 },
    ]);
  });
});
