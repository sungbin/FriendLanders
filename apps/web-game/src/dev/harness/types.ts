import type { GameState } from 'game-core';

export type AssertionKind =
  'INITIAL' | 'EVENTUAL' | 'ALWAYS' | 'TRANSITION' | 'SEQUENCE' | 'NEVER' | 'FINAL';

export type AssertionStatus =
  'PENDING' | 'MONITORING' | 'PASS' | 'FAIL' | 'TIMEOUT' | 'BLOCKED' | 'UNOBSERVABLE';

export type RunStatus =
  'RUNNING' | 'WAITING' | 'PASS' | 'FAIL' | 'TIMEOUT' | 'BLOCKED' | 'UNOBSERVABLE';

export type ClockView = {
  day: number;
  minuteOfDay: number;
  absolute: number;
  paused: boolean;
  phase: 'work' | 'rest' | 'sleep';
};

export type ResidentView = {
  id: string;
  sex: 'male' | 'female';
  bornAtMinute: number;
  age: number;
  stage: 'child' | 'adult' | 'elderly';
  homeFacilityId: string | null;
  x: number;
  y: number;
  status: 'idle' | 'moving';
  homeApproachX: number | null;
  homeApproachY: number | null;
  activity:
    'indoor-sleep' | 'outdoor-sleep' | 'returning' | 'wandering' | 'working' | 'eating' | 'idle';
  pose: 'hidden' | 'walk' | 'idle' | 'outdoor-sleep';
  destinationX: number | null;
  destinationY: number | null;
  hungry: boolean;
};

export type HaulView = {
  id: string;
  resourceId: string;
  quantity: number;
  acquired: boolean;
  residentId: string | null;
  phase: string | null;
  sourceX: number | null;
  sourceY: number | null;
  approachX: number | null;
  approachY: number | null;
};

export type ReservationView = {
  reservationId: string;
  haulTaskId: string;
  resourceId: string;
  quantity: number;
  facilityId: string;
  slotId: string;
};

export type WaitView = {
  haulTaskId: string;
  resourceId: string;
  quantity: number;
  waitingSequence: number;
};

export type StockView = {
  facilityId: string;
  slotId: string;
  resourceId: string | null;
  quantity: number;
};

export type CarryView = {
  residentId: string;
  resourceId: string;
  quantity: number;
};

export type DeathView = {
  residentId: string;
  cause: 'starvation' | 'aging';
};

export type AssignmentView = {
  facilityId: string;
  residentId: string;
};

/** Plain copy of one completed command or advance boundary. */
export type SourceView = {
  id: string;
  x: number;
  y: number;
  resourceId: string;
  quantity: number;
};

export type Observation = {
  clock: ClockView;
  residents: ResidentView[];
  sources: SourceView[];
  hauls: HaulView[];
  reservations: ReservationView[];
  waits: WaitView[];
  stocks: StockView[];
  carries: CarryView[];
  deaths: DeathView[];
  assignments: AssignmentView[];
  violationIds: string[];
  /**
   * Mesh counts. Null means the renderer was not asked.
   * Do not fill this from Core sleep.
   */
  presentation: {
    rendered: number;
    pickable: number;
    animations: { id: string; clip: string }[];
  } | null;
};

/**
 * Changes that were visible together at one boundary.
 * The arrays are a set. Their order is not a timeline.
 */
export type Boundary = {
  clock: ClockView;
  haulIdsAdded: string[];
  haulIdsRemoved: string[];
  haulIdsAcquired: string[];
  reservationsAdded: ReservationView[];
  reservationsRemoved: ReservationView[];
  waitsAdded: WaitView[];
  waitsRemoved: WaitView[];
  carriesAdded: CarryView[];
  carriesRemoved: CarryView[];
  stockDeltas: {
    facilityId: string;
    slotId: string;
    resourceId: string | null;
    before: number;
    after: number;
  }[];
  residentMoves: {
    id: string;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    fromStatus: string;
    toStatus: string;
  }[];
  deathsAdded: DeathView[];
  residentIdsAdded: string[];
  assignmentsAdded: AssignmentView[];
  assignmentsRemoved: AssignmentView[];
  stageChanges: { id: string; from: string; to: string }[];
};

export type ScenarioContext = {
  targetHaulId: string | null;
  targetReservationId: string | null;
  targetResidentId: string | null;
  bornResidentId: string | null;
  housedResidentId: string | null;
  waitHaulIds: string[];
  earlyRelease: boolean;
};

export type Verdict = {
  outcome: 'pending' | 'monitoring' | 'pass' | 'fail' | 'timeout' | 'unobservable' | 'blocked';
  expected: string;
  actual: string;
  reason: string;
  entityIds: string[];
};

export type SampleInput = {
  observation: Observation;
  previous: Observation | null;
  boundary: Boundary | null;
  history: readonly Boundary[];
  context: ScenarioContext;
  /** Game minutes since this check opened. Null while it is still waiting. */
  elapsedOpenMinutes: number | null;
};

export type SequenceStep = {
  id: string;
  seen: (input: SampleInput) => boolean;
};

export type Assertion = {
  id: string;
  name: string;
  testCases: readonly string[];
  requirements: readonly string[];
  purpose: string;
  kind: AssertionKind;
  required: boolean;
  expected: string;
  timeoutGameMinutes?: number;
  userAction?: {
    instruction: string;
    seen: (input: SampleInput) => boolean;
  };
  after?: readonly string[];
  judge?: (input: SampleInput) => Verdict;
  violated?: (input: SampleInput) => Verdict | null;
  /** Closes this ALWAYS or NEVER when its own period has happened. */
  watchDone?: (input: SampleInput) => boolean;
  sequence?: readonly SequenceStep[];
  transition?: {
    from: (input: SampleInput) => boolean;
    to: (input: SampleInput) => boolean;
  };
};

export type AssertionResult = {
  id: string;
  name: string;
  testCases: readonly string[];
  requirements: readonly string[];
  kind: AssertionKind;
  required: boolean;
  status: AssertionStatus;
  expected: string;
  actual: string;
  reason: string;
  entityIds: string[];
  startedClock: ClockView | null;
  closedClock: ClockView | null;
  observedClock: ClockView | null;
};

export type ScenarioSeed = {
  id: string;
  version: number;
  name: string;
  description: string;
  requirements: readonly string[];
  testCases: readonly string[];
  randomSeed: number;
  timeoutGameMinutes: number;
  userWaitGameMinutes: number;
  instructions: readonly string[];
  createStage: () => GameState['stage'];
  setup?: (state: GameState) => GameState;
  bind: (
    context: ScenarioContext,
    observation: Observation,
    boundary: Boundary | null,
  ) => ScenarioContext;
  completion: {
    description: string;
    met: (observation: Observation, context: ScenarioContext) => boolean;
  };
  assertions: readonly Assertion[];
};

export function emptyContext(): ScenarioContext {
  return {
    targetHaulId: null,
    targetReservationId: null,
    targetResidentId: null,
    bornResidentId: null,
    housedResidentId: null,
    waitHaulIds: [],
    earlyRelease: false,
  };
}
