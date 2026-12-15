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
};

export type CommandFailure = 'invalid-speed' | 'unsupported-speed';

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
