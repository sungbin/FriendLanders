import { advance, createPlay, doorFrontCells, lifeStage } from 'game-core';
import type { GameState, GridCoord } from 'game-core';
import { describe, expect, it } from 'vitest';

import {
  MORNING_CHILDREN,
  MORNING_CREW,
  morningOutfit,
  prepareShowcaseMorning,
  resetShowcaseMorning,
  showcaseMorningStage,
  steerShowcaseMorning,
} from './showcase-morning';

function cellOf(state: GameState, id: string): GridCoord {
  const resident = state.residents.find((item) => item.id === id);

  if (resident === undefined) {
    throw new Error(`${id} is missing`);
  }

  return { x: resident.cell.x, y: resident.cell.y };
}

describe('showcase morning village', () => {
  it('starts ten people at 08:00, dresses adults at the workplace, and leaves children unassigned', () => {
    resetShowcaseMorning();
    const opened = prepareShowcaseMorning(
      createPlay(showcaseMorningStage(), { playId: 'morning' }),
    );

    expect(opened.residents).toHaveLength(10);
    expect(opened.time.minuteOfDay).toBe(8 * 60);
    expect(
      opened.residents
        .filter((resident) => lifeStage(opened, resident) === 'child')
        .map((child) => child.id),
    ).toEqual(['child-m', 'child-f']);

    const paths = new Map<string, GridCoord[]>(
      [...MORNING_CREW, ...MORNING_CHILDREN].map((person) => [
        person.id,
        [cellOf(opened, person.id)],
      ]),
    );
    let current = opened;

    for (let step = 0; step < 500 && !started(current); step += 1) {
      current = steerShowcaseMorning(current);
      const stepped = advance(current, 400);

      if (!stepped.ok) {
        throw new Error(stepped.reason);
      }

      current = stepped.state;

      for (const [id, path] of paths) {
        const cell = cellOf(current, id);
        const last = path[path.length - 1];

        if (last === undefined || last.x !== cell.x || last.y !== cell.y) {
          path.push(cell);
        }
      }
    }

    for (const person of [...MORNING_CREW, ...MORNING_CHILDREN]) {
      const house = opened.construction.facilities.find(
        (facility) => facility.anchor.x === person.home.x && facility.anchor.y === person.home.y,
      );
      const door =
        house === undefined
          ? undefined
          : doorFrontCells(house.anchor, house.rotation, house.cells)[0];
      const path = paths.get(person.id) ?? [];

      expect(path[0], person.id).toEqual(person.home);
      expect(path[1], person.id).toEqual(door);
    }

    expect(morningOutfit('builder-m')).toBe('builder');
    expect(morningOutfit('builder-f')).toBe('builder');
    expect(morningOutfit('lumber-m')).toBe('lumberjack');
    expect(morningOutfit('lumber-f')).toBe('lumberjack');
    expect(morningOutfit('miller-m')).toBe('sawmill');
    expect(morningOutfit('miller-f')).toBe('sawmill');
    expect(morningOutfit('farmer-m')).toBe('farmer');
    expect(morningOutfit('farmer-f')).toBe('farmer');
    expect(morningOutfit('child-m')).toBeUndefined();
    expect(morningOutfit('child-f')).toBeUndefined();

    expect(assigned(current, 'workshop-1')).toEqual(['builder-f', 'builder-m']);
    expect(assigned(current, 'camp-1')).toEqual(['lumber-f', 'lumber-m']);
    expect(assigned(current, 'mill-1')).toEqual(['miller-f', 'miller-m']);
    expect(current.agriculture.tasks.map((task) => task.purpose)).toEqual(['sow', 'sow']);
    expect(current.agriculture.tasks.map((task) => task.residentId).sort()).toEqual([
      'farmer-f',
      'farmer-m',
    ]);
    expect(
      current.labor.facilities.some((facility) =>
        facility.generalAssignedIds.some((id) => id.startsWith('child')),
      ),
    ).toBe(false);
    expect(current.agriculture.tasks.some((task) => task.residentId?.startsWith('child'))).toBe(
      false,
    );
    expect(current.construction.orders.map((order) => order.anchor)).toEqual([{ x: 5, y: 9 }]);
  });

  it('keeps running after the fields are sown', () => {
    resetShowcaseMorning();
    let state = prepareShowcaseMorning(createPlay(showcaseMorningStage(), { playId: 'past-sow' }));

    for (let step = 0; step < 8_000 && state.time.minuteOfDay < 11 * 60; step += 1) {
      state = steerShowcaseMorning(state);
      const stepped = advance(state, 16);

      if (!stepped.ok) {
        throw new Error(stepped.reason);
      }

      state = stepped.state;
    }

    expect(state.time.minuteOfDay).toBeGreaterThanOrEqual(11 * 60);
    expect(state.agriculture.plots.every((plot) => plot.phase !== 'empty')).toBe(true);
  });
});

function assigned(state: GameState, facilityId: string): string[] {
  return [
    ...(state.labor.facilities.find((facility) => facility.facilityId === facilityId)
      ?.generalAssignedIds ?? []),
  ].sort();
}

function started(state: GameState): boolean {
  const hired = state.labor.facilities.reduce(
    (count, facility) => count + facility.generalAssignedIds.length,
    0,
  );
  const sown = state.agriculture.tasks.filter((task) => task.residentId !== null).length;
  return hired === 6 && sown === 2;
}
