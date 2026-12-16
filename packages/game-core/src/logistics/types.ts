import type { GridCoord } from '../world/types';

/**
 * Which finished labor-facility kind may gather which natural kind into which resource.
 * Provisional content. This is not an approved species or yield table.
 */
export type GatheringDefinition = {
  facilityKind: string;
  resourceId: string;
  naturalKind: string;
};

/** Remaining goods still at a natural source. This is not city stock. */
export type GatherSource = {
  id: string;
  x: number;
  y: number;
  kind: string;
  resourceId: string;
  quantity: number;
};

export type InitialGatherSource = {
  id: string;
  x: number;
  y: number;
  kind: string;
  resourceId: string;
  quantity: number;
};

/** Goods a resident is physically carrying. One load per resident. */
export type Carry = {
  residentId: string;
  resourceId: string;
  quantity: number;
};

export type GatherPhase = 'to-source' | 'gathering' | 'to-storage' | 'awaiting-storage';

/**
 * A gather or haul in progress. This is not a labor assignment and not Resident.status.
 * `remainingUnits` counts down only while `phase` is `gathering`.
 */
export type GatherActivity = {
  /** Stable haul id. Inbound reservations follow this, not the current worker. */
  id: string;
  residentId: string;
  laborFacilityId: string;
  phase: GatherPhase;
  sourceId: string;
  storageId: string | null;
  slotId: string | null;
  approach: GridCoord;
  remainingUnits: bigint;
  remainingFraction: number;
};

export type LogisticsRejection = 'unknown-haul' | 'resident-unavailable';

export type LogisticsState = {
  sources: readonly GatherSource[];
  carries: readonly Carry[];
  activities: readonly GatherActivity[];
  nextHaulSerial: number;
};
