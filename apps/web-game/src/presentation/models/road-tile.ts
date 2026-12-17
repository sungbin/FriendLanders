import type { TransformNode } from '@babylonjs/core';

import { PALETTE } from '../palette';
import type { EntityLayout } from '../world-layout';
import { ROAD_THICKNESS } from '../world-layout';
import { addBox, type ModelContext } from './parts';

/** Paving stays inside the cell. Arms stop on the shared edge and do not enter the neighbor. */
export function attachRoad(
  ctx: ModelContext,
  parent: TransformNode,
  layout: EntityLayout,
  tint: string | null,
  alpha: number,
): void {
  const color = tint ?? PALETTE.road;
  const half = layout.cellSize / 2;
  const core = Math.min(layout.cellSize * 0.72, layout.cellSize - 0.08);
  const halfCore = core / 2;
  const cross = core * 0.78;
  addBox(
    ctx,
    `${layout.name}:core`,
    parent,
    core,
    ROAD_THICKNESS,
    core,
    0,
    ROAD_THICKNESS / 2,
    0,
    color,
    alpha,
  );
  const links = layout.links;

  if (links === null) {
    return;
  }

  const arm = half - halfCore;

  if (arm <= 0) {
    return;
  }

  if (links.east) {
    addBox(
      ctx,
      `${layout.name}:east`,
      parent,
      arm,
      ROAD_THICKNESS,
      cross,
      halfCore + arm / 2,
      ROAD_THICKNESS / 2,
      0,
      color,
      alpha,
    );
  }

  if (links.west) {
    addBox(
      ctx,
      `${layout.name}:west`,
      parent,
      arm,
      ROAD_THICKNESS,
      cross,
      -(halfCore + arm / 2),
      ROAD_THICKNESS / 2,
      0,
      color,
      alpha,
    );
  }

  if (links.north) {
    addBox(
      ctx,
      `${layout.name}:north`,
      parent,
      cross,
      ROAD_THICKNESS,
      arm,
      0,
      ROAD_THICKNESS / 2,
      halfCore + arm / 2,
      color,
      alpha,
    );
  }

  if (links.south) {
    addBox(
      ctx,
      `${layout.name}:south`,
      parent,
      cross,
      ROAD_THICKNESS,
      arm,
      0,
      ROAD_THICKNESS / 2,
      -(halfCore + arm / 2),
      color,
      alpha,
    );
  }
}
