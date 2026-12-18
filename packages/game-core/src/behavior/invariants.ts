import { holdsWork, isCarrying } from '../life/query';
import type { GameState } from '../time/types';
import { isTransportKind } from '../work/transport';

/**
 * Work-unit overlap, dead residents, and exclusive targets.
 * Reservation and carry pairing stays in checkLogisticsInvariants, which already
 * walks logistics, recovery, forestry, agriculture, production, and construction.
 * Two legacy gather activities may still name one source until gather moves to work units.
 */
export function checkWorkInvariants(state: GameState): readonly string[] {
  const found: string[] = [];
  const pending = (state.behavior?.activeUnits ?? []).filter(
    (unit) => unit.commitState === 'pending',
  );
  const counts = new Map<string, number>();

  for (const unit of pending) {
    counts.set(unit.residentId, (counts.get(unit.residentId) ?? 0) + 1);
  }

  for (const [residentId, count] of counts) {
    if (count > 1) {
      found.push(`A resident holds ${count} pending units: ${residentId}`);
    }
  }

  for (const residentId of state.behavior?.workUnitResidentIds ?? []) {
    const owned = pending.some((unit) => unit.residentId === residentId);
    const legacy = holdsWork(state, residentId) || isCarrying(state, residentId);

    if (owned && legacy && !transportExplainsLegacy(state, residentId)) {
      found.push(`Legacy and a work unit both run for ${residentId}`);
    }
  }

  for (const residentId of state.food.deceased.map((item) => item.residentId)) {
    if (
      pending.some((unit) => unit.residentId === residentId) ||
      holdsWork(state, residentId) ||
      isCarrying(state, residentId)
    ) {
      found.push(`A dead resident still holds a unit: ${residentId}`);
    }
  }

  found.push(...exclusiveClashes(state));
  return found;
}

function transportExplainsLegacy(state: GameState, residentId: string): boolean {
  const unit = state.behavior?.activeUnits.find(
    (item) => item.residentId === residentId && item.commitState === 'pending',
  );

  if (unit === undefined || !isTransportKind(unit.kind)) {
    return false;
  }

  const construction =
    state.constructionProgress.tasks.some((task) => task.residentId === residentId) ||
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId);
  const production =
    state.production.tasks.some((task) => task.residentId === residentId) ||
    state.production.carries.some((carry) => carry.residentId === residentId);
  const recovery = state.logistics.recoveryHauls.some((haul) => haul.residentId === residentId);
  const gather =
    state.logistics.activities.some((activity) => activity.residentId === residentId) ||
    (state.logistics.carries.some((carry) => carry.residentId === residentId) && !recovery);
  const forestry =
    state.forestry.tasks.some((task) => task.residentId === residentId) ||
    state.forestry.carries.some((carry) => carry.residentId === residentId);
  const agriculture =
    state.agriculture.tasks.some((task) => task.residentId === residentId) ||
    state.agriculture.carries.some((carry) => carry.residentId === residentId);
  const marks = [construction, production, gather, recovery, forestry, agriculture].filter(Boolean);

  if (
    marks.length !== 1 ||
    state.nursery?.tasks.some((t) => t.residentId === residentId) ||
    state.nursery?.carries.some((t) => t.residentId === residentId)
  ) {
    return false;
  }

  const direction =
    state.production.carries.find((c) => c.residentId === residentId)?.direction ??
    state.production.tasks.find((t) => t.residentId === residentId)?.direction;
  if (unit.kind === 'wu-05') return construction && unit.jobId === 'construction';
  if (unit.kind === 'wu-07')
    return production && direction === 'input' && unit.jobId === 'production-input';
  if (recovery) {
    const haul = state.logistics.recoveryHauls.find((h) => h.residentId === residentId);
    return unit.targetId === haul?.id && unit.jobId === (haul?.transfer ? 'transfer' : 'recovery');
  }
  return (
    (gather && unit.jobId === 'gather') ||
    (forestry && unit.jobId === 'forestry') ||
    (agriculture && unit.jobId === 'agriculture') ||
    (production && direction === 'output' && unit.jobId === 'production-output')
  );
}

function exclusiveClashes(state: GameState): readonly string[] {
  const found: string[] = [];

  const claim = (key: string, owner: string, owners: Map<string, string>): void => {
    const previous = owners.get(key);

    if (previous !== undefined && previous !== owner) {
      found.push(`Exclusive target ${key} is held by ${previous} and ${owner}`);
      return;
    }

    owners.set(key, owner);
  };

  const plots = new Map<string, string>();

  for (const task of state.agriculture.tasks) {
    if (task.residentId === null) {
      continue;
    }

    claim(`plot:${task.plotId}`, task.residentId, plots);
  }

  const trees = new Map<string, string>();

  for (const task of state.forestry.tasks) {
    if (task.residentId === null || (task.purpose !== 'fell' && task.purpose !== 'plant')) {
      continue;
    }

    claim(`tree:${task.treeId ?? `${task.x},${task.y}`}`, task.residentId, trees);
  }

  const recoveries = new Map<string, string>();

  for (const haul of state.logistics.recoveryHauls) {
    if (haul.residentId === null) {
      continue;
    }

    claim(`recovery:${haul.recoveryId ?? haul.id}`, haul.residentId, recoveries);
  }

  const units = new Map<string, string>();
  const reservations = new Map<string, string>();

  for (const unit of state.behavior?.activeUnits ?? []) {
    if (unit.commitState !== 'pending') {
      continue;
    }

    if (!isTransportKind(unit.kind)) {
      claim(`unit:${unit.kind}:${unit.targetId}`, unit.residentId, units);
    }

    for (const reservationId of unit.reservationIds) {
      const previous = reservations.get(reservationId);

      if (previous !== undefined && previous !== unit.id) {
        found.push(`Reservation ${reservationId} is on ${previous} and ${unit.id}`);
      } else {
        reservations.set(reservationId, unit.id);
      }
    }
  }

  const demolitions = new Map<string, string>();

  for (const job of state.constructionProgress.demolitions) {
    if (job.residentId === null) {
      continue;
    }

    claim(`demolish:${job.targetType}:${job.targetId}`, job.residentId, demolitions);
  }

  return found;
}
