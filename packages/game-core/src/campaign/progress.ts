import type {
  CampaignAttempt,
  CampaignDefinition,
  CampaignGoalDefinition,
  CampaignGoalView,
  CampaignView,
  GameState,
} from '../time/types';

const EMPTY_ATTEMPT: CampaignAttempt = {
  completedKinds: {},
  grilledFish: 0,
  starvationDeaths: 0,
  status: 'playing',
  failReason: null,
};

function definitionOf(state: GameState): CampaignDefinition | undefined {
  return state.stage.campaign;
}

function attemptOf(state: GameState): CampaignAttempt {
  return state.campaign ?? EMPTY_ATTEMPT;
}

function standingCount(state: GameState, facilityKind: string): number {
  return state.construction.facilities.filter((facility) => facility.kind === facilityKind).length;
}

function goalTarget(goal: CampaignGoalDefinition): number {
  if (goal.kind === 'no-starvation') return 0;
  return goal.count ?? 1;
}

function goalCurrent(state: GameState, goal: CampaignGoalDefinition): number {
  const attempt = attemptOf(state);
  if (goal.kind === 'facility-complete') {
    const kind = goal.facilityKind ?? '';
    return Math.max(attempt.completedKinds[kind] ?? 0, standingCount(state, kind));
  }
  if (goal.kind === 'grill-fish') return attempt.grilledFish;
  return attempt.starvationDeaths;
}

function otherRequiredDone(state: GameState, definition: CampaignDefinition): boolean {
  return definition.required
    .filter((goal) => goal.kind !== 'no-starvation')
    .every((goal) => goalMet(state, goal));
}

function goalMet(state: GameState, goal: CampaignGoalDefinition): boolean {
  if (goal.kind === 'no-starvation') return attemptOf(state).starvationDeaths === 0;
  return goalCurrent(state, goal) >= goalTarget(goal);
}

function goalView(
  state: GameState,
  goal: CampaignGoalDefinition,
  definition: CampaignDefinition,
): CampaignGoalView {
  const attempt = attemptOf(state);
  const target = goalTarget(goal);
  const current =
    goal.kind === 'no-starvation' ? attempt.starvationDeaths : goalCurrent(state, goal);
  const failed = goal.kind === 'no-starvation' && attempt.starvationDeaths > 0;
  const othersDone = otherRequiredDone(state, definition);
  let done = false;
  let viewState: CampaignGoalView['state'] = 'pending';

  if (goal.kind === 'no-starvation') {
    if (failed && attempt.status !== 'cleared') {
      viewState = 'failed';
    } else if (attempt.status === 'cleared' || (othersDone && attempt.starvationDeaths === 0)) {
      done = attempt.status === 'cleared' || othersDone;
      viewState = done ? 'done' : 'holding';
    } else {
      viewState = 'holding';
    }
  } else if (current >= target) {
    done = true;
    viewState = 'done';
  }

  const progress =
    goal.kind === 'no-starvation'
      ? failed && attempt.status !== 'cleared'
        ? 0
        : 1
      : target <= 0
        ? 0
        : Math.min(1, current / target);

  return {
    id: goal.id,
    title: goal.title,
    kind: goal.kind,
    current: goal.kind === 'no-starvation' ? (failed ? attempt.starvationDeaths : 0) : current,
    target: goal.kind === 'no-starvation' ? 0 : target,
    done,
    state: viewState,
    progress,
  };
}

function withAttempt(state: GameState, attempt: CampaignAttempt): GameState {
  return { ...state, campaign: attempt };
}

function rememberStanding(state: GameState, attempt: CampaignAttempt): CampaignAttempt {
  const completedKinds = { ...attempt.completedKinds };
  for (const facility of state.construction.facilities) {
    completedKinds[facility.kind] = Math.max(
      completedKinds[facility.kind] ?? 0,
      standingCount(state, facility.kind),
    );
  }
  return { ...attempt, completedKinds };
}

export function emptyCampaignAttempt(): CampaignAttempt {
  return { ...EMPTY_ATTEMPT, completedKinds: {} };
}

export function recordFacilityComplete(state: GameState, facilityKind: string): GameState {
  if (definitionOf(state) === undefined || facilityKind === 'road') return state;
  const attempt = attemptOf(state);
  const standing = standingCount(state, facilityKind);
  const historical = (attempt.completedKinds[facilityKind] ?? 0) + 1;
  return withAttempt(state, {
    ...attempt,
    completedKinds: {
      ...attempt.completedKinds,
      [facilityKind]: Math.max(historical, standing),
    },
  });
}

export function recordGrillFish(state: GameState): GameState {
  if (definitionOf(state) === undefined) return state;
  const attempt = attemptOf(state);
  if (attempt.status === 'failed') return state;
  return withAttempt(state, { ...attempt, grilledFish: attempt.grilledFish + 1 });
}

export function recordStarvation(state: GameState): GameState {
  if (definitionOf(state) === undefined) return state;
  const attempt = attemptOf(state);
  if (attempt.status !== 'playing') return state;
  return withAttempt(state, { ...attempt, starvationDeaths: attempt.starvationDeaths + 1 });
}

/**
 * Tick-level clear and fail. Starvation wins over a same-tick last grill.
 * A cleared or failed attempt keeps that first result.
 */
export function settleCampaign(state: GameState): GameState {
  const definition = definitionOf(state);
  if (definition === undefined) return state;

  let attempt = rememberStanding(state, attemptOf(state));
  if (attempt.status !== 'playing') {
    return withAttempt(state, attempt);
  }

  if (
    definition.required.some((goal) => goal.kind === 'no-starvation') &&
    attempt.starvationDeaths > 0
  ) {
    attempt = {
      ...attempt,
      status: 'failed',
      failReason: '주민이 굶주림으로 사망했습니다.',
    };
    return withAttempt(state, attempt);
  }

  if (definition.required.length === 0) {
    return withAttempt(state, attempt);
  }

  const judged = withAttempt(state, attempt);
  if (definition.required.every((goal) => goalMet(judged, goal))) {
    attempt = { ...attempt, status: 'cleared', failReason: null };
  }

  return withAttempt(state, attempt);
}

export function queryCampaign(state: GameState): CampaignView {
  const definition = definitionOf(state);
  if (definition === undefined) {
    return {
      active: false,
      stageId: state.stageId,
      title: '',
      summary: '',
      status: 'playing',
      failReason: null,
      required: [],
      optional: [],
      requiredDone: 0,
      requiredTotal: 0,
      nextStageId: null,
    };
  }

  const judged = withAttempt(state, rememberStanding(state, attemptOf(state)));
  const attempt = attemptOf(judged);
  const required = definition.required.map((goal) => goalView(judged, goal, definition));
  const optional = definition.optional.map((goal) => goalView(judged, goal, definition));

  return {
    active: true,
    stageId: state.stageId,
    title: definition.title,
    summary: definition.summary,
    status: attempt.status,
    failReason: attempt.failReason,
    required,
    optional,
    requiredDone: required.filter((goal) => goal.done).length,
    requiredTotal: required.length,
    nextStageId: definition.nextStageId,
  };
}

export function copyCampaignDefinition(definition: CampaignDefinition): CampaignDefinition {
  const copyGoal = (goal: CampaignGoalDefinition): CampaignGoalDefinition => ({
    id: goal.id,
    kind: goal.kind,
    title: goal.title,
    ...(goal.facilityKind === undefined ? {} : { facilityKind: goal.facilityKind }),
    ...(goal.count === undefined ? {} : { count: goal.count }),
  });

  return {
    title: definition.title,
    summary: definition.summary,
    nextStageId: definition.nextStageId,
    required: Object.freeze(definition.required.map((goal) => Object.freeze(copyGoal(goal)))),
    optional: Object.freeze(definition.optional.map((goal) => Object.freeze(copyGoal(goal)))),
  };
}
