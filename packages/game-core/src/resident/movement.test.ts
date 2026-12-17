import { describe, expect, it } from 'vitest';

import { placeFacility, placeRoad } from '../construction/commands';
import { advance } from '../time/advance';
import { pause, setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { GameState, StageDefinition } from '../time/types';
import type { GridCoord, WorldDefinition } from '../world/types';
import { setDestination } from './commands';
import { baseStepUnits, roadStepUnits } from './duration';
import { isPreferredRoute } from './path';
import { movementProgress, queryResidents } from './query';
import type { Resident, ResidentDefinition } from './types';

function openWorld(
  width: number,
  height: number,
  blocked: readonly GridCoord[] = [],
  restricted: readonly GridCoord[] = [],
): WorldDefinition {
  const terrain = Array.from({ length: width * height }, () => ({
    kind: 'ground',
    buildable: true,
    walkable: true,
  }));
  const paint = (cell: GridCoord, kind: string, buildable: boolean, walkable: boolean): void => {
    const index = cell.y * width + cell.x;
    terrain[index] = { kind, buildable, walkable };
  };

  for (const cell of blocked) {
    paint(cell, 'water', false, false);
  }

  for (const cell of restricted) {
    paint(cell, 'restricted', false, true);
  }

  return {
    width,
    height,
    cellSize: 1,
    terrain,
    naturalElements: [{ id: 'natural-1', x: 0, y: 0, kind: 'unspecified' }],
  };
}

function movementStage(
  world: WorldDefinition,
  residents: readonly ResidentDefinition[],
  overrides: Partial<StageDefinition> = {},
): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'movement',
    world,
    initialFacilities: [],
    initialStorage: [],
    residents,
    gameMinutesPerCell: 30,
    roadSpeedMultiplier: 2,
    ...overrides,
  };
}

function play(definition: StageDefinition): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function resident(state: GameState, id: string): Resident {
  const found = state.residents.find((item) => item.id === id);

  if (found === undefined) {
    throw new Error(`Missing resident ${id}.`);
  }

  return found;
}

function routeOf(item: Resident): GridCoord[] {
  if (item.nextCell === null) {
    return [];
  }

  return [item.nextCell, ...item.path];
}

function command(state: GameState, id: string, cell: GridCoord): GameState {
  const result = setDestination(state, id, cell);
  expect(result.ok).toBe(true);

  if (!result.ok) {
    throw new Error('Expected a route.');
  }

  return result.state;
}

function moved(state: GameState, deltaMs: number): GameState {
  const result = advance(state, deltaMs);
  expect(result.ok).toBe(true);

  if (!result.ok) {
    throw new Error('Expected time to advance.');
  }

  return result.state;
}

describe('resident creation', () => {
  it('creates only the residents listed on the stage and keeps plays independent', () => {
    const listed: ResidentDefinition[] = [{ id: 'a', x: 1, y: 1 }];
    const definition = movementStage(openWorld(4, 4), listed);
    const first = createPlay(definition, { playId: 'play-a' });
    const second = createPlay(definition, { playId: 'play-b' });
    listed.push({ id: 'later', x: 2, y: 2 });

    expect(first.residents.map((item) => item.id)).toEqual(['a']);
    expect(second.residents.map((item) => item.id)).toEqual(['a']);
    expect(first.residents).not.toBe(second.residents);

    const walking = command(first, 'a', { x: 2, y: 1 });
    expect(resident(walking, 'a').status).toBe('moving');
    expect(resident(second, 'a').status).toBe('idle');
    expect(queryResidents(createPlay(MVP_STAGE, { playId: 'mvp' })).map((item) => item.id)).toEqual(
      ['resident-1', 'resident-2'],
    );
  });

  it('rejects duplicate ids, out-of-bounds starts, and cells that cannot be walked', () => {
    const world = openWorld(4, 4, [{ x: 0, y: 1 }]);

    expect(() =>
      play(
        movementStage(world, [
          { id: 'a', x: 0, y: 0 },
          { id: 'a', x: 1, y: 0 },
        ]),
      ),
    ).toThrow(RangeError);
    expect(() => play(movementStage(world, [{ id: 'a', x: 4, y: 0 }]))).toThrow(RangeError);
    expect(() => play(movementStage(world, [{ id: 'a', x: 1.5, y: 0 }]))).toThrow(RangeError);
    expect(() => play(movementStage(world, [{ id: 'a', x: 0, y: 1 }]))).toThrow(RangeError);
  });
});

describe('pathfinding', () => {
  it('walks open ground and restricted terrain, and rejects water or a blocked goal', () => {
    const state = play(
      movementStage(openWorld(3, 3, [{ x: 0, y: 2 }], [{ x: 1, y: 0 }]), [{ id: 'a', x: 0, y: 0 }]),
    );
    const throughRestricted = command(state, 'a', { x: 2, y: 0 });

    expect(routeOf(resident(throughRestricted, 'a'))).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);

    const water = setDestination(state, 'a', { x: 0, y: 2 });
    expect(water).toMatchObject({ ok: false, reason: 'not-walkable' });
    expect(water.state).toBe(state);

    const blocked = setDestination(state, 'a', { x: 1, y: 1 });
    const cornered = play(
      movementStage(
        openWorld(2, 2, [
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ]),
        [{ id: 'a', x: 0, y: 0 }],
      ),
    );
    const diagonal = setDestination(cornered, 'a', { x: 1, y: 1 });

    expect(blocked.ok).toBe(true);
    expect(diagonal).toMatchObject({ ok: false, reason: 'no-path' });
    expect(diagonal.state).toBe(cornered);
    expect(setDestination(state, 'missing', { x: 1, y: 0 })).toMatchObject({
      ok: false,
      reason: 'unknown-resident',
    });
  });

  it('chooses the minimum travel time when a longer road route is faster', () => {
    let state = play(movementStage(openWorld(5, 2), [{ id: 'a', x: 0, y: 0 }]));

    for (const x of [0, 1, 2, 3, 4]) {
      const placed = placeRoad(state, { x, y: 1 });
      expect(placed.ok).toBe(true);

      if (placed.ok) {
        state = placed.state;
      }
    }

    state = command(state, 'a', { x: 4, y: 0 });

    expect(routeOf(resident(state, 'a'))).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
      { x: 4, y: 0 },
    ]);

    const arrived = moved(state, 4_375);
    expect(resident(arrived, 'a').status).toBe('idle');
    expect(resident(arrived, 'a').cell).toEqual({ x: 4, y: 0 });
  });

  it('breaks equal travel time by east, then north, then west, then south', () => {
    expect(isPreferredRoute(10n, [0, 1], 10n, [1, 0])).toBe(true);
    expect(isPreferredRoute(10n, [1, 0], 10n, [0, 1])).toBe(false);
    expect(isPreferredRoute(9n, [1], 10n, [0])).toBe(true);

    const state = command(play(movementStage(openWorld(4, 4), [{ id: 'a', x: 2, y: 2 }])), 'a', {
      x: 3,
      y: 3,
    });

    expect(routeOf(resident(state, 'a'))).toEqual([
      { x: 3, y: 2 },
      { x: 3, y: 3 },
    ]);

    const longer = command(play(movementStage(openWorld(4, 4), [{ id: 'a', x: 0, y: 0 }])), 'a', {
      x: 2,
      y: 2,
    });
    expect(routeOf(resident(longer, 'a'))).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 2, y: 2 },
    ]);
  });

  it('charges road time only for the cell being entered', () => {
    const ground = (roads: readonly GridCoord[]): GameState => {
      let state = play(movementStage(openWorld(3, 2), [{ id: 'a', x: 0, y: 0 }]));

      for (const cell of roads) {
        const placed = placeRoad(state, cell);
        expect(placed.ok).toBe(true);

        if (placed.ok) {
          state = placed.state;
        }
      }

      return command(state, 'a', { x: 1, y: 0 });
    };

    const plain = ground([]);
    const ontoRoad = ground([{ x: 1, y: 0 }]);
    const alongRoad = ground([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    const offRoad = ground([{ x: 0, y: 0 }]);
    const base = baseStepUnits(plain.stage);
    const fast = roadStepUnits(plain.stage);

    expect(fast).toBe(base / 2n);
    expect(resident(plain, 'a').stepDurationUnits).toBe(base);
    expect(resident(ontoRoad, 'a').stepDurationUnits).toBe(fast);
    expect(resident(alongRoad, 'a').stepDurationUnits).toBe(fast);
    expect(resident(offRoad, 'a').stepDurationUnits).toBe(base);

    const slower = play(
      movementStage(openWorld(2, 2), [{ id: 'a', x: 0, y: 0 }], { gameMinutesPerCell: 60 }),
    );
    expect(baseStepUnits(slower.stage)).toBe(base * 2n);
  });

  it('walks around a building instead of through its footprint', () => {
    const built = placeFacility(play(movementStage(openWorld(4, 2), [{ id: 'a', x: 0, y: 0 }])), {
      kind: 'simple-facility',
      anchor: { x: 1, y: 0 },
      rotation: 0,
    });
    expect(built.ok).toBe(true);

    if (!built.ok) {
      return;
    }

    const state = command(built.state, 'a', { x: 3, y: 0 });
    expect(routeOf(resident(state, 'a'))).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 3, y: 0 },
    ]);
  });
});

describe('destination changes', () => {
  it('keeps the current segment when the destination changes and stops after it when sent home', () => {
    const state = command(
      play(
        movementStage(openWorld(4, 4), [
          { id: 'a', x: 0, y: 0 },
          { id: 'b', x: 3, y: 3 },
        ]),
      ),
      'a',
      { x: 3, y: 0 },
    );
    const partial = moved(state, 625);
    const before = resident(partial, 'a');
    const retarget = command(partial, 'a', { x: 1, y: 3 });
    const after = resident(retarget, 'a');

    expect(before.cell).toEqual({ x: 0, y: 0 });
    expect(before.nextCell).toEqual({ x: 1, y: 0 });
    expect(before.remainingUnits).toBe(before.stepDurationUnits / 2n);
    expect(before.remainingFraction).toBe(0);
    expect(after.stepDurationUnits).toBe(before.stepDurationUnits);
    expect(after.remainingUnits).toBe(before.remainingUnits);
    expect(after.nextCell).toEqual(before.nextCell);
    expect(routeOf(after).slice(1)).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ]);
    expect(resident(retarget, 'b')).toBe(resident(partial, 'b'));

    const isolated = command(
      play(
        movementStage(
          openWorld(3, 3, [
            { x: 0, y: 1 },
            { x: 1, y: 1 },
            { x: 2, y: 1 },
          ]),
          [{ id: 'a', x: 0, y: 0 }],
        ),
      ),
      'a',
      { x: 2, y: 0 },
    );
    const halfway = moved(isolated, 625);
    const rejected = setDestination(halfway, 'a', { x: 0, y: 2 });
    expect(rejected).toMatchObject({ ok: false, reason: 'no-path' });
    expect(rejected.state).toBe(halfway);

    const idle = play(movementStage(openWorld(3, 3), [{ id: 'a', x: 1, y: 1 }]));
    const stay = setDestination(idle, 'a', { x: 1, y: 1 });
    expect(stay.ok).toBe(true);
    expect(stay.state).toBe(idle);
    expect(resident(idle, 'a').status).toBe('idle');

    const stop = command(partial, 'a', { x: 0, y: 0 });
    const stopped = resident(stop, 'a');
    expect(stopped.path).toEqual([]);
    expect(stopped.stepDurationUnits).toBe(before.stepDurationUnits);
    expect(stopped.remainingUnits).toBe(before.remainingUnits);
    const finished = moved(stop, 625);
    expect(resident(finished, 'a')).toMatchObject({
      status: 'idle',
      cell: { x: 1, y: 0 },
      nextCell: null,
    });
  });

  it('does not let one resident block or rewrite another', () => {
    const state = command(
      play(
        movementStage(openWorld(3, 2), [
          { id: 'a', x: 0, y: 0 },
          { id: 'b', x: 1, y: 0 },
        ]),
      ),
      'a',
      { x: 2, y: 0 },
    );
    const shared = moved(state, 1_250);

    expect(resident(shared, 'a').cell).toEqual({ x: 1, y: 0 });
    expect(resident(shared, 'b')).toMatchObject({ status: 'idle', cell: { x: 1, y: 0 } });

    const both = command(shared, 'b', { x: 2, y: 1 });
    expect(resident(both, 'a').cell).toEqual({ x: 1, y: 0 });
    expect(resident(both, 'b').status).toBe('moving');
    expect(resident(moved(both, 1_250), 'a').cell).toEqual({ x: 2, y: 0 });
  });
});

describe('movement time', () => {
  it('describes position with the current segment and matches split advances and speed', () => {
    const state = command(play(movementStage(openWorld(4, 2), [{ id: 'a', x: 0, y: 0 }])), 'a', {
      x: 3,
      y: 0,
    });
    const half = moved(state, 625);
    const view = queryResidents(half)[0];

    expect(view).toMatchObject({
      x: 0,
      y: 0,
      nextX: 1,
      nextY: 0,
      status: 'moving',
    });
    expect(view?.progress).toBeCloseTo(0.5, 5);
    expect(movementProgress(resident(half, 'a'))).toBeCloseTo(0.5, 5);

    const once = moved(state, 2_000);
    const split = moved(moved(state, 1_000), 1_000);
    expect(resident(split, 'a')).toMatchObject({
      cell: resident(once, 'a').cell,
      nextCell: resident(once, 'a').nextCell,
      remainingUnits: resident(once, 'a').remainingUnits,
      remainingFraction: resident(once, 'a').remainingFraction,
      stepDurationUnits: resident(once, 'a').stepDurationUnits,
    });

    const fast = moved(setSpeed(state, 2).state, 1_000);
    const slow = moved(state, 2_000);
    expect(resident(fast, 'a')).toMatchObject({
      cell: resident(slow, 'a').cell,
      nextCell: resident(slow, 'a').nextCell,
      remainingUnits: resident(slow, 'a').remainingUnits,
      remainingFraction: resident(slow, 'a').remainingFraction,
    });

    let stepped = state;

    for (let count = 0; count < 2_500; count += 1) {
      stepped = moved(stepped, 0.5);
    }

    const whole = moved(state, 1_250);
    expect(resident(stepped, 'a')).toMatchObject({
      status: resident(whole, 'a').status,
      cell: resident(whole, 'a').cell,
      nextCell: resident(whole, 'a').nextCell,
      remainingUnits: resident(whole, 'a').remainingUnits,
      remainingFraction: resident(whole, 'a').remainingFraction,
    });
  });

  it('does not move while paused or when the delta is rejected', () => {
    const state = command(play(movementStage(openWorld(3, 2), [{ id: 'a', x: 0, y: 0 }])), 'a', {
      x: 2,
      y: 0,
    });
    const paused = pause(state).state;
    const held = advance(paused, 10_000);

    expect(held.ok).toBe(true);
    expect(held.state).toBe(paused);
    expect(resident(paused, 'a').remainingUnits).toBe(resident(state, 'a').remainingUnits);

    const invalid = advance(state, Number.NaN);
    expect(invalid.ok).toBe(false);

    if (!invalid.ok) {
      expect(invalid.state).toBe(state);
    }

    expect(setDestination(state, 'a', { x: 2, y: 0 }).state.time.minuteOfDay).toBe(0);
  });
});
