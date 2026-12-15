import { describe, expect, it } from 'vitest';

import { placeFacility, placeRoad } from '../construction/commands';
import { canBuildFacility } from '../construction/facility';
import { canPlaceRoad } from '../construction/road';
import type { FacilityPlacementRequest } from '../construction/types';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { GameState, StageDefinition } from '../time/types';
import { footprintCells, rotateOffset } from './grid';
import { isWalkable, queryWorld } from './query';
import type { Rotation, WorldDefinition } from './types';

function groundWorld(
  width: number,
  height: number,
  naturalElements: WorldDefinition['naturalElements'] = [],
): WorldDefinition {
  return {
    width,
    height,
    cellSize: 1,
    terrain: Array.from({ length: width * height }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements,
  };
}

function stage(world: WorldDefinition, overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'test-stage',
    world,
    facilityCatalog: [
      { kind: 'builders-workshop', width: 2, depth: 2, rotationAllowed: true },
      { kind: 'simple-facility', width: 2, depth: 1, rotationAllowed: true },
      { kind: 'fixed-block', width: 2, depth: 1, rotationAllowed: false },
      { kind: 'hall', width: 2, depth: 3, rotationAllowed: true },
    ],
    initialFacilities: [],
    initialStorage: [],
    roadSpeedMultiplier: 2,
    residents: [],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage(groundWorld(8, 8))): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

const rectangle = (
  anchor: { x: number; y: number },
  rotation: Rotation,
): FacilityPlacementRequest => ({
  kind: 'hall',
  anchor,
  rotation,
});

describe('stage world initialization (SR-02-001)', () => {
  it('builds each play from its own stage world and keeps plays independent', () => {
    const natural = [{ id: 'only-a', x: 1, y: 1, kind: 'unspecified' }];
    const firstStage = stage(groundWorld(4, 4, natural), { stageId: 'stage-a' });
    const secondStage = stage(
      groundWorld(4, 4, [{ id: 'only-b', x: 2, y: 2, kind: 'unspecified' }]),
      { stageId: 'stage-b', roadSpeedMultiplier: 2 },
    );
    const first = createPlay(firstStage, { playId: 'play-a' });
    const second = createPlay(secondStage, { playId: 'play-b' });

    natural.push({ id: 'later', x: 0, y: 0, kind: 'unspecified' });

    expect(queryWorld(first).naturalElements.map((element) => element.id)).toEqual(['only-a']);
    expect(queryWorld(second).naturalElements.map((element) => element.id)).toEqual(['only-b']);
    expect(first.world.terrain).not.toBe(second.world.terrain);

    const placed = placeFacility(first, {
      kind: 'simple-facility',
      anchor: { x: 0, y: 0 },
      rotation: 0,
    });

    expect(placed.ok).toBe(true);
    expect(queryWorld(second).orders).toEqual([]);
    expect(queryWorld(first).orders).toEqual([]);

    if (placed.ok) {
      expect(queryWorld(placed.state).orders).toHaveLength(1);
    }
  });

  it('places the initial completed workshop from the stage and occupies those cells', () => {
    const state = createPlay(MVP_STAGE, { playId: 'play-1' });
    const view = queryWorld(state);
    const workshop = view.facilities[0];

    expect(view.facilities.map((facility) => facility.id)).toEqual(['workshop-1', 'storage-1']);
    expect(view.orders).toEqual([]);
    expect(workshop?.kind).toBe('builders-workshop');
    expect(workshop?.cells).toEqual([
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
    ]);
    expect(canPlaceRoad(state, { x: 2, y: 2 })).toMatchObject({ ok: false, reason: 'occupied' });
    expect(
      canBuildFacility(state, { kind: 'simple-facility', anchor: { x: 2, y: 2 }, rotation: 0 }),
    ).toMatchObject({ ok: false, reason: 'occupied' });
    expect(() =>
      createPlay(
        {
          ...MVP_STAGE,
          stageId: 'bad-start',
          initialFacilities: [
            { id: 'bad', kind: 'simple-facility', anchor: { x: 0, y: 0 }, rotation: 0 },
          ],
        },
        { playId: 'play-1' },
      ),
    ).toThrow(RangeError);
  });
});

describe('natural elements (UR-02-003, SR-02-002 partial)', () => {
  it('returns natural elements in the world query without using them for placement', () => {
    const state = play(
      stage(groundWorld(6, 6, [{ id: 'natural-1', x: 3, y: 3, kind: 'unspecified' }])),
    );
    const view = queryWorld(state);
    const withElement = view.cells.find((cell) => cell.x === 3 && cell.y === 3);
    const empty = view.cells.find((cell) => cell.x === 4 && cell.y === 4);
    const request = {
      kind: 'simple-facility',
      anchor: { x: 3, y: 3 },
      rotation: 0 as const,
    };

    expect(view.naturalElements).toEqual([{ id: 'natural-1', x: 3, y: 3, kind: 'unspecified' }]);
    expect(withElement?.naturalElementIds).toEqual(['natural-1']);
    expect(empty?.naturalElementIds).toEqual([]);
    expect(canBuildFacility(state, request)).toMatchObject({ ok: true });
    expect(canPlaceRoad(state, { x: 3, y: 3 })).toMatchObject({ ok: true });
    expect(canBuildFacility(state, request).ok).toBe(
      canBuildFacility(state, {
        ...request,
        anchor: { x: 1, y: 1 },
      }).ok,
    );
  });
});

describe('facility placement (SR-02-002, SR-04-001, SR-04-002, SR-04-003)', () => {
  it('rotates footprint offsets clockwise around a fixed anchor', () => {
    expect(rotateOffset(1, 2, 0)).toEqual({ x: 1, y: 2 });
    expect(rotateOffset(1, 2, 90)).toEqual({ x: 2, y: -1 });
    expect(rotateOffset(1, 2, 180)).toEqual({ x: -1, y: -2 });
    expect(rotateOffset(1, 2, 270)).toEqual({ x: -2, y: 1 });

    const anchor = { x: 5, y: 5 };
    const expected: Record<Rotation, { x: number; y: number }[]> = {
      0: [
        { x: 5, y: 5 },
        { x: 6, y: 5 },
        { x: 5, y: 6 },
        { x: 6, y: 6 },
        { x: 5, y: 7 },
        { x: 6, y: 7 },
      ],
      90: [
        { x: 5, y: 5 },
        { x: 5, y: 4 },
        { x: 6, y: 5 },
        { x: 6, y: 4 },
        { x: 7, y: 5 },
        { x: 7, y: 4 },
      ],
      180: [
        { x: 5, y: 5 },
        { x: 4, y: 5 },
        { x: 5, y: 4 },
        { x: 4, y: 4 },
        { x: 5, y: 3 },
        { x: 4, y: 3 },
      ],
      270: [
        { x: 5, y: 5 },
        { x: 5, y: 6 },
        { x: 4, y: 5 },
        { x: 4, y: 6 },
        { x: 3, y: 5 },
        { x: 3, y: 6 },
      ],
    };

    for (const rotation of [0, 90, 180, 270] as const) {
      const cells = footprintCells(anchor, 2, 3, rotation);
      expect(cells, String(rotation)).toEqual(expected[rotation]);
      expect(cells[0]).toEqual(anchor);
    }
  });

  it('checks the rotated rectangle and rejects a footprint that leaves the map', () => {
    const state = play(stage(groundWorld(8, 8)));
    const inside = rectangle({ x: 5, y: 5 }, 90);
    const outside = rectangle({ x: 0, y: 0 }, 90);
    const insideCheck = canBuildFacility(state, inside);
    const outsideCheck = canBuildFacility(state, outside);

    expect(insideCheck).toEqual({ ok: true, cells: footprintCells({ x: 5, y: 5 }, 2, 3, 90) });
    expect(outsideCheck.ok).toBe(false);

    if (!outsideCheck.ok) {
      expect(outsideCheck.reason).toBe('out-of-bounds');
      expect(outsideCheck.cells).toEqual(footprintCells({ x: 0, y: 0 }, 2, 3, 90));
    }

    expect(canBuildFacility(state, rectangle({ x: 0, y: 0 }, 0)).ok).toBe(true);
  });

  it('records a construction order only when the same facility check passes', () => {
    const state = play();
    const request = {
      kind: 'simple-facility',
      anchor: { x: 1, y: 1 },
      rotation: 90 as const,
    };
    const check = canBuildFacility(state, request);
    const placed = placeFacility(state, request);
    const rejected = placeFacility(state, { ...request, kind: 'missing' });
    const blocked = placeFacility(state, { ...request, anchor: { x: -1, y: 1 } });

    expect(check.ok).toBe(true);
    expect(placed.ok).toBe(true);

    if (placed.ok && check.ok) {
      expect(placed.state.construction.orders).toEqual([
        {
          id: 'order-1',
          kind: 'simple-facility',
          anchor: { x: 1, y: 1 },
          rotation: 90,
          cells: check.cells,
          sequence: 1,
        },
      ]);
      expect(placed.state.construction.facilities).toEqual([]);
    }

    expect(rejected).toMatchObject({ ok: false, reason: 'unknown-kind' });
    expect(rejected.state).toBe(state);
    expect(blocked.ok).toBe(false);

    if (!blocked.ok) {
      expect(blocked.reason).toBe(
        canBuildFacility(state, { ...request, anchor: { x: -1, y: 1 } }).reason,
      );
    }

    expect(blocked.state).toBe(state);
  });

  it('rejects terrain, occupancy, and disallowed rotation without changing state', () => {
    const world = groundWorld(6, 6);
    const terrain = world.terrain.map((cell, index) =>
      index === 0 ? { kind: 'water', buildable: false, walkable: false } : cell,
    );
    const state = play(stage({ ...world, terrain }));
    const water = placeFacility(state, {
      kind: 'simple-facility',
      anchor: { x: 0, y: 0 },
      rotation: 0,
    });
    const fixed = placeFacility(state, {
      kind: 'fixed-block',
      anchor: { x: 2, y: 2 },
      rotation: 90,
    });

    expect(water).toMatchObject({ ok: false, reason: 'not-buildable' });
    expect(water.state).toBe(state);
    expect(fixed).toMatchObject({ ok: false, reason: 'rotation-not-allowed' });
    expect(fixed.state).toBe(state);

    const placed = placeFacility(state, {
      kind: 'simple-facility',
      anchor: { x: 2, y: 2 },
      rotation: 0,
    });

    expect(placed.ok).toBe(true);

    if (!placed.ok) {
      return;
    }

    const overlap = placeFacility(placed.state, {
      kind: 'simple-facility',
      anchor: { x: 3, y: 2 },
      rotation: 0,
    });

    expect(overlap).toMatchObject({ ok: false, reason: 'occupied' });
    expect(overlap.state).toBe(placed.state);
    expect(queryWorld(placed.state).orders).toHaveLength(1);
  });

  it('does not turn a construction order into a facility when time advances', () => {
    const placed = placeFacility(play(), {
      kind: 'simple-facility',
      anchor: { x: 1, y: 1 },
      rotation: 0,
    });

    expect(placed.ok).toBe(true);

    if (!placed.ok) {
      return;
    }

    const later = advance(placed.state, 60_000);

    expect(later.ok).toBe(true);

    if (later.ok) {
      expect(later.state.construction).toBe(placed.state.construction);
      expect(queryWorld(later.state).orders).toHaveLength(1);
      expect(queryWorld(later.state).facilities).toEqual([]);
    }
  });
});

describe('road placement (SR-04-008, SR-02-003)', () => {
  it('checks one cell and keeps that check separate from a facility footprint', () => {
    const world = groundWorld(6, 6);
    const terrain = world.terrain.map((cell, index) => {
      if (index === 1) {
        return { kind: 'water', buildable: false, walkable: false };
      }

      if (index === 5 * 6 + 5) {
        return { kind: 'restricted', buildable: false, walkable: true };
      }

      return cell;
    });
    const state = play(stage({ ...world, terrain }));

    expect(canPlaceRoad(state, { x: -1, y: 0 })).toMatchObject({
      ok: false,
      reason: 'out-of-bounds',
    });
    expect(canPlaceRoad(state, { x: 1, y: 0 })).toMatchObject({
      ok: false,
      reason: 'not-buildable',
    });
    expect(canPlaceRoad(state, { x: 2, y: 2 })).toMatchObject({ ok: true });
    expect(canBuildFacility(state, rectangle({ x: 2, y: 0 }, 0)).ok).toBe(true);

    const facility = placeFacility(state, {
      kind: 'simple-facility',
      anchor: { x: 2, y: 2 },
      rotation: 0,
    });

    expect(facility.ok).toBe(true);

    if (!facility.ok) {
      return;
    }

    expect(canPlaceRoad(facility.state, { x: 3, y: 2 })).toMatchObject({
      ok: false,
      reason: 'occupied',
    });

    const road = placeRoad(facility.state, { x: 4, y: 2 });
    const rejected = placeRoad(facility.state, { x: 3, y: 2 });

    expect(road.ok).toBe(true);
    expect(rejected.state).toBe(facility.state);

    if (road.ok) {
      expect(road.state.construction.roads).toEqual([{ id: 'road-1', x: 4, y: 2 }]);
      expect(canPlaceRoad(road.state, { x: 4, y: 3 })).toMatchObject({ ok: true });
      expect(isWalkable(road.state, { x: 4, y: 2 })).toBe(true);
      expect(isWalkable(road.state, { x: 0, y: 2 })).toBe(true);
      expect(isWalkable(road.state, { x: 5, y: 5 })).toBe(true);
      expect(canPlaceRoad(road.state, { x: 5, y: 5 })).toMatchObject({
        ok: false,
        reason: 'not-buildable',
      });
      expect(queryWorld(road.state).roadSpeedMultiplier).toBe(2);
    }
  });

  it('keeps the provisional map walkable where it is not buildable, with or without a road', () => {
    const state = createPlay(MVP_STAGE, { playId: 'play-1' });

    expect(isWalkable(state, { x: 14, y: 14 })).toBe(true);
    expect(
      canBuildFacility(state, {
        kind: 'simple-facility',
        anchor: { x: 14, y: 14 },
        rotation: 0,
      }),
    ).toMatchObject({ ok: false, reason: 'not-buildable' });
    expect(canPlaceRoad(state, { x: 14, y: 14 })).toMatchObject({
      ok: false,
      reason: 'not-buildable',
    });
    expect(isWalkable(state, { x: 0, y: 0 })).toBe(false);
    expect(queryWorld(state).naturalElements).toEqual([
      { id: 'natural-1', x: 8, y: 8, kind: 'unspecified' },
    ]);
  });
});
