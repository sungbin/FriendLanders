import type { GridCoord, ResidentView, Rotation, WorldView } from 'game-core';

import { gridToWorld } from './grid-coordinates';

/** Top of the terrain pick slab. Roads and feet use this as the ground contact. */
export const TERRAIN_TOP = 0.08;
export const ROAD_THICKNESS = 0.04;
export const ROAD_TOP = TERRAIN_TOP + ROAD_THICKNESS;
/** World-unit margin inside an occupied cell. Cell size stays 1 in the MVP map. */
export const FOOTPRINT_INSET = 0.08;

export type RoadLinks = {
  east: boolean;
  north: boolean;
  west: boolean;
  south: boolean;
};

export type EntityLayout = {
  name: string;
  role: 'facility' | 'order' | 'road' | 'natural';
  kind: string;
  x: number;
  y: number;
  cells: readonly GridCoord[];
  cellSize: number;
  worldX: number;
  worldZ: number;
  rotation: Rotation;
  yaw: number;
  links: RoadLinks | null;
  /** Set only for a placement ghost. Placed entities leave this unset. */
  valid?: boolean;
};

export type ResidentLayout = {
  name: string;
  id: string;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  yaw: number | null;
  progress: number;
  moving: boolean;
  /** Omitted layouts keep the walk/idle choice that `moving` already describes. */
  pose?: 'hidden' | 'walk' | 'idle' | 'outdoor-sleep';
  /** Set when a workplace visit has changed the resident's clothes. */
  outfit?: string;
};

export type Selection =
  | { role: 'facility'; id: string; kind: string }
  | { role: 'order'; id: string; kind: string }
  | { role: 'road'; id: string; kind: 'road' }
  | null;

export type Bounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

/** Local cluster for an unspecified natural element. Offsets stay inside one cell. */
export const NATURAL_BLOBS = [
  { x: 0, y: 0.2, z: 0, diameter: 0.4 },
  { x: 0, y: 0.5, z: 0, diameter: 0.36 },
  { x: 0.15, y: 0.16, z: 0.08, diameter: 0.24 },
] as const;

export function surfaceY(hasRoad: boolean): number {
  return hasRoad ? ROAD_TOP : TERRAIN_TOP;
}

export function residentFootY(fromHasRoad: boolean, toHasRoad: boolean, progress: number): number {
  const from = surfaceY(fromHasRoad);
  const to = surfaceY(toHasRoad);
  return from + (to - from) * progress;
}

/** Babylon yaw that turns local +z (north) toward the movement delta. */
export function facingYaw(dx: number, dy: number): number | null {
  if (dx === 0 && dy === 0) {
    return null;
  }

  return Math.atan2(dx, dy);
}

export function roadLinks(
  x: number,
  y: number,
  roads: readonly { x: number; y: number }[],
): RoadLinks {
  const has = (cellX: number, cellY: number): boolean =>
    roads.some((road) => road.x === cellX && road.y === cellY);

  return {
    east: has(x + 1, y),
    north: has(x, y + 1),
    west: has(x - 1, y),
    south: has(x, y - 1),
  };
}

export function occupiedBounds(cells: readonly GridCoord[], cellSize: number): Bounds {
  const xs = cells.map((cell) => cell.x);
  const ys = cells.map((cell) => cell.y);
  const minCellX = Math.min(...xs);
  const maxCellX = Math.max(...xs);
  const minCellY = Math.min(...ys);
  const maxCellY = Math.max(...ys);

  return {
    minX: minCellX * cellSize,
    maxX: (maxCellX + 1) * cellSize,
    minZ: minCellY * cellSize,
    maxZ: (maxCellY + 1) * cellSize,
  };
}

export function modelSpan(
  cells: readonly GridCoord[],
  rotation: Rotation,
  cellSize: number,
): { width: number; depth: number } {
  if (cells.length === 0) {
    return { width: 0, depth: 0 };
  }

  const occupied = occupiedBounds(cells, cellSize);
  const spanX = occupied.maxX - occupied.minX;
  const spanZ = occupied.maxZ - occupied.minZ;
  const turned = rotation === 90 || rotation === 270;

  return {
    width: (turned ? spanZ : spanX) - FOOTPRINT_INSET * 2,
    depth: (turned ? spanX : spanZ) - FOOTPRINT_INSET * 2,
  };
}

/** Horizontal bounds of the inset box after the placement yaw. Stays inside the cells. */
export function modelHorizontalBounds(
  cells: readonly GridCoord[],
  cellSize: number,
  rotation: Rotation,
): Bounds {
  const center = centroid(cells, cellSize);
  const span = modelSpan(cells, rotation, cellSize);
  const yaw = (rotation * Math.PI) / 180;
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  const halfWidth = span.width / 2;
  const halfDepth = span.depth / 2;
  const corners = [
    [halfWidth, halfDepth],
    [halfWidth, -halfDepth],
    [-halfWidth, halfDepth],
    [-halfWidth, -halfDepth],
  ];
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const corner of corners) {
    const localX = corner[0] ?? 0;
    const localZ = corner[1] ?? 0;
    const x = center.x + cosine * localX + sine * localZ;
    const z = center.z - sine * localX + cosine * localZ;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }

  return { minX, maxX, minZ, maxZ };
}

export function layoutPlaced(view: WorldView): EntityLayout[] {
  const entities: EntityLayout[] = [];

  for (const element of view.naturalElements) {
    const world = gridToWorld(element.x, element.y, view.cellSize);
    entities.push({
      name: `natural:${element.id}`,
      role: 'natural',
      kind: element.kind,
      x: element.x,
      y: element.y,
      cells: [{ x: element.x, y: element.y }],
      cellSize: view.cellSize,
      worldX: world.x,
      worldZ: world.z,
      rotation: 0,
      yaw: 0,
      links: null,
    });
  }

  for (const facility of view.facilities) {
    if (facility.cells.length === 0) {
      continue;
    }

    const center = centroid(facility.cells, view.cellSize);
    entities.push({
      name: `facility:${facility.id}`,
      role: 'facility',
      kind: facility.kind,
      x: facility.anchor.x,
      y: facility.anchor.y,
      cells: facility.cells,
      cellSize: view.cellSize,
      worldX: center.x,
      worldZ: center.z,
      rotation: facility.rotation,
      yaw: (facility.rotation * Math.PI) / 180,
      links: null,
    });
  }

  for (const order of view.orders) {
    if (order.cells.length === 0) {
      continue;
    }

    const center = centroid(order.cells, view.cellSize);
    entities.push({
      name: `order:${order.id}`,
      role: 'order',
      kind: order.kind,
      x: order.anchor.x,
      y: order.anchor.y,
      cells: order.cells,
      cellSize: view.cellSize,
      worldX: center.x,
      worldZ: center.z,
      rotation: order.rotation,
      yaw: (order.rotation * Math.PI) / 180,
      links: null,
    });
  }

  for (const road of view.roads) {
    const world = gridToWorld(road.x, road.y, view.cellSize);
    entities.push({
      name: `road:${road.id}`,
      role: 'road',
      kind: 'road',
      x: road.x,
      y: road.y,
      cells: [{ x: road.x, y: road.y }],
      cellSize: view.cellSize,
      worldX: world.x,
      worldZ: world.z,
      rotation: 0,
      yaw: 0,
      links: roadLinks(road.x, road.y, view.roads),
    });
  }

  return entities;
}

export function layoutResidents(
  residents: readonly ResidentView[],
  cellSize: number,
  roads: readonly { x: number; y: number }[],
  outfits: ReadonlyMap<string, string> = new Map(),
): ResidentLayout[] {
  return residents.map((resident) => {
    const from = gridToWorld(resident.x, resident.y, cellSize);
    const nextX = resident.nextX;
    const nextY = resident.nextY;
    const moving = resident.status === 'moving' && nextX !== null && nextY !== null;
    const to = moving ? gridToWorld(nextX, nextY, cellSize) : from;
    const progress = moving ? resident.progress : 0;
    const fromRoad = roads.some((road) => road.x === resident.x && road.y === resident.y);
    const toRoad = moving && roads.some((road) => road.x === nextX && road.y === nextY);

    return {
      name: `resident:${resident.id}`,
      id: resident.id,
      x: resident.x,
      y: resident.y,
      worldX: from.x + (to.x - from.x) * progress,
      worldY: residentFootY(fromRoad, toRoad, progress),
      worldZ: from.z + (to.z - from.z) * progress,
      yaw: moving ? facingYaw(nextX - resident.x, nextY - resident.y) : null,
      progress,
      moving,
      pose: resident.pose,
      outfit: outfits.get(resident.id),
    };
  });
}

export function layoutPreview(
  cells: readonly GridCoord[],
  valid: boolean,
  cellSize: number,
  shape: 'order' | 'road',
  rotation: Rotation,
  roads: readonly { x: number; y: number }[],
): EntityLayout | null {
  const visible = cells.filter((cell) => Number.isFinite(cell.x) && Number.isFinite(cell.y));

  if (visible.length === 0) {
    return null;
  }

  if (shape === 'road') {
    const cell = visible[0];

    if (cell === undefined) {
      return null;
    }

    const world = gridToWorld(cell.x, cell.y, cellSize);

    return {
      name: 'preview:road',
      role: 'road',
      kind: 'road',
      x: cell.x,
      y: cell.y,
      cells: [cell],
      cellSize,
      worldX: world.x,
      worldZ: world.z,
      rotation: 0,
      yaw: 0,
      links: roadLinks(cell.x, cell.y, roads),
      valid,
    };
  }

  const center = centroid(visible, cellSize);

  return {
    name: 'preview:order',
    role: 'order',
    kind: 'simple-facility',
    x: visible[0]?.x ?? 0,
    y: visible[0]?.y ?? 0,
    cells: visible,
    cellSize,
    worldX: center.x,
    worldZ: center.z,
    rotation,
    yaw: (rotation * Math.PI) / 180,
    links: null,
    valid,
  };
}

export function previewValid(layout: EntityLayout): boolean {
  return layout.valid === true;
}

export function selectionAt(view: WorldView, x: number, y: number): Selection {
  const facility = view.facilities.find((item) =>
    item.cells.some((cell) => cell.x === x && cell.y === y),
  );

  if (facility !== undefined) {
    return { role: 'facility', id: facility.id, kind: facility.kind };
  }

  const order = view.orders.find((item) => item.cells.some((cell) => cell.x === x && cell.y === y));

  if (order !== undefined) {
    return { role: 'order', id: order.id, kind: order.kind };
  }

  const road = view.roads.find((item) => item.x === x && item.y === y);

  if (road !== undefined) {
    return { role: 'road', id: road.id, kind: 'road' };
  }

  return null;
}

export function clampCameraTarget(
  target: { x: number; y: number; z: number },
  width: number,
  height: number,
  cellSize: number,
): void {
  const maxX = width * cellSize;
  const maxZ = height * cellSize;
  target.x = Math.min(maxX, Math.max(0, target.x));
  target.z = Math.min(maxZ, Math.max(0, target.z));
  target.y = 0;
}

function centroid(cells: readonly GridCoord[], cellSize: number): { x: number; z: number } {
  let x = 0;
  let z = 0;

  for (const cell of cells) {
    const world = gridToWorld(cell.x, cell.y, cellSize);
    x += world.x;
    z += world.z;
  }

  return {
    x: x / cells.length,
    z: z / cells.length,
  };
}
