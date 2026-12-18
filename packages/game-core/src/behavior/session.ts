import { hasActiveUnit } from '../behavior/ownership';
import { stopAt } from '../resident/move';
import { isCarrying, holdsWork } from '../life/query';
import { dayPhase } from '../labor/schedule';
import type { WorkSession } from './state';
import type { GameState } from '../time/types';

/** Desired assignment stays on labor seats. This derives the actual work session. */
export function deriveSessions(state: GameState): readonly WorkSession[] {
  const ids = new Set<string>();

  for (const facility of state.labor.facilities) {
    for (const residentId of facility.generalAssignedIds) {
      ids.add(residentId);
    }
  }

  for (const t of state.commutes ?? []) ids.add(t.id);
  for (const returning of state.uniformReturns ?? []) {
    ids.add(returning.id);
  }

  const sessions: WorkSession[] = [];

  for (const residentId of [...ids].sort()) {
    const trip = state.commutes?.find((t) => t.id === residentId);
    if (trip) {
      sessions.push({ residentId, facilityId: trip.facilityId, phase: 'commuting' });
      continue;
    }
    const returning = state.uniformReturns?.find((item) => item.id === residentId);

    if (returning !== undefined) {
      sessions.push({
        residentId,
        facilityId: returning.facilityId,
        phase: 'clocking-out',
      });
      continue;
    }

    const assigned = state.labor.facilities.find((facility) =>
      facility.generalAssignedIds.includes(residentId),
    );

    if (assigned === undefined) {
      continue;
    }

    const visit = state.workplaceVisits?.find(
      (item) => item.id === residentId && item.facilityId === assigned.facilityId,
    );

    if (state.workplaceVisits === undefined) {
      sessions.push({ residentId, facilityId: assigned.facilityId, phase: 'on-duty' });
      continue;
    }

    if (visit === undefined) {
      if (dayPhase(state.stage, state.time.minuteOfDay) === 'work') {
        sessions.push({ residentId, facilityId: assigned.facilityId, phase: 'commuting' });
      }

      continue;
    }

    if (!visit.ready) {
      sessions.push({ residentId, facilityId: assigned.facilityId, phase: 'commuting' });
      continue;
    }

    const phase =
      dayPhase(state.stage, state.time.minuteOfDay) !== 'work' && !residentIsBusy(state, residentId)
        ? 'clocking-out'
        : 'on-duty';
    sessions.push({ residentId, facilityId: assigned.facilityId, phase });
  }

  return sessions;
}

/** After the shift, an on-duty resident with no open unit returns the uniform. The seat stays. */
export function queueShiftClockOut(state: GameState): GameState {
  if (!state.workplaceVisits) {
    return state;
  }

  const returns = [...(state.uniformReturns ?? [])];
  let changed = false;

  for (const visit of state.workplaceVisits) {
    if (!visit.ready || returns.some((item) => item.id === visit.id)) {
      continue;
    }

    const assigned = state.labor.facilities.find(
      (facility) =>
        facility.facilityId === visit.facilityId && facility.generalAssignedIds.includes(visit.id),
    );

    if (
      (assigned && dayPhase(state.stage, state.time.minuteOfDay) === 'work') ||
      residentIsBusy(state, visit.id)
    ) {
      continue;
    }

    returns.push({ id: visit.id, facilityId: visit.facilityId });
    changed = true;
  }

  if (!changed) {
    return state;
  }

  return {
    ...state,
    uniformReturns: returns,
    workplaceVisits: state.workplaceVisits?.filter(
      (visit) =>
        !returns.some((item) => item.id === visit.id && item.facilityId === visit.facilityId),
    ),
    residents: state.residents.map((resident) =>
      returns.some((item) => item.id === resident.id) && resident.status === 'moving'
        ? stopAt(resident, resident.cell.x, resident.cell.y)
        : resident,
    ),
  };
}

function residentIsBusy(state: GameState, residentId: string): boolean {
  return (
    state.food.tasks.some((t) => t.residentId === residentId) ||
    hasActiveUnit(state, residentId) ||
    holdsWork(state, residentId) ||
    isCarrying(state, residentId)
  );
}

export function stampSessions(state: GameState): GameState {
  const sessions = deriveSessions(state);
  const previous = state.behavior;

  if (previous === undefined && sessions.length === 0) {
    return state;
  }

  if (previous !== undefined && sameSessions(previous.sessions, sessions)) {
    return state;
  }

  return {
    ...state,
    behavior: {
      workUnitResidentIds: previous?.workUnitResidentIds ?? [],
      activeUnits: previous?.activeUnits ?? [],
      blockedKeys: previous?.blockedKeys ?? [],
      sessions,
    },
  };
}

function sameSessions(left: readonly WorkSession[], right: readonly WorkSession[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((item, index) => {
    const other = right[index];
    return (
      other !== undefined &&
      item.residentId === other.residentId &&
      item.facilityId === other.facilityId &&
      item.phase === other.phase
    );
  });
}
