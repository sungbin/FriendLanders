import { blockStillApplies } from './fingerprint';
import { recordCandidateQuery, recordDecision } from './metrics';
import { canStartNewUnit } from './schedule';
import type { LifeDecision, WorkCandidate } from './types';
import { workProviders } from '../work/registry';
import { dayPhase } from '../labor/schedule';
import { absoluteGameMinute, edibleSupply } from '../food/sources';
import type { GameState } from '../time/types';

const MINUTE_0800 = 8 * 60;
const MINUTE_2300 = 23 * 60;

/**
 * Common life priority only. Job, recipe, plot, and tree choice stay in providers.
 * Candidate lookup does not change game state.
 */
export function decide(state: GameState, residentId: string, queryCandidates = true): LifeDecision {
  recordDecision();
  const resident = state.residents.find((item) => item.id === residentId);

  if (
    resident === undefined ||
    state.food.deceased.some((item) => item.residentId === residentId)
  ) {
    return { choice: 'invalid', candidate: null };
  }

  const phase = dayPhase(state.stage, state.time.minuteOfDay);
  const life = state.life.residents.find((item) => item.residentId === residentId);

  if (phase === 'sleep' && (life?.kind === 'indoor-sleep' || life?.kind === 'outdoor-sleep')) {
    return { choice: 'sleep-hold', candidate: null };
  }

  if (phase === 'sleep') {
    return { choice: 'night-return', candidate: null };
  }

  if (state.food.tasks.some((t) => t.residentId === residentId))
    return { choice: 'meal', candidate: null };
  if (state.uniformReturns?.some((t) => t.id === residentId))
    return { choice: 'clock-out', candidate: null };
  if (state.commutes?.some((t) => t.id === residentId))
    return { choice: 'commute', candidate: null };
  const hungry = state.food.residents.find((item) => item.residentId === residentId);
  const mealOpen = state.time.minuteOfDay >= MINUTE_0800 && state.time.minuteOfDay < MINUTE_2300;

  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);

  if (
    mealOpen &&
    hungry !== undefined &&
    now >= hungry.hungryAt &&
    (hungry.supplyMark === null || edibleSupply(state) > hungry.supplyMark) &&
    edibleSupply(state) > 0 &&
    !holdsCurrentUnit(state, residentId)
  ) {
    return { choice: 'meal', candidate: null };
  }

  const session = state.behavior?.sessions.find((item) => item.residentId === residentId);

  if (session?.phase === 'clocking-out' && !state.workplaceVisits) {
    return { choice: 'clock-out', candidate: null };
  }

  if (!canStartNewUnit(state)) {
    return { choice: 'wander', candidate: null };
  }

  if (
    state.workplaceVisits &&
    state.labor.facilities.some(
      (f) =>
        f.generalAssignedIds.includes(residentId) &&
        !state.workplaceVisits?.some(
          (v) => v.id === residentId && v.facilityId === f.facilityId && v.ready,
        ),
    )
  ) {
    return { choice: 'commute', candidate: null };
  }

  return { choice: 'work', candidate: queryCandidates ? pickCandidate(state, residentId) : null };
}

function pickCandidate(state: GameState, residentId: string): WorkCandidate | null {
  const blocked = state.behavior?.blockedKeys ?? [];
  const offered: WorkCandidate[] = [];

  for (const provider of workProviders()) {
    recordCandidateQuery();
    offered.push(...provider.candidates(state, residentId));
  }

  const open = offered.filter((candidate) => {
    if (!candidate.reachable) {
      return false;
    }

    return !blocked.some((token) =>
      blockStillApplies(state, token, `${residentId}:${candidate.kind}:${candidate.targetId}`),
    );
  });

  open.sort((left, right) => {
    if (left.priority !== right.priority) {
      return right.priority - left.priority;
    }

    if (left.jobId !== right.jobId) {
      return left.jobId < right.jobId ? -1 : 1;
    }

    return left.targetId < right.targetId ? -1 : left.targetId > right.targetId ? 1 : 0;
  });

  return open[0] ?? null;
}

function holdsCurrentUnit(state: GameState, residentId: string): boolean {
  if (
    state.behavior?.activeUnits.some(
      (unit) => unit.residentId === residentId && unit.commitState === 'pending',
    )
  ) {
    return true;
  }

  return (
    state.logistics.activities.some((activity) => activity.residentId === residentId) ||
    state.logistics.carries.some((carry) => carry.residentId === residentId) ||
    state.constructionProgress.tasks.some((task) => task.residentId === residentId) ||
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId) ||
    state.production.tasks.some((task) => task.residentId === residentId) ||
    state.production.carries.some((carry) => carry.residentId === residentId) ||
    state.agriculture.tasks.some((task) => task.residentId === residentId) ||
    state.forestry.tasks.some((task) => task.residentId === residentId) ||
    (state.nursery?.tasks.some((task) => task.residentId === residentId) ?? false) ||
    (state.nursery?.carries.some((carry) => carry.residentId === residentId) ?? false)
  );
}
