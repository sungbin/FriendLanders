import { advance, createPlay, doorFrontCells } from 'game-core';
import type { GameState, GridCoord } from 'game-core';
import { describe, expect, it } from 'vitest';

import {
  BUILDER_ID,
  CAMP_ID,
  HOME_ID,
  LUMBER_ID,
  prepareShowcaseWork,
  resetShowcaseWork,
  showcaseWorkStage,
  SITE_ANCHOR,
  steerShowcaseWork,
  WORKSHOP_ID,
  workOutfit,
} from './showcase-work';

function cellOf(state: GameState, id: string): GridCoord {
  const resident = state.residents.find((item) => item.id === id);

  if (resident === undefined) {
    throw new Error(`${id} is missing`);
  }

  return { x: resident.cell.x, y: resident.cell.y };
}

function remember(path: GridCoord[], cell: GridCoord): void {
  const last = path[path.length - 1];

  if (last === undefined || last.x !== cell.x || last.y !== cell.y) {
    path.push(cell);
  }
}

function indexOf(path: readonly GridCoord[], cell: GridCoord): number {
  return path.findIndex((item) => item.x === cell.x && item.y === cell.y);
}

describe('showcase work visits', () => {
  it('leaves by the south door, changes clothes at the workplace, then builds and cuts', () => {
    resetShowcaseWork();
    const opened = prepareShowcaseWork(createPlay(showcaseWorkStage(), { playId: 'work' }));
    const home = opened.construction.facilities.find((facility) => facility.id === HOME_ID);
    const workshop = opened.construction.facilities.find((facility) => facility.id === WORKSHOP_ID);
    const camp = opened.construction.facilities.find((facility) => facility.id === CAMP_ID);

    if (home === undefined || workshop === undefined || camp === undefined) {
      throw new Error('The workplace stage is missing a building.');
    }

    const homeDoors = doorFrontCells(home.anchor, home.rotation, home.cells);
    const workshopDoors = doorFrontCells(workshop.anchor, workshop.rotation, workshop.cells);
    const campDoors = doorFrontCells(camp.anchor, camp.rotation, camp.cells);
    expect(homeDoors).toEqual([
      { x: 4, y: 5 },
      { x: 5, y: 5 },
    ]);
    expect(workshopDoors).toEqual([
      { x: 10, y: 5 },
      { x: 11, y: 5 },
    ]);
    expect(campDoors).toEqual([
      { x: 1, y: 5 },
      { x: 2, y: 5 },
    ]);
    expect(opened.residents.map((resident) => resident.homeFacilityId)).toEqual([HOME_ID, HOME_ID]);

    const builderPath: GridCoord[] = [cellOf(opened, BUILDER_ID)];
    const lumberPath: GridCoord[] = [cellOf(opened, LUMBER_ID)];
    let current = opened;
    let dressedAt: { builder: GameState | null; lumber: GameState | null } = {
      builder: null,
      lumber: null,
    };

    for (let step = 0; step < 400 && !finished(current); step += 1) {
      current = steerShowcaseWork(current);

      if (dressedAt.builder === null && workOutfit(BUILDER_ID) === 'builder') {
        dressedAt = { ...dressedAt, builder: current };
      }

      if (dressedAt.lumber === null && workOutfit(LUMBER_ID) === 'lumberjack') {
        dressedAt = { ...dressedAt, lumber: current };
      }

      const stepped = advance(current, 400);

      if (!stepped.ok) {
        throw new Error(stepped.reason);
      }

      current = stepped.state;
      remember(builderPath, cellOf(current, BUILDER_ID));
      remember(lumberPath, cellOf(current, LUMBER_ID));
    }

    const builderDoor = indexOf(builderPath, { x: 4, y: 5 });
    const builderWorkshop = builderPath.findIndex((cell) =>
      workshopDoors.some((door) => door.x === cell.x && door.y === cell.y),
    );
    const lumberDoor = indexOf(lumberPath, { x: 5, y: 5 });
    const lumberCamp = lumberPath.findIndex((cell) =>
      campDoors.some((door) => door.x === cell.x && door.y === cell.y),
    );

    expect(builderPath[0]).toEqual({ x: 4, y: 6 });
    expect(builderPath[1]).toEqual({ x: 4, y: 5 });
    expect(lumberPath[0]).toEqual({ x: 5, y: 6 });
    expect(lumberPath[1]).toEqual({ x: 5, y: 5 });
    expect(builderWorkshop).toBeGreaterThan(builderDoor);
    expect(lumberCamp).toBeGreaterThan(lumberDoor);
    expect(workOutfit(BUILDER_ID)).toBe('builder');
    expect(workOutfit(LUMBER_ID)).toBe('lumberjack');
    expect(dressedAt.builder?.construction.orders).toEqual([
      expect.objectContaining({ anchor: SITE_ANCHOR, kind: 'simple-facility' }),
    ]);
    expect(dressedAt.builder?.constructionProgress.tasks).toEqual([]);
    expect(dressedAt.lumber?.logistics.activities).toEqual([]);
    expect(
      current.construction.facilities.filter((facility) => facility.kind === 'simple-facility'),
    ).toHaveLength(2);
    expect(
      current.logistics.sources.find((source) => source.id === 'tree-1')?.quantity,
    ).toBeLessThan(3);
  });
});

function finished(state: GameState): boolean {
  const houses = state.construction.facilities.filter(
    (facility) => facility.kind === 'simple-facility',
  ).length;
  const tree = state.logistics.sources.find((source) => source.id === 'tree-1')?.quantity ?? 3;
  return houses >= 2 && tree < 3;
}
