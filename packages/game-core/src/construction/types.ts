import type { GridCoord, Rotation } from '../world/types';

export type FacilityDefinition = {
  adjacentTerrain?: string;
  outputStore?: { resourceId: string; capacity: number; autoTransfer?: boolean };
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

/** One resource a facility kind needs before it can be built. Provisional content. */
export type ConstructionRequirement = {
  facilityKind: string;
  resourceId: string;
  quantity: number;
};

/** Goods already set down at a construction order. Not a storage slot. */
export type SiteStock = {
  orderId: string;
  resourceId: string;
  quantity: number;
};

/** Goods a builder is carrying to one order. Separate from a gather Carry. */
export type ConstructionCarry = {
  residentId: string;
  orderId: string;
  resourceId: string;
  quantity: number;
};

export type ConstructionTaskPhase = 'to-storage' | 'to-site';

/** A builder walking to pick up or deliver. This is not a labor assignment. */
export type ConstructionTask = {
  residentId: string;
  orderId: string;
  resourceId: string;
  phase: ConstructionTaskPhase;
  storageId: string | null;
  approach: GridCoord;
};

/** Remaining build time after every required unit is on the site. */
export type ConstructionWork = {
  orderId: string;
  remainingUnits: bigint;
  remainingFraction: number;
};

/** A player request for a builder to dismantle one site. The site stays until they arrive. */
export type DemolitionJob = {
  id: string;
  targetType: 'facility' | 'road' | 'order';
  targetId: string;
  x: number;
  y: number;
  residentId: string | null;
};

export type ConstructionProgress = {
  siteStock: readonly SiteStock[];
  carries: readonly ConstructionCarry[];
  tasks: readonly ConstructionTask[];
  work: readonly ConstructionWork[];
  demolitions: readonly DemolitionJob[];
};

export function emptyConstructionProgress(): ConstructionProgress {
  return { siteStock: [], carries: [], tasks: [], work: [], demolitions: [] };
}
