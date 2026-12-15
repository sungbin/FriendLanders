import { createPlay, footprintCells, MVP_STAGE, placeFacility, queryWorld } from 'game-core';
import type { Rotation } from 'game-core';
import { describe, expect, it } from 'vitest';

import { gridToWorld } from './grid-coordinates';
import {
  clampCameraTarget,
  layoutPlaced,
  layoutPreview,
  layoutResidents,
  selectionAt,
} from './world-layout';

describe('world rendering layout', () => {
  it('places every rotated facility cell on the matching Babylon center', () => {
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
      const markers = layoutPlaced(view).filter((item) => item.role === 'order');

      expect(markers.map((item) => ({ x: item.x, y: item.y }))).toEqual(cells);

      for (const item of markers) {
        const world = gridToWorld(item.x, item.y, view.cellSize);
        expect(item.worldX).toBe(world.x);
        expect(item.worldZ).toBe(world.z);
        expect(item.worldY).toBeGreaterThan(0);
      }

      const preview = layoutPreview(cells, true, view.cellSize);
      expect(
        preview.map((item) => ({ x: item.x, y: item.y, worldX: item.worldX, worldZ: item.worldZ })),
      ).toEqual(
        markers.map((item) => ({ x: item.x, y: item.y, worldX: item.worldX, worldZ: item.worldZ })),
      );
    }
  });

  it('selects a facility, order, or road from the query without storing that choice in the world', () => {
    const view = queryWorld(createPlay(MVP_STAGE, { playId: 'play-1' }));

    expect(selectionAt(view, 2, 2)).toEqual({
      role: 'facility',
      id: 'workshop-1',
      kind: 'builders-workshop',
    });
    expect(selectionAt(view, 0, 0)).toBeNull();
    expect(
      layoutPlaced(view).some((item) => item.role === 'natural' && item.x === 8 && item.y === 8),
    ).toBe(true);
  });

  it('places a moving resident between cell centers from core progress', () => {
    const markers = layoutResidents(
      [
        {
          id: 'resident-1',
          x: 1,
          y: 1,
          nextX: 2,
          nextY: 1,
          progress: 0.5,
          status: 'moving',
        },
      ],
      1,
    );
    const marker = markers[0];

    expect(marker).toMatchObject({
      name: 'resident:resident-1',
      role: 'resident',
      worldX: 2,
      worldZ: 1.5,
    });
  });

  it('clamps the camera target to the map', () => {
    const target = { x: -4, y: 3, z: 40 };
    clampCameraTarget(target, 16, 16, 1);

    expect(target).toEqual({ x: 0, y: 0, z: 16 });
  });
});
