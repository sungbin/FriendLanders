import type { CommandResult, GameState } from '../time/types';
import { laborSites } from './create-labor';
import { availableGeneralIds } from './query';
import type { FacilityLaborState, LaborRejection, LaborState, StaffingRequest } from './types';

/**
 * Provisional policies, not product rules:
 * candidates are filled in resident id order, surplus leaves the most recently
 * assigned resident first, and a seat freed by lost eligibility becomes a new
 * request at the tail of the labor queue.
 */

function reject(state: GameState, reason: LaborRejection): CommandResult {
  return { ok: false, state, reason };
}

function laborFacility(state: GameState, facilityId: string): FacilityLaborState | undefined {
  return state.labor.facilities.find((facility) => facility.facilityId === facilityId);
}

function maxWorkers(state: GameState, facilityId: string): number | undefined {
  const site = state.construction.facilities.find((facility) => facility.id === facilityId);
  return state.stage.laborCatalog.find((definition) => definition.facilityKind === site?.kind)
    ?.maxWorkers;
}

import { hasChanged } from './workplace';
function withLabor(state: GameState, labor: LaborState): GameState {
  if (!state.workplaceVisits) return { ...state, labor };
  const returns = [...(state.uniformReturns ?? [])];
  const workplaceVisits = state.workplaceVisits.filter((v) => {
    if (
      state.commutes?.some((t) => t.id === v.id) ||
      returns.some((r) => r.id === v.id) ||
      labor.facilities.some(
        (f) => f.facilityId === v.facilityId && f.generalAssignedIds.includes(v.id),
      )
    )
      return true;
    if (hasChanged(state, v.id, v.facilityId)) returns.push({ id: v.id, facilityId: v.facilityId });
    return false;
  });
  return { ...state, labor, workplaceVisits, uniformReturns: returns };
}

/** Fills the oldest open seats first. One request is finished before the next. */
function fillQueue(state: GameState, labor: LaborState): LaborState {
  if (!labor.queue.length) return labor;
  // Let the next open pass try FIFO pickup before allocating the last free worker.
  // A registered but blocked pile must not keep seats empty indefinitely.
  const recoveries = state.logistics.recoveryHauls;
  if (
    state.economy.recoveries.some(
      (g) => g.quantity > 0 && !recoveries.some((h) => h.recoveryId === g.id),
    )
  )
    return labor;
  const candidates = availableGeneralIds(state, labor).filter(
    (id) => !recoveries.some((h) => h.residentId === id),
  );

  if (candidates.length === 0) {
    return labor;
  }

  const facilities = new Map(
    labor.facilities.map((facility) => [
      facility.facilityId,
      {
        ...facility,
        generalAssignedIds: [...facility.generalAssignedIds],
      },
    ]),
  );
  let cursor = 0;
  let changed = false;
  const queue: StaffingRequest[] = [];

  for (const request of [...labor.queue].sort((left, right) => left.sequence - right.sequence)) {
    const facility = facilities.get(request.facilityId);
    let seats = request.seats;

    if (facility !== undefined) {
      while (seats > 0 && cursor < candidates.length) {
        const residentId = candidates[cursor];
        cursor += 1;

        if (residentId === undefined) {
          break;
        }

        facility.generalAssignedIds.push(residentId);
        seats -= 1;
        changed = true;
      }
    }

    if (seats > 0) {
      queue.push(seats === request.seats ? request : { ...request, seats });
    }
  }

  if (!changed) {
    return labor;
  }

  return {
    ...labor,
    facilities: labor.facilities.map((facility) => {
      const next = facilities.get(facility.facilityId);
      return next === undefined
        ? facility
        : { ...next, generalAssignedIds: Object.freeze(next.generalAssignedIds) };
    }),
    queue: Object.freeze(queue),
  };
}

function lowerTarget(labor: LaborState, facilityId: string, targetCount: number): LaborState {
  const current = labor.facilities.find((facility) => facility.facilityId === facilityId);

  if (current === undefined) {
    return labor;
  }

  let drop = current.generalTarget - targetCount;
  const ordered = [...labor.queue].sort((left, right) => left.sequence - right.sequence);
  const remaining = new Map(ordered.map((request) => [request.sequence, request.seats]));

  for (let index = ordered.length - 1; index >= 0 && drop > 0; index -= 1) {
    const request = ordered[index];

    if (request === undefined || request.facilityId !== facilityId) {
      continue;
    }

    const seats = remaining.get(request.sequence) ?? 0;
    const take = Math.min(seats, drop);
    remaining.set(request.sequence, seats - take);
    drop -= take;
  }

  const queue = ordered.flatMap((request) => {
    const seats = remaining.get(request.sequence) ?? 0;

    if (seats <= 0) {
      return [];
    }

    return [seats === request.seats ? request : { ...request, seats }];
  });
  const assigned =
    drop > 0
      ? current.generalAssignedIds.slice(0, Math.max(0, current.generalAssignedIds.length - drop))
      : current.generalAssignedIds;

  return {
    ...labor,
    queue,
    facilities: labor.facilities.map((facility) =>
      facility.facilityId === facilityId
        ? { ...facility, generalTarget: targetCount, generalAssignedIds: assigned }
        : facility,
    ),
  };
}

export function setWorkerTarget(
  state: GameState,
  facilityId: string,
  targetCount: number,
): CommandResult {
  if (!Number.isSafeInteger(targetCount) || targetCount < 0) {
    return reject(state, 'invalid-target');
  }

  const site = state.construction.facilities.find((facility) => facility.id === facilityId);

  if (site === undefined) {
    return reject(state, 'unknown-facility');
  }

  const current = laborFacility(state, facilityId);
  const cap = maxWorkers(state, facilityId);

  if (current === undefined || cap === undefined) {
    return reject(state, 'not-labor');
  }

  if (targetCount === current.generalTarget) {
    return { ok: true, state };
  }

  if (targetCount > cap) {
    return reject(state, 'capacity-exceeded');
  }

  if (targetCount < current.generalTarget) {
    return { ok: true, state: withLabor(state, lowerTarget(state.labor, facilityId, targetCount)) };
  }

  const raised: LaborState = {
    ...state.labor,
    nextSequence: state.labor.nextSequence + 1,
    facilities: state.labor.facilities.map((facility) =>
      facility.facilityId === facilityId ? { ...facility, generalTarget: targetCount } : facility,
    ),
    queue: [
      ...state.labor.queue,
      {
        sequence: state.labor.nextSequence,
        facilityId,
        seats: targetCount - current.generalTarget,
      },
    ],
  };

  return { ok: true, state: withLabor(state, fillQueue(state, raised)) };
}

export function rebalanceLabor(state: GameState): CommandResult {
  const labor = fillQueue(state, state.labor);

  if (labor === state.labor) {
    return { ok: true, state };
  }

  return { ok: true, state: withLabor(state, labor) };
}

function knownSubject(state: GameState, residentId: string): boolean {
  return state.residents.some((resident) => resident.id === residentId);
}

export function setLaborEligibility(
  state: GameState,
  residentId: string,
  eligible: boolean,
): CommandResult {
  if (!knownSubject(state, residentId)) {
    return reject(state, 'unknown-resident');
  }

  const existing = state.labor.eligibility.find((record) => record.residentId === residentId);

  if (existing?.eligible === eligible) {
    return { ok: true, state };
  }

  let labor: LaborState = {
    ...state.labor,
    eligibility: existing
      ? state.labor.eligibility.map((record) =>
          record.residentId === residentId ? { ...record, eligible } : record,
        )
      : [...state.labor.eligibility, { residentId, eligible }],
  };

  if (!eligible) labor = releaseSeat(labor, residentId);
  return { ok: true, state: withLabor(state, fillQueue({ ...state, labor }, labor)) };
}

function releaseSeat(labor: LaborState, residentId: string): LaborState {
  const facility = labor.facilities.find((item) => item.generalAssignedIds.includes(residentId));

  if (facility !== undefined) {
    labor = {
      ...labor,
      nextSequence: labor.nextSequence + 1,
      facilities: labor.facilities.map((item) =>
        item.facilityId === facility.facilityId
          ? {
              ...item,
              generalAssignedIds: item.generalAssignedIds.filter((id) => id !== residentId),
            }
          : item,
      ),
      queue: [
        ...labor.queue,
        { sequence: labor.nextSequence, facilityId: facility.facilityId, seats: 1 },
      ],
    };
  }
  return labor;
}

// Called after removal from the population. A deceased worker cannot return a uniform.
export function removeDeceasedWorker(state: GameState, residentId: string): GameState {
  const labor = releaseSeat(
    {
      ...state.labor,
      eligibility: state.labor.eligibility.filter((e) => e.residentId !== residentId),
    },
    residentId,
  );
  return {
    ...state,
    labor: fillQueue({ ...state, labor }, labor),
    ...(state.commutes && { commutes: state.commutes.filter((v) => v.id !== residentId) }),
    ...(state.workplaceVisits && {
      workplaceVisits: state.workplaceVisits.filter((v) => v.id !== residentId),
    }),
    ...(state.uniformReturns && {
      uniformReturns: state.uniformReturns.filter((v) => v.id !== residentId),
    }),
  };
}

/** Finished catalog facilities gain a target of 0. Placement orders do not call this. */
export function createFacilityLabor(state: GameState, facilityId: string): GameState {
  if (laborFacility(state, facilityId) !== undefined) {
    return state;
  }

  const created = laborSites(state.stage.laborCatalog, state.construction.facilities).find(
    (facility) => facility.facilityId === facilityId,
  );

  if (created === undefined) {
    return state;
  }

  return withLabor(state, {
    ...state.labor,
    facilities: [...state.labor.facilities, created].sort((left, right) =>
      left.facilityId < right.facilityId ? -1 : 1,
    ),
  });
}

/** Drops one facility's assignments and queue entries. Other requests keep their sequence. */
export function removeFacilityLabor(state: GameState, facilityId: string): GameState {
  if (laborFacility(state, facilityId) === undefined) {
    return state;
  }

  return withLabor(state, {
    ...state.labor,
    facilities: state.labor.facilities.filter((facility) => facility.facilityId !== facilityId),
    queue: state.labor.queue.filter((request) => request.facilityId !== facilityId),
  });
}
