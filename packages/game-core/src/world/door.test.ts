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
    const west = footprintCells({ x: 5, y: 5 }, 2, 2, 90);
    const north = footprintCells({ x: 5, y: 5 }, 2, 1, 180);

    expect(doorFrontCells({ x: 5, y: 5 }, 90, west)).toEqual([
      { x: 4, y: 5 },
      { x: 4, y: 4 },
    ]);
    expect(doorFrontCells({ x: 5, y: 5 }, 180, north)).toEqual([
      { x: 5, y: 6 },
      { x: 4, y: 6 },
    ]);
  });
});
