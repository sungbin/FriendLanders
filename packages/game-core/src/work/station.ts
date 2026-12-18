import { newLaborAllowed } from '../behavior/policy';
import { unitsPerTick } from '../time/scale';
import { holdsWork, isCarrying } from '../life/query';
import type { ActiveWorkUnit } from '../behavior/state';
import type { GameState } from '../time/types';
import { isTransportKind } from './transport';

/** Job progress the legacy clock still advances. The unit only fences Decision. */
export const STATION_KINDS = [
  'wu-03',
  'wu-04',
  'wu-06',
  'wu-08',
  'wu-09',
  'wu-10',
  'wu-11',
  'wu-12',
] as const;

export type StationKind = (typeof STATION_KINDS)[number];

export type StationClaim = {
  kind: StationKind;
  residentId: string;
  jobId: string;
  targetId: string;
  phase: string;
  timer?: { units: bigint; fraction: number };
};

export function isStationKind(kind: string): kind is StationKind {
  return (STATION_KINDS as readonly string[]).includes(kind);
}

/** Records the unit without taking the resident away from the legacy clock. */
export function trackUnit(state: GameState, claim: StationClaim): GameState {
  const previous = state.behavior;
  const units = previous?.activeUnits ?? [];
  const current = units.find(
    (unit) => unit.residentId === claim.residentId && unit.commitState === 'pending',
  );

  if (current !== undefined && isTransportKind(current.kind)) {
    return state;
  }

  const unit = stationUnit(claim);
  const nextUnits =
    current === undefined
      ? [...units, unit]
      : units.map((item) => (item.residentId === claim.residentId ? unit : item));

  return {
    ...state,
    behavior: {
      workUnitResidentIds: previous?.workUnitResidentIds ?? [],
      sessions: previous?.sessions ?? [],
      blockedKeys: previous?.blockedKeys ?? [],
      activeUnits: nextUnits,
    },
  };
}

export function untrackUnit(state: GameState, residentId: string, kind: StationKind): GameState {
  const previous = state.behavior;

  if (previous === undefined) {
    return state;
  }

  const activeUnits = previous.activeUnits.filter(
    (unit) => unit.residentId !== residentId || unit.kind !== kind,
  );

  if (activeUnits.length === previous.activeUnits.length) {
    return state;
  }

  return { ...state, behavior: { ...previous, activeUnits } };
}

export function untrackTarget(state: GameState, kind: StationKind, targetId: string): GameState {
  const previous = state.behavior;

  if (previous === undefined) {
    return state;
  }

  const activeUnits = previous.activeUnits.filter(
    (unit) => unit.kind !== kind || unit.targetId !== targetId,
  );

  if (activeUnits.length === previous.activeUnits.length) {
    return state;
  }

  return { ...state, behavior: { ...previous, activeUnits } };
}

/** Drops every unit a dead resident still held. */
export function clearResidentWork(state: GameState, residentId: string): GameState {
  const previous = state.behavior;

  if (previous === undefined) {
    return state;
  }

  return {
    ...state,
    behavior: {
      ...previous,
      activeUnits: previous.activeUnits.filter((unit) => unit.residentId !== residentId),
      workUnitResidentIds: previous.workUnitResidentIds.filter((id) => id !== residentId),
    },
  };
}

function stationUnit(claim: StationClaim): ActiveWorkUnit {
  return {
    id: `station:${claim.kind}:${claim.residentId}`,
    kind: claim.kind,
    phase: claim.phase,
    residentId: claim.residentId,
    jobId: claim.jobId,
    targetId: claim.targetId,
    reservationIds: [],
    unitAmount: 1,
    remainingUnits: claim.timer?.units ?? 0n,
    remainingFraction: claim.timer?.fraction ?? 0,
    commitState: 'pending',
    appliedTransitions: [],
  };
}

// Keep facility progress durable. A resident owns only the next half-minute
// (or the final remainder), so meals and reassignment can occur between units.
export function stationOwner(state: GameState, kind: 'wu-06' | 'wu-08', targetId: string) {
  return state.behavior?.activeUnits.find(
    (u) => u.kind === kind && u.targetId === targetId && u.commitState === 'pending',
  );
}
export function mayOpenStation(state: GameState, id: string) {
  return !holdsWork(state, id) && !isCarrying(state, id) && newLaborAllowed(state, id);
}
export function syncStation(
  state: GameState,
  claim: StationClaim,
  work: { remainingUnits: bigint; remainingFraction: number },
  elapsedUnits: bigint,
  elapsedFraction: number,
) {
  const previous = state.behavior?.activeUnits.find(
    (u) => u.kind === claim.kind && u.targetId === claim.targetId,
  );
  const quantum = unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay) / 2n || 1n;
  const fraction = work.remainingFraction;
  const remainder = work.remainingUnits % quantum;
  const timer = { units: remainder === 0n && fraction === 0 ? quantum : remainder, fraction };
  if (
    previous &&
    (elapsedUnits > previous.remainingUnits ||
      (elapsedUnits === previous.remainingUnits && elapsedFraction >= previous.remainingFraction))
  ) {
    return untrackTarget(state, claim.kind, claim.targetId);
  }
  return trackUnit(
    previous && previous.residentId !== claim.residentId
      ? untrackTarget(state, claim.kind, claim.targetId)
      : state,
    { ...claim, timer },
  );
}
