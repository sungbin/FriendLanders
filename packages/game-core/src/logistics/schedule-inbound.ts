import { newLaborAllowed } from '../behavior/policy';

import { freeToAssign } from '../life/query';
import type { GameState } from '../time/types';
import { inboundAssignmentBlocked } from './inbound-priority';
import { assignHaulResident, reservationFor } from './inbound-queue';

/** Gives free workers to the earliest inbound waits that can use a slot. */
export function assignInboundWorkers(state: GameState): GameState {
  const ordered = [...state.economy.inboundWaits].sort(
    (left, right) => left.waitingSequence - right.waitingSequence,
  );
  let current = state;

  for (const wait of ordered) {
    if (current.economy.cityId !== wait.cityId) {
      continue;
    }

    if (
      current.economy.inboundReservations.some(
        (reservation) => reservation.haulTaskId === wait.haulTaskId,
      )
    ) {
      continue;
    }

    if (occupant(current, wait.haulTaskId) !== null) {
      continue;
    }

    if (!assignableHere(current, wait.haulTaskId)) {
      continue;
    }

    if (inboundAssignmentBlocked(current, wait.haulTaskId)) {
      continue;
    }

    const workerId = freeWorker(current);

    if (workerId === null) {
      continue;
    }

    current = assignHaulResident(current, wait.haulTaskId, workerId);
  }

  return staffReservedRecoveries(current);
}

/**
 * A rest release keeps the reservation and clears the walker.
 * The same haul is staffed again on the next work evaluation.
 */
function staffReservedRecoveries(state: GameState): GameState {
  let current = state;

  for (const haul of state.logistics.recoveryHauls) {
    if (haul.residentId !== null || haul.phase === 'to-storage') {
      continue;
    }

    const latest = current.logistics.recoveryHauls.find((item) => item.id === haul.id);

    if (
      latest === undefined ||
      latest.residentId !== null ||
      reservationFor(current, latest.id) === undefined
    ) {
      continue;
    }

    const goods = current.economy.recoveries.find((item) => item.id === latest.recoveryId);

    if (goods === undefined || goods.quantity <= 0) {
      continue;
    }

    const workerId = freeWorker(current);

    if (workerId === null) {
      continue;
    }

    current = assignHaulResident(current, latest.id, workerId);
  }

  return current;
}

function assignableHere(state: GameState, haulTaskId: string): boolean {
  return (
    state.forestry.tasks.some((task) => task.id === haulTaskId) ||
    state.logistics.recoveryHauls.some((haul) => haul.id === haulTaskId)
  );
}

function occupant(state: GameState, haulTaskId: string): string | null {
  return (
    state.logistics.hauls.find((haul) => haul.id === haulTaskId)?.residentId ??
    state.logistics.activities.find((activity) => activity.id === haulTaskId)?.residentId ??
    state.logistics.recoveryHauls.find((haul) => haul.id === haulTaskId)?.residentId ??
    state.forestry.tasks.find((task) => task.id === haulTaskId)?.residentId ??
    state.production.tasks.find((task) => task.id === haulTaskId)?.residentId ??
    state.agriculture.tasks.find((task) => task.haulTaskId === haulTaskId)?.residentId ??
    null
  );
}

function freeWorker(state: GameState): string | null {
  const ids = state.residents
    .map((resident) => resident.id)
    .filter((id) => workerFree(state, id))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));

  return ids[0] ?? null;
}

function workerFree(state: GameState, residentId: string): boolean {
  const resident = state.residents.find((item) => item.id === residentId);

  if (
    resident === undefined ||
    !freeToAssign(state, resident) ||
    !newLaborAllowed(state, residentId)
  ) {
    return false;
  }

  if (
    state.uniformReturns?.some((r) => r.id === residentId) ||
    state.labor.facilities.some((facility) => facility.generalAssignedIds.includes(residentId))
  ) {
    return false;
  }

  if (state.food.tasks.some((task) => task.residentId === residentId)) {
    return false;
  }

  if (
    state.production.tasks.some((task) => task.residentId === residentId) ||
    state.production.carries.some((carry) => carry.residentId === residentId)
  ) {
    return false;
  }

  if (
    state.agriculture.tasks.some((task) => task.residentId === residentId) ||
    state.agriculture.carries.some((carry) => carry.residentId === residentId)
  ) {
    return false;
  }

  if (
    state.forestry.tasks.some((task) => task.residentId === residentId) ||
    state.forestry.carries.some((carry) => carry.residentId === residentId)
  ) {
    return false;
  }

  if (
    state.logistics.activities.some((activity) => activity.residentId === residentId) ||
    state.logistics.carries.some((carry) => carry.residentId === residentId) ||
    state.logistics.recoveryHauls.some((haul) => haul.residentId === residentId)
  ) {
    return false;
  }

  return (
    !state.constructionProgress.carries.some((carry) => carry.residentId === residentId) &&
    !state.constructionProgress.tasks.some((task) => task.residentId === residentId)
  );
}
