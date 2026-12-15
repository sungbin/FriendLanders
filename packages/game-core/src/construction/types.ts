import type { GridCoord, Rotation } from '../world/types';

export type FacilityDefinition = {
  kind: string;
  width: number;
  depth: number;
  rotationAllowed: boolean;
};

export type InitialFacilityPlacement = {
  id: string;
  kind: string;
  anchor: GridCoord;
  rotation: Rotation;
};

/** A finished facility. This is not a construction order. */
export type FacilityInstance = {
  id: string;
  kind: string;
  anchor: GridCoord;
  rotation: Rotation;
  cells: readonly GridCoord[];
};

/** A player-confirmed build order that has not been constructed. */
export type ConstructionOrder = {
  id: string;
  kind: string;
  anchor: GridCoord;
  rotation: Rotation;
  cells: readonly GridCoord[];
  sequence: number;
};

export type Road = {
  id: string;
  x: number;
  y: number;
};

export type ConstructionState = {
  nextOrder: number;
  nextRoad: number;
  facilities: readonly FacilityInstance[];
  orders: readonly ConstructionOrder[];
  roads: readonly Road[];
};

export type FacilityPlacementRequest = {
  kind: string;
  anchor: GridCoord;
  rotation: Rotation;
};

export type PlacementRejection =
  'unknown-kind' | 'rotation-not-allowed' | 'out-of-bounds' | 'not-buildable' | 'occupied';

export type FacilityCheck =
  | { ok: true; cells: readonly GridCoord[] }
  | { ok: false; reason: PlacementRejection; cells: readonly GridCoord[] };

export type RoadCheck =
  { ok: true; cell: GridCoord } | { ok: false; reason: PlacementRejection; cell: GridCoord };
