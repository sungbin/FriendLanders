import type { CommandResult, GameState } from '../time/types';
import { laborSites } from './create-labor';
import { availableGeneralIds } from './query';
import type { FacilityLaborState, LaborRejection, LaborState, StaffingRequest } from './types';

/**
 * Provisional policies, not product rules:
 * candidates are filled in resident id order, surplus leaves the most recently
 * assigned resident first, heroes count toward maxWorkers, and a seat freed by
 * lost eligibility becomes a new request at the tail of the labor queue.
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

function withLabor(state: GameState, labor: LaborState): GameState {
  return { ...state, labor };
}

function replaceFacility(
  labor: LaborState,
  facilityId: string,
  facility: FacilityLaborState,
): LaborState {
  return {
    ...labor,
    facilities: labor.facilities.map((current) =>
      current.facilityId === facilityId ? facility : current,
    ),
  };
}

/** Fills the oldest open seats first. One request is finished before the next. */
function fillQueue(state: GameState, labor: LaborState): LaborState {
  const candidates = availableGeneralIds(state, labor);

  if (candidates.length === 0 || labor.queue.length === 0) {
    return labor;
  }

  const facilities = new Map(
    labor.facilities.map((facility) => [
      facility.facilityId,
      {
        ...facility,
        generalAssignedIds: [...facility.generalAssignedIds],
        assignedHeroIds: facility.assignedHeroIds,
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

  if (targetCount + current.assignedHeroIds.length > cap) {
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
  return (
    state.residents.some((resident) => resident.id === residentId) ||
    state.acquiredHeroes.some((hero) => hero.id === residentId)
  );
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

  if (!eligible) {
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

    labor = {
      ...labor,
      facilities: labor.facilities.map((item) =>
        item.assignedHeroIds.includes(residentId)
          ? { ...item, assignedHeroIds: item.assignedHeroIds.filter((id) => id !== residentId) }
          : item,
      ),
    };
  }

  return { ok: true, state: withLabor(state, fillQueue({ ...state, labor }, labor)) };
}

export function assignHero(state: GameState, facilityId: string, heroId: string): CommandResult {
  const hero = state.acquiredHeroes.find((item) => item.id === heroId);

  if (hero === undefined || hero.cityId !== state.stage.cityId) {
    return reject(state, 'unknown-hero');
  }

  const record = state.labor.eligibility.find((item) => item.residentId === heroId);

  if (record?.eligible === false) {
    return reject(state, 'hero-ineligible');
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

  if (current.assignedHeroIds.includes(heroId)) {
    return { ok: true, state };
  }

  const elsewhere = state.labor.facilities.some((facility) =>
    facility.assignedHeroIds.includes(heroId),
  );

  if (elsewhere) {
    return reject(state, 'already-assigned');
  }

  const heroes = current.assignedHeroIds.length + 1;

  if (current.generalTarget + heroes > cap || current.generalAssignedIds.length + heroes > cap) {
    return reject(state, 'capacity-exceeded');
  }

  return {
    ok: true,
    state: withLabor(
      state,
      replaceFacility(state.labor, facilityId, {
        ...current,
        assignedHeroIds: Object.freeze([...current.assignedHeroIds, heroId]),
      }),
    ),
  };
}

export function unassignHero(state: GameState, facilityId: string, heroId: string): CommandResult {
  const current = laborFacility(state, facilityId);

  if (current === undefined) {
    const site = state.construction.facilities.find((facility) => facility.id === facilityId);
    return reject(state, site === undefined ? 'unknown-facility' : 'not-labor');
  }

  if (!current.assignedHeroIds.includes(heroId)) {
    return reject(state, 'not-assigned');
  }

  return {
    ok: true,
    state: withLabor(
      state,
      replaceFacility(state.labor, facilityId, {
        ...current,
        assignedHeroIds: current.assignedHeroIds.filter((id) => id !== heroId),
      }),
    ),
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
