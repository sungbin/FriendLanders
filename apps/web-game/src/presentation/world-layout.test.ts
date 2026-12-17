import {
  createPlay,
  footprintCells,
  MVP_STAGE,
  placeFacility,
  placeRoad,
  queryWorld,
} from 'game-core';
import type { Rotation } from 'game-core';
import { describe, expect, it } from 'vitest';

import { gridToWorld } from './grid-coordinates';
import {
  clampCameraTarget,
  layoutPlaced,
  layoutPreview,
  layoutResidents,
  modelHorizontalBounds,
  NATURAL_BLOBS,
  occupiedBounds,
  ROAD_TOP,
  selectionAt,
  TERRAIN_TOP,
} from './world-layout';

describe('world rendering layout', () => {
  it('keeps one rotated building inside the occupied cells', () => {
    const state = createPlay(
      {
        ...MVP_STAGE,
        stageId: 'layout',
        world: {
          width: 12,
          height: 12,
          cellSize: 1,
          terrain: Array.from({ length: 144 }, () => ({
            kind: 'ground',
            buildable: true,
            walkable: true,
          })),
          naturalElements: [{ id: 'natural-1', x: 1, y: 1, kind: 'unspecified' }],
        },
        initialFacilities: [],
        initialStorage: [],
      },
      { playId: 'play-1' },
    );

    for (const rotation of [0, 90, 180, 270] as const satisfies readonly Rotation[]) {
      const placed = placeFacility(state, {
        kind: 'simple-facility',
        anchor: { x: 6, y: 6 },
        rotation,
      });

      expect(placed.ok).toBe(true);

      if (!placed.ok) {
        return;
      }

      const view = queryWorld(placed.state);
      const cells = footprintCells({ x: 6, y: 6 }, 2, 1, rotation);
      const orders = layoutPlaced(view).filter((item) => item.role === 'order');

      expect(orders).toHaveLength(1);
      expect(orders[0]?.cells).toEqual(cells);
      expect(orders[0]?.name.startsWith('order:')).toBe(true);

      const occupied = occupiedBounds(cells, view.cellSize);
      const bounds = modelHorizontalBounds(cells, view.cellSize, rotation);
      expect(bounds.minX).toBeGreaterThan(occupied.minX);
      expect(bounds.maxX).toBeLessThan(occupied.maxX);
      expect(bounds.minZ).toBeGreaterThan(occupied.minZ);
      expect(bounds.maxZ).toBeLessThan(occupied.maxZ);

      const preview = layoutPreview(cells, true, view.cellSize, 'order', rotation, []);
      expect(preview?.worldX).toBe(orders[0]?.worldX);
      expect(preview?.worldZ).toBe(orders[0]?.worldZ);
      expect(preview?.valid).toBe(true);
    }
  });

  it('selects a facility, order, or road from the query without storing that choice in the world', () => {
    const view = queryWorld(createPlay(MVP_STAGE, { playId: 'play-1' }));
    const placed = layoutPlaced(view);
    const workshop = placed.filter((item) => item.name === 'facility:workshop-1');
    const natural = placed.find((item) => item.role === 'natural');

    expect(selectionAt(view, 2, 2)).toEqual({
      role: 'facility',
      id: 'workshop-1',
      kind: 'builders-workshop',
    });
    expect(selectionAt(view, 0, 0)).toBeNull();
    expect(placed.filter((item) => item.role === 'facility')).toHaveLength(2);
    expect(workshop).toHaveLength(1);
    expect(workshop[0]?.name).toBe('facility:workshop-1');
    expect(workshop[0]?.cells).toHaveLength(4);
    expect(natural).toMatchObject({ name: 'natural:natural-1', x: 8, y: 8, kind: 'unspecified' });
  });

  it('keeps the natural cluster inside its cell', () => {
    for (const blob of NATURAL_BLOBS) {
      const radius = blob.diameter / 2;
      expect(Math.abs(blob.x) + radius).toBeLessThanOrEqual(0.5 - 0.08);
      expect(Math.abs(blob.z) + radius).toBeLessThanOrEqual(0.5 - 0.08);
      expect(blob.y).toBeGreaterThanOrEqual(radius);
    }
  });

  it('places a moving resident between cell centers and surface heights', () => {
    const moving = layoutResidents(
      [
        {
          id: 'resident-1',
          x: 1,
          y: 1,
          nextX: 2,
          nextY: 1,
          progress: 0.5,
          status: 'moving',
          pose: 'walk',
        },
      ],
      1,
      [{ x: 2, y: 1 }],
    );
    const marker = moving[0];

    expect(marker).toMatchObject({
      name: 'resident:resident-1',
      worldX: 2,
      worldZ: 1.5,
    });
    expect(marker?.worldY).toBeCloseTo((TERRAIN_TOP + ROAD_TOP) / 2);
    expect(marker?.yaw).toBeCloseTo(Math.PI / 2);

    const idle = layoutResidents(
      [
        {
          id: 'resident-1',
          x: 1,
          y: 1,
          nextX: null,
          nextY: null,
          progress: 0,
          status: 'idle',
          pose: 'idle',
        },
      ],
      1,
      [],
    );

    expect(idle[0]?.worldY).toBe(TERRAIN_TOP);
    expect(idle[0]?.yaw).toBeNull();
    expect(gridToWorld(1, 1, 1).z).toBe(idle[0]?.worldZ);
  });

  it('links a road only toward neighboring road cells', () => {
    const start = createPlay(MVP_STAGE, { playId: 'play-1' });
    const east = placeRoad(start, { x: 4, y: 4 });
    expect(east.ok).toBe(true);

    if (!east.ok) {
      return;
    }

    const next = placeRoad(east.state, { x: 5, y: 4 });
    expect(next.ok).toBe(true);

    if (!next.ok) {
      return;
    }

    const roads = layoutPlaced(queryWorld(next.state)).filter((item) => item.role === 'road');
    expect(roads.find((item) => item.x === 4 && item.y === 4)?.links).toEqual({
      east: true,
      north: false,
      west: false,
      south: false,
    });
    expect(roads.find((item) => item.x === 5 && item.y === 4)?.links).toEqual({
      east: false,
      north: false,
      west: true,
      south: false,
    });
  });

  it('clamps the camera target to the map', () => {
    const target = { x: -4, y: 3, z: 40 };
    clampCameraTarget(target, 16, 16, 1);

    expect(target).toEqual({ x: 0, y: 0, z: 16 });
  });
});
