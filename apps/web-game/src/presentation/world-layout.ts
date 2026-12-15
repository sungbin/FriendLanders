import type { GridCoord, ResidentView, WorldView } from 'game-core';

import { gridToWorld } from './grid-coordinates';

export type MarkerRole = 'facility' | 'order' | 'road' | 'natural' | 'preview' | 'resident';

export type WorldMarker = {
  name: string;
  role: MarkerRole;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  valid: boolean | null;
};

export type Selection =
  | { role: 'facility'; id: string; kind: string }
  | { role: 'order'; id: string; kind: string }
  | { role: 'road'; id: string; kind: 'road' }
  | null;

function marker(
  role: MarkerRole,
  name: string,
  x: number,
  y: number,
  cellSize: number,
  height: number,
  valid: boolean | null,
): WorldMarker {
  const world = gridToWorld(x, y, cellSize);

  return {
    name,
    role,
    x,
    y,
    worldX: world.x,
    worldY: height / 2,
    worldZ: world.z,
    valid,
  };
}

export function layoutPlaced(view: WorldView): WorldMarker[] {
  const markers: WorldMarker[] = [];

  for (const element of view.naturalElements) {
    markers.push(
      marker('natural', `natural:${element.id}`, element.x, element.y, view.cellSize, 0.8, null),
    );
  }

  for (const facility of view.facilities) {
    for (const cell of facility.cells) {
      markers.push(
        marker(
          'facility',
          `facility:${facility.id}:${cell.x}:${cell.y}`,
          cell.x,
          cell.y,
          view.cellSize,
          1,
          null,
        ),
      );
    }
  }

  for (const order of view.orders) {
    for (const cell of order.cells) {
      markers.push(
        marker(
          'order',
          `order:${order.id}:${cell.x}:${cell.y}`,
          cell.x,
          cell.y,
          view.cellSize,
          0.45,
          null,
        ),
      );
    }
  }

  for (const road of view.roads) {
    markers.push(marker('road', `road:${road.id}`, road.x, road.y, view.cellSize, 0.08, null));
  }

  return markers;
}

export function layoutResidents(
  residents: readonly ResidentView[],
  cellSize: number,
): WorldMarker[] {
  return residents.map((resident) => {
    const from = gridToWorld(resident.x, resident.y, cellSize);
    const to =
      resident.nextX === null || resident.nextY === null
        ? from
        : gridToWorld(resident.nextX, resident.nextY, cellSize);
    const progress = resident.status === 'moving' ? resident.progress : 0;

    return {
      name: `resident:${resident.id}`,
      role: 'resident',
      x: resident.x,
      y: resident.y,
      worldX: from.x + (to.x - from.x) * progress,
      worldY: 1.15,
      worldZ: from.z + (to.z - from.z) * progress,
      valid: null,
    };
  });
}

export function layoutPreview(
  cells: readonly GridCoord[],
  valid: boolean,
  cellSize: number,
): WorldMarker[] {
  return cells.map((cell) =>
    marker('preview', `preview:${cell.x}:${cell.y}`, cell.x, cell.y, cellSize, 0.5, valid),
  );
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
