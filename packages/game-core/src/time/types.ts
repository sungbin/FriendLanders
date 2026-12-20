import type {
  ConstructionProgress,
  ConstructionRequirement,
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
import type {
  LaborDefinition,
  LaborEligibilityRecord,
  LaborRejection,
  LaborState,
} from '../labor/types';
import type {
  GatheringDefinition,
  InitialGatherSource,
  LogisticsRejection,
  LogisticsState,
} from '../logistics/types';
import type { AgricultureRejection, AgricultureState, CropDefinition } from '../agriculture/types';
import type { ForestryRejection, ForestryState, TreeDefinition } from '../forestry/types';
import type { NurseryState } from '../nursery/progress';
import type {
  FoodDefinition,
  FoodState,
  InitialFoodState,
  InitialOutputStock,
} from '../food/types';
import type { ProductionDefinition, ProductionProgress } from '../production/types';
import type { HousingDefinition } from '../housing/types';
import type { HappinessSettings, HealthState } from '../wellbeing/types';
import type { BehaviorState } from '../behavior/state';
import type { LifeState } from '../life/types';
import type { MovementRejection, Resident, ResidentDefinition } from '../resident/types';
import type { GridCoord, WorldDefinition, WorldState } from '../world/types';

export type CampaignGoalKind = 'facility-complete' | 'grill-fish' | 'no-starvation';

export type CampaignGoalDefinition = {
  id: string;
  kind: CampaignGoalKind;
  title: string;
  facilityKind?: string;
  count?: number;
};

/** Copied onto the stage so core can judge without reading game-content. */
export type CampaignDefinition = {
  title: string;
  summary: string;
  nextStageId: string | null;
  required: readonly CampaignGoalDefinition[];
  optional: readonly CampaignGoalDefinition[];
};

export type CampaignAttemptStatus = 'playing' | 'cleared' | 'failed';

export type CampaignAttempt = {
  completedKinds: Readonly<Record<string, number>>;
  grilledFish: number;
  starvationDeaths: number;
  status: CampaignAttemptStatus;
  failReason: string | null;
};

export type TimeBoundaryKind = 'work-start' | 'work-end' | '08:00' | '17:00' | '23:00' | '00:00';

export type TimeBoundary = {
  kind: TimeBoundaryKind;
  day: number;
  minuteOfDay: number;
};

export type StageDefinition = {
  workplaceEntry?: boolean;
  stageId: string;
  realSecondsPerDay: number;
  ticksPerDay: number;
  defaultSpeed?: number;
  displayReferences?: Readonly<Record<string, Readonly<Record<string, number>>>>;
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
  laborCatalog: readonly LaborDefinition[];
  initialLaborEligibility: readonly LaborEligibilityRecord[];
  gatheringCatalog: readonly GatheringDefinition[];
  initialSources: readonly InitialGatherSource[];
  constructionCatalog: readonly ConstructionRequirement[];
  productionCatalog: readonly ProductionDefinition[];
  foodCatalog: readonly FoodDefinition[];
  /** Units eaten in one successful intake. Zero disables meals. Provisional, not a product rule. */
  mealQuantity: number;
  initialFood: readonly InitialFoodState[];
  initialOutputBuffer: readonly InitialOutputStock[];
  initialDay: number;
  initialMinuteOfDay: number;
  /**
   * Approved day schedule in minutes from midnight.
   * Work is the half-open interval from start to end.
   * Sleep may cross midnight when start is later than end.
   */
  daylight?: Readonly<{ start: number; end: number }>;
  workStartMinute: number;
  workEndMinute: number;
  sleepStartMinute: number;
  sleepEndMinute: number;
  /** Playback rate while the clock is inside the sleep period. Omitted values keep 4. */
  sleepPlaybackRate?: number;
  /** Completed housing kinds and how many residents each can hold. */
  housingCatalog: readonly HousingDefinition[];
  /** Reproducible choice among houses with room. Not a distribution rule. */
  housingSeed: number;
  /**
   * Age bounds in game minutes. Omitted births at minute 0 stay adult
   * until `elderlyAtMinute`. These are stage settings, not a product lifespan.
   */
  adultAtMinute: number;
  elderlyAtMinute: number;
  /** Reproducible birth and aging rolls. Not a distribution rule. */
  populationSeed: number;
  /** Daily birth chance before the adult sex ratio. Zero disables birth. */
  birthChancePerDay: number;
  /** Daily aging death chance for an elderly resident. Zero disables it. */
  agingDeathChancePerDay: number;
  /** Cap on births at one judgment. A scene value, not a product limit. */
  maxBirthsPerJudgment: number;
  cropCatalog: readonly CropDefinition[];
  /**
   * Game minutes a farmer stands to till one plot.
   * Omitted or zero finishes tilling on arrival.
   */
  fieldTillGameMinutes?: number;
  /** Game minutes a farmer stands to sow one plot after tilling. */
  fieldSowGameMinutes?: number;
  treeCatalog: readonly TreeDefinition[];
  /**
   * Provisional life tuning. These are not product balance.
   * Omitted values use the defaults in `lifeSettings`.
   */
  lifeSeed?: number;
  /** 0–1000. Share of housed residents who may go home at 17:00. */
  lifeEarlyReturnPermille?: number;
  /** Chebyshev radius of an autonomous destination. */
  lifeWanderRadius?: number;
  /** Game minutes to stand after a wander arrival. */
  lifeWanderWaitMinutes?: number;
  /** Game minutes before another food search after a miss. The food supply mark still applies. */
  lifeFoodResearchMinutes?: number;
  /** Present only for campaign plays. Empty required goals never auto-clear. */
  campaign?: CampaignDefinition;
  /** Happiness, health, and birth-multiplier tuning. Omitted values use core defaults. */
  happiness?: HappinessSettings;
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
  campfires?: readonly import('../life/campfire').Campfire[];
  /** Omitted until a session or work unit exists. */
  behavior?: BehaviorState;
  commutes?: readonly { id: string; facilityId: string }[];
  uniformReturns?: readonly { id: string; facilityId: string }[];
  workplaceVisits?: readonly {
    id: string;
    facilityId: string;
    entered: number;
    door: GridCoord;
    inside: GridCoord;
    ready: boolean;
  }[];
  playId: string;
  stageId: string;
  stage: StageDefinition;
  time: TimeState;
  world: WorldState;
  construction: ConstructionState;
  residents: readonly Resident[];
  economy: EconomyState;
  labor: LaborState;
  logistics: LogisticsState;
  constructionProgress: ConstructionProgress;
  production: ProductionProgress;
  food: FoodState;
  agriculture: AgricultureState;
  forestry: ForestryState;
  /** Pots and seedlings. Absent until a pot is placed. Seedlings are not warehouse stock. */
  nursery?: NurseryState;
  /** Next serial for a resident born during play. */
  nextResidentSerial: number;
  life: LifeState;
  campaign?: CampaignAttempt;
  /** Per-resident health. Older saves omit this and queries treat missing values as 100. */
  health?: HealthState;
};

export type CommandFailure =
  | 'invalid-speed'
  | 'unsupported-speed'
  | PlacementRejection
  | MovementRejection
  | EconomyRejection
  | LaborRejection
  | LogisticsRejection
  | AgricultureRejection
  | ForestryRejection;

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

export type CampaignGoalState = 'pending' | 'done' | 'holding' | 'failed';

export type CampaignGoalView = {
  id: string;
  title: string;
  kind: CampaignGoalKind;
  current: number;
  target: number;
  done: boolean;
  state: CampaignGoalState;
  progress: number;
};

export type CampaignView = {
  active: boolean;
  stageId: string;
  title: string;
  summary: string;
  status: CampaignAttemptStatus;
  failReason: string | null;
  required: readonly CampaignGoalView[];
  optional: readonly CampaignGoalView[];
  requiredDone: number;
  requiredTotal: number;
  nextStageId: string | null;
};
