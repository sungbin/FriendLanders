import type { GridCoord } from '../world/types';

export type ResidentSex = 'male' | 'female';

export type ResidentDefinition = {
  id: string;
  x: number;
  y: number;
  /** Omitted residents are female. Sex is not inferred from the id. */
  sex?: ResidentSex;
  /**
   * Absolute game minute of birth. Omitted residents are born at minute 0.
   * With the default age bounds that keeps them adult.
   */
  bornAtMinute?: number;
};

export type ResidentStatus = 'idle' | 'moving';

export type Resident = {
  id: string;
  sex: ResidentSex;
  /** Absolute game minute of birth. Age is the clock minus this value. */
  bornAtMinute: number;
  /** Completed house, or null when the resident has no home. */
  homeFacilityId: string | null;
  cell: GridCoord;
  nextCell: GridCoord | null;
  /** Full duration of the segment already underway, in clock units. */
  stepDurationUnits: bigint;
  remainingUnits: bigint;
  remainingFraction: number;
  /** Cells after nextCell. The in-progress segment is not stored here. */
  path: readonly GridCoord[];
  status: ResidentStatus;
};

export type MovementRejection = 'unknown-resident' | 'not-walkable' | 'no-path' | 'forestry-busy';
