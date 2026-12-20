import type { GridCoord } from '../world/types';

/**
 * Which finished labor-facility kind may gather which natural kind into which resource.
 * Provisional content. This is not an approved species or yield table.
 */
export type GatheringDefinition = {
  durationTicks?: number;
  connectedTerrain?: string;
  exclusiveApproach?: boolean;
  deliverToWorkplace?: boolean;
  facilityKind: string;
  resourceId: string;
  naturalKind: string;
};

/** Remaining goods still at a natural source. This is not city stock. */
export type GatherSource = {
  unitsPerStone?: number;
  quarryProgress?: number;
  id: string;
  x: number;
  y: number;
  kind: string;
  resourceId: string;
  quantity: number;
};

export type InitialGatherSource = {
  unitsPerStone?: number;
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

export type GatherPhase =
  'awaiting-capacity' | 'to-source' | 'gathering' | 'to-storage' | 'awaiting-storage';

/**
 * A gather or haul in progress. This is not a labor assignment and not Resident.status.
 * `remainingUnits` counts down only while `phase` is `gathering`.
 */
export type GatherActivity = {
  /** Stable haul id. Inbound reservations follow this, not the current worker. */
  id: string;
  /** Null while the haul is waiting for inbound space and has not picked anything up. */
  residentId: string | null;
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

/** One storage-inbound haul. Reservations and waits point here, not at a resident. */
export type HaulModule = 'gather' | 'forestry' | 'agriculture' | 'production' | 'recovery';

export type HaulRecord = {
  id: string;
  module: HaulModule;
  resourceId: string;
  quantity: number;
  acquired: boolean;
  residentId: string | null;
};

export type RecoveryHaulPhase = 'awaiting-capacity' | 'to-source' | 'to-storage';

/** Movement for goods already acquired and left at a death cell. */
export type RecoveryHaul = {
  id: string;
  recoveryId: string | null;
  transfer?: { facilityId: string; resourceId: string };
  residentId: string | null;
  phase: RecoveryHaulPhase;
  approachX: number | null;
  approachY: number | null;
};

export type LogisticsState = {
  sources: readonly GatherSource[];
  carries: readonly Carry[];
  activities: readonly GatherActivity[];
  hauls: readonly HaulRecord[];
  recoveryHauls: readonly RecoveryHaul[];
  nextHaulSerial: number;
};
