import type { GridCoord } from '../world/types';

export type ResidentDefinition = {
  id: string;
  x: number;
  y: number;
};

export type ResidentStatus = 'idle' | 'moving';

export type Resident = {
  id: string;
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
