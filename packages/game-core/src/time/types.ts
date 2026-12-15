import type {
  ConstructionState,
  FacilityDefinition,
  InitialFacilityPlacement,
  PlacementRejection,
} from '../construction/types';
import type {
  EconomyRejection,
  EconomyState,
  InitialStorageStock,
  ResourceDefinition,
  StorageFacilityDefinition,
} from '../economy/types';
import type { MovementRejection, Resident, ResidentDefinition } from '../resident/types';
import type { WorldDefinition, WorldState } from '../world/types';

export type TimeBoundaryKind = '08:00' | '17:00' | '23:00' | '00:00';

export type TimeBoundary = {
  kind: TimeBoundaryKind;
  day: number;
  minuteOfDay: number;
};

export type StageDefinition = {
  stageId: string;
  realSecondsPerDay: number;
  ticksPerDay: number;
  speeds: readonly number[];
  world: WorldDefinition;
  facilityCatalog: readonly FacilityDefinition[];
  initialFacilities: readonly InitialFacilityPlacement[];
  roadSpeedMultiplier: number;
  /** Game minutes to enter one cell that has no road. */
  gameMinutesPerCell: number;
  residents: readonly ResidentDefinition[];
  cityId: string;
  resourceCatalog: readonly ResourceDefinition[];
  storageCatalog: readonly StorageFacilityDefinition[];
  initialStorage: readonly InitialStorageStock[];
};

export type TimeState = {
  day: number;
  minuteOfDay: number;
  paused: boolean;
  speed: number;
  accumulatorUnits: bigint;
  accumulatorFraction: number;
};

export type GameState = {
  playId: string;
  stageId: string;
  stage: StageDefinition;
  time: TimeState;
  world: WorldState;
  construction: ConstructionState;
  residents: readonly Resident[];
  economy: EconomyState;
};

export type CommandFailure =
  'invalid-speed' | 'unsupported-speed' | PlacementRejection | MovementRejection | EconomyRejection;

export type CommandResult =
  { ok: true; state: GameState } | { ok: false; state: GameState; reason: CommandFailure };

export type AdvanceResult =
  | { ok: true; state: GameState; boundaries: readonly TimeBoundary[] }
  | { ok: false; state: GameState; boundaries: readonly []; reason: 'invalid-delta' };

export type TimeView = {
  day: number;
  minuteOfDay: number;
  hour: number;
  minute: number;
  label: string;
  paused: boolean;
  speed: number;
  speeds: readonly number[];
};
