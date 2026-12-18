import { Mesh, VertexData, type TransformNode } from '@babylonjs/core';
import { PLAYER_FACILITY_KIND } from 'game-core';

import { PALETTE } from '../palette';
import type { EntityLayout } from '../world-layout';
import { modelSpan } from '../world-layout';
import { attachBuildingModel, hasBuildingModel, type BuildingModel } from './building-assets';
import { addBox, type ModelContext } from './parts';

type Finish = {
  wall: string;
  roof: string;
  door: string;
  wallHeight: number;
  rise: number;
};

export function attachStructure(
  ctx: ModelContext,
  parent: TransformNode,
  layout: EntityLayout,
  tint: string | null,
  alpha: number,
): void {
  parent.rotation.y = layout.yaw;
  const span = modelSpan(layout.cells, layout.rotation, layout.cellSize);

  if (span.width <= 0 || span.depth <= 0) {
    return;
  }

  const model = buildingModel(layout);

  if (model !== null && hasBuildingModel(model)) {
    attachBuildingModel(parent, model, alpha, ctx.cast, layout);
    return;
  }

  if (layout.role === 'order') {
    attachSite(ctx, parent, layout.name, span.width, span.depth, tint, alpha);
    return;
  }

  if (layout.kind === 'storage' && tint === null) {
    attachStorehouse(ctx, parent, layout.name, span.width, span.depth);
    return;
  }

  attachFinished(ctx, parent, layout.name, layout.kind, span.width, span.depth, tint, alpha);
}

/** A low open shed. The workshop keeps its own finished look. */
function attachStorehouse(
  ctx: ModelContext,
  parent: TransformNode,
  name: string,
  width: number,
  depth: number,
): void {
  addBox(ctx, `${name}:floor`, parent, width, 0.08, depth, 0, 0.04, 0, PALETTE.timber, 1);
  const postHeight = 0.46;
  const insetX = width / 2 - 0.08;
  const insetZ = depth / 2 - 0.08;

  const corners = [
    [insetX, insetZ],
    [insetX, -insetZ],
    [-insetX, insetZ],
    [-insetX, -insetZ],
  ];

  for (const [index, corner] of corners.entries()) {
    addBox(
      ctx,
      `${name}:post-${index}`,
      parent,
      0.08,
      postHeight,
      0.08,
      corner[0] ?? 0,
      postHeight / 2,
      corner[1] ?? 0,
      PALETTE.scaffold,
      1,
    );
  }

  const roofDepth = depth * 0.32;
  addBox(
    ctx,
    `${name}:roof`,
    parent,
    width,
    0.06,
    roofDepth,
    0,
    postHeight,
    depth / 2 - roofDepth / 2,
    PALETTE.workshopRoof,
    1,
  );
}

function attachFinished(
  ctx: ModelContext,
  parent: TransformNode,
  name: string,
  kind: string,
  width: number,
  depth: number,
  tint: string | null,
  alpha: number,
): void {
  const finish = finishedLook(kind);
  const wall = tint ?? finish.wall;
  const roof = tint ?? finish.roof;
  const door = tint ?? finish.door;
  addBox(
    ctx,
    `${name}:wall`,
    parent,
    width,
    finish.wallHeight,
    depth,
    0,
    finish.wallHeight / 2,
    0,
    wall,
    alpha,
  );
  addGable(ctx, parent, `${name}:roof`, width, depth, finish.wallHeight, finish.rise, roof, alpha);
  const doorHeight = Math.min(0.4, finish.wallHeight * 0.62);
  const doorWidth = Math.min(0.28, width * 0.34);
  const doorDepth = 0.04;
  addBox(
    ctx,
    `${name}:door`,
    parent,
    doorWidth,
    doorHeight,
    doorDepth,
    0,
    doorHeight / 2,
    -depth / 2 + doorDepth / 2,
    door,
    alpha,
  );
}

function attachSite(
  ctx: ModelContext,
  parent: TransformNode,
  name: string,
  width: number,
  depth: number,
  tint: string | null,
  alpha: number,
): void {
  const wood = tint ?? PALETTE.timber;
  const postColor = tint ?? PALETTE.scaffold;
  addBox(ctx, `${name}:pad`, parent, width, 0.04, depth, 0, 0.02, 0, wood, alpha);
  const postHeight = 0.5;
  const insetX = width / 2 - 0.08;
  const insetZ = depth / 2 - 0.08;
  const corners = [
    [insetX, insetZ],
    [insetX, -insetZ],
    [-insetX, insetZ],
    [-insetX, -insetZ],
  ];

  for (const [index, corner] of corners.entries()) {
    addBox(
      ctx,
      `${name}:post-${index}`,
      parent,
      0.06,
      postHeight,
      0.06,
      corner[0] ?? 0,
      postHeight / 2,
      corner[1] ?? 0,
      postColor,
      alpha,
    );
  }

  const beamY = postHeight - 0.03;
  addBox(ctx, `${name}:beam-n`, parent, width - 0.12, 0.05, 0.05, 0, beamY, insetZ, wood, alpha);
  addBox(ctx, `${name}:beam-s`, parent, width - 0.12, 0.05, 0.05, 0, beamY, -insetZ, wood, alpha);
  addBox(ctx, `${name}:beam-e`, parent, 0.05, 0.05, depth - 0.12, insetX, beamY, 0, wood, alpha);
  addBox(ctx, `${name}:beam-w`, parent, 0.05, 0.05, depth - 0.12, -insetX, beamY, 0, wood, alpha);

  if (tint !== null) {
    addBox(
      ctx,
      `${name}:facing`,
      parent,
      Math.min(0.16, width * 0.28),
      0.78,
      0.06,
      0,
      0.39,
      -depth / 2 + 0.05,
      PALETTE.nextStep,
      1,
    );
  }
}

function addGable(
  ctx: ModelContext,
  parent: TransformNode,
  name: string,
  width: number,
  depth: number,
  base: number,
  rise: number,
  color: string,
  alpha: number,
): void {
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const peak = base + rise;
  const positions = [
    -halfWidth,
    base,
    -halfDepth,
    halfWidth,
    base,
    -halfDepth,
    halfWidth,
    peak,
    0,
    -halfWidth,
    peak,
    0,
    -halfWidth,
    base,
    halfDepth,
    halfWidth,
    base,
    halfDepth,
  ];
  const indices = [0, 1, 2, 0, 2, 3, 5, 4, 3, 5, 3, 2, 4, 0, 3, 1, 5, 2];
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  const material = ctx.material(color, alpha);
  material.backFaceCulling = false;
  const mesh = new Mesh(name, ctx.scene);
  data.applyToMesh(mesh);
  mesh.parent = parent;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.receiveShadows = ctx.receive && alpha >= 1;

  if (alpha >= 1) {
    ctx.cast(mesh);
  }
}

function buildingModel(layout: EntityLayout): BuildingModel | null {
  if (layout.role === 'order') {
    return layout.kind === PLAYER_FACILITY_KIND ? 'simple-facility-construction' : null;
  }

  if (
    layout.kind === 'simple-facility' ||
    layout.kind === 'builders-workshop' ||
    layout.kind === 'storage' ||
    layout.kind === 'test-gather' ||
    layout.kind === 'farm' ||
    layout.kind === 'quarry' ||
    layout.kind === 'forestry-office' ||
    layout.kind === 'test-mill'
  ) {
    return layout.kind;
  }

  return null;
}

function finishedLook(kind: string): Finish {
  if (kind === 'builders-workshop') {
    return {
      wall: PALETTE.workshopWall,
      roof: PALETTE.workshopRoof,
      door: PALETTE.workshopDoor,
      wallHeight: 0.72,
      rise: 0.33,
    };
  }

  if (kind === PLAYER_FACILITY_KIND) {
    return {
      wall: PALETTE.houseWall,
      roof: PALETTE.houseRoof,
      door: PALETTE.houseDoor,
      wallHeight: 0.58,
      rise: 0.28,
    };
  }

  return {
    wall: PALETTE.neutralWall,
    roof: PALETTE.neutralRoof,
    door: PALETTE.workshopDoor,
    wallHeight: 0.64,
    rise: 0.26,
  };
}
