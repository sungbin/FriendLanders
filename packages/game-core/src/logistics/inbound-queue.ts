import { absoluteGameMinute } from '../food/sources';
import { releaseInboundStorageReservation, reserveInboundStorage } from '../economy/commands';
import type { InboundStorageReservation, InboundWait } from '../economy/types';
import type { Resident } from '../resident/types';
import type { GameState } from '../time/types';
import { earlierWaitHoldsSlot } from './inbound-priority';
import { acceptingSlots, chooseStorage } from './storage-target';
import type { HaulModule, HaulRecord } from './types';

export type InboundClaim = {
  haulTaskId: string;
  resourceId: string;
  quantity: number;
  resident: Resident;
  excludeFacilityId?: string;
  preferredFacilityId?: string;
};

/**
 * Asks for inbound space for one haul.
 * An existing wait keeps its sequence. A new haul only takes space the earlier compatible waits did not.
 */
export function claimInboundCapacity(
  state: GameState,
  claim: InboundClaim,
): { state: GameState; reservation: InboundStorageReservation | null } {
  const held = reservationFor(state, claim.haulTaskId);

  if (held !== undefined) {
    return {
      state: rememberHaul(forgetWait(state, claim.haulTaskId), claim, false),
      reservation: held,
    };
  }

  const promoted = promoteInboundWaits(state);
  const granted = reservationFor(promoted, claim.haulTaskId);

  if (granted !== undefined) {
    return {
      state: rememberHaul(forgetWait(promoted, claim.haulTaskId), claim, false),
      reservation: granted,
    };
  }

  if (earlierWaitHoldsSlot(promoted, claim.haulTaskId, claim.resourceId, claim.quantity)) {
    return { state: rememberWait(promoted, claim), reservation: null };
  }

  const taken = takeSpace(promoted, claim);

  if (taken !== null) {
    return {
      state: rememberHaul(forgetWait(taken.state, claim.haulTaskId), claim, false),
      reservation: taken.reservation,
    };
  }

  return { state: rememberWait(promoted, claim), reservation: null };
}

/** Gives open compatible space to the earliest waiting haul in this city. */
export function promoteInboundWaits(state: GameState): GameState {
  const ordered = [...state.economy.inboundWaits].sort(
    (left, right) => left.waitingSequence - right.waitingSequence,
  );
  let current = state;

  for (const wait of ordered) {
    if (current.economy.cityId !== wait.cityId) {
      continue;
    }

    if (reservationFor(current, wait.haulTaskId) !== undefined) {
      current = forgetWait(current, wait.haulTaskId);
      continue;
    }

    const resident = residentForHaul(current, wait.haulTaskId);

    if (resident === undefined) {
      continue;
    }

    if (earlierWaitHoldsSlot(current, wait.haulTaskId, wait.resourceId, wait.quantity)) {
      continue;
    }

    const taken = takeSpace(current, {
      haulTaskId: wait.haulTaskId,
      resourceId: wait.resourceId,
      quantity: wait.quantity,
      resident,
    });

    if (taken !== null) {
      current = forgetWait(taken.state, wait.haulTaskId);
    }
  }

  return current;
}

export function issueHaulTaskId(state: GameState): { state: GameState; haulTaskId: string } {
  const haulTaskId = `haul-${state.logistics.nextHaulSerial}`;

  return {
    haulTaskId,
    state: {
      ...state,
      logistics: {
        ...state.logistics,
        nextHaulSerial: state.logistics.nextHaulSerial + 1,
      },
    },
  };
}

/** Drops a queue entry and any hold. A finished commit has already removed the hold. */
export function releaseHaulInbound(state: GameState, haulTaskId: string): GameState {
  const forgotten = forgetWait(state, haulTaskId);
  const reservation = reservationFor(forgotten, haulTaskId);

  const released =
    reservation === undefined
      ? forgotten
      : releaseInboundStorageReservation(forgotten, reservation.reservationId).state;

  return {
    ...released,
    logistics: {
      ...released.logistics,
      hauls: released.logistics.hauls.filter((item) => item.id !== haulTaskId),
    },
  };
}

export function reservationFor(
  state: GameState,
  haulTaskId: string,
): InboundStorageReservation | undefined {
  return state.economy.inboundReservations.find((item) => item.haulTaskId === haulTaskId);
}

function takeSpace(
  state: GameState,
  claim: InboundClaim,
): { state: GameState; reservation: InboundStorageReservation } | null {
  const task = state.production.tasks.find(
    (t) => t.id === claim.haulTaskId && t.direction === 'output',
  );
  const excluded = new Set(claim.excludeFacilityId ? [claim.excludeFacilityId] : []);
  if (
    task ||
    claim.excludeFacilityId ||
    state.logistics.recoveryHauls.some((h) => h.id === claim.haulTaskId && h.transfer)
  )
    for (const f of state.construction.facilities)
      if (!state.economy.storage.some((s) => s.facilityId === f.id)) excluded.add(f.id);
  if (task) excluded.add(task.facilityId);
  // Rank destinations from the pickup point, not the assigned worker's current position.
  const recovery = state.logistics.recoveryHauls.find(
    (h) => h.id === claim.haulTaskId && h.phase !== 'to-storage',
  );
  const goods = recovery && state.economy.recoveries.find((g) => g.id === recovery.recoveryId);
  const gather = state.logistics.activities.find(
    (a) => a.id === claim.haulTaskId && a.phase !== 'to-storage',
  );
  const source = gather && state.logistics.sources.find((s) => s.id === gather.sourceId);
  const workplace =
    gather && state.construction.facilities.find((f) => f.id === gather.laborFacilityId);
  const local =
    source &&
    workplace &&
    state.stage.gatheringCatalog.some(
      (d) =>
        d.facilityKind === workplace.kind &&
        d.naturalKind === source.kind &&
        d.resourceId === source.resourceId &&
        d.deliverToWorkplace,
    );
  const preferred = claim.preferredFacilityId ?? (local ? workplace.id : undefined);
  const origin = goods ?? gather?.approach;
  const request = origin
    ? { ...claim, resident: { ...claim.resident, cell: { x: origin.x, y: origin.y } } }
    : claim;
  if (preferred) {
    // Try the home workplace first. Overflow may go to a warehouse, never another workplace.
    const others = new Set(excluded);
    for (const f of state.construction.facilities) if (f.id !== preferred) others.add(f.id);
    const held = takeSpaceExcluding(state, request, others);
    if (held) return held;
    for (const f of state.construction.facilities)
      if (!state.economy.storage.some((s) => s.facilityId === f.id)) excluded.add(f.id);
  }
  return takeSpaceExcluding(state, request, excluded);
}

function takeSpaceExcluding(
  state: GameState,
  claim: InboundClaim,
  exclude: ReadonlySet<string>,
): { state: GameState; reservation: InboundStorageReservation } | null {
  const choice = chooseStorage(state, claim.resident, claim.resourceId, exclude);

  if (choice === null) {
    return null;
  }

  for (const slotId of acceptingSlots(state, choice.facilityId, claim.resourceId)) {
    const reserved = reserveInboundStorage(state, {
      haulTaskId: claim.haulTaskId,
      facilityId: choice.facilityId,
      slotId,
      resourceId: claim.resourceId,
      quantity: claim.quantity,
    });

    if (reserved.ok) {
      const reservation = reservationFor(reserved.state, claim.haulTaskId);

      if (reservation !== undefined) {
        return { state: reserved.state, reservation };
      }
    }
  }

  const next = new Set(exclude);
  next.add(choice.facilityId);
  return takeSpaceExcluding(state, claim, next);
}

/** Registers a wait without granting a slot. The sequence stays on the haul. */
export function ensureInboundWait(state: GameState, claim: InboundClaim): GameState {
  return rememberWait(state, claim);
}

function rememberWait(state: GameState, claim: InboundClaim): GameState {
  if (
    state.economy.inboundWaits.some((item) => item.haulTaskId === claim.haulTaskId) ||
    reservationFor(state, claim.haulTaskId) !== undefined
  ) {
    return state;
  }

  const entry: InboundWait = {
    haulTaskId: claim.haulTaskId,
    cityId: state.economy.cityId,
    resourceId: claim.resourceId,
    quantity: claim.quantity,
    waitingSequence: state.economy.nextInboundWaitSequence,
    waitingSince: absoluteGameMinute(
      state.time.day,
      state.time.minuteOfDay,
      state.stage.ticksPerDay,
    ),
    reservationStatus: 'waiting',
  };

  return rememberHaul(
    {
      ...state,
      economy: {
        ...state.economy,
        inboundWaits: [...state.economy.inboundWaits, entry],
        nextInboundWaitSequence: state.economy.nextInboundWaitSequence + 1,
      },
    },
    claim,
    false,
  );
}

function forgetWait(state: GameState, haulTaskId: string): GameState {
  if (!state.economy.inboundWaits.some((item) => item.haulTaskId === haulTaskId)) {
    return state;
  }

  return {
    ...state,
    economy: {
      ...state.economy,
      inboundWaits: state.economy.inboundWaits.filter((item) => item.haulTaskId !== haulTaskId),
    },
  };
}

function rememberHaul(state: GameState, claim: InboundClaim, acquired: boolean): GameState {
  return upsertHaul(state, {
    id: claim.haulTaskId,
    module: moduleFor(state, claim.haulTaskId),
    resourceId: claim.resourceId,
    quantity: claim.quantity,
    acquired,
    residentId: residentIdFor(state, claim.haulTaskId),
  });
}

export function upsertHaul(state: GameState, haul: HaulRecord): GameState {
  const rest = state.logistics.hauls.filter((item) => item.id !== haul.id);

  return {
    ...state,
    logistics: { ...state.logistics, hauls: [...rest, haul] },
  };
}

/** Updates the haul record only. Module writers call this from the same transition. */
export function mirrorHaulOccupant(
  state: GameState,
  haulTaskId: string,
  residentId: string | null,
): GameState {
  const existing = state.logistics.hauls.find((item) => item.id === haulTaskId);

  if (existing === undefined || existing.residentId === residentId) {
    return state;
  }

  return upsertHaul(state, { ...existing, residentId });
}

export function assignHaulResident(
  state: GameState,
  haulTaskId: string,
  residentId: string | null,
): GameState {
  const existing = state.logistics.hauls.find((item) => item.id === haulTaskId);
  const withHaul = existing === undefined ? state : upsertHaul(state, { ...existing, residentId });
  return projectResident(withHaul, haulTaskId, residentId);
}

function projectResident(
  state: GameState,
  haulTaskId: string,
  residentId: string | null,
): GameState {
  return {
    ...state,
    logistics: {
      ...state.logistics,
      activities: state.logistics.activities.map((activity) =>
        activity.id === haulTaskId ? { ...activity, residentId } : activity,
      ),
      recoveryHauls: state.logistics.recoveryHauls.map((haul) =>
        haul.id === haulTaskId ? { ...haul, residentId } : haul,
      ),
    },
    forestry: {
      ...state.forestry,
      tasks: state.forestry.tasks.map((task) =>
        task.id === haulTaskId ? { ...task, residentId } : task,
      ),
    },
    agriculture: {
      ...state.agriculture,
      tasks: state.agriculture.tasks.map((task) =>
        task.haulTaskId === haulTaskId ? { ...task, residentId } : task,
      ),
    },
    production: {
      ...state.production,
      tasks: state.production.tasks.map((task) =>
        task.id === haulTaskId ? { ...task, residentId } : task,
      ),
    },
  };
}

function moduleFor(state: GameState, haulTaskId: string): HaulModule {
  if (state.logistics.recoveryHauls.some((haul) => haul.id === haulTaskId)) {
    return 'recovery';
  }

  if (state.logistics.activities.some((activity) => activity.id === haulTaskId)) {
    return 'gather';
  }

  if (state.agriculture.tasks.some((task) => task.haulTaskId === haulTaskId)) {
    return 'agriculture';
  }

  if (state.production.tasks.some((task) => task.id === haulTaskId)) {
    return 'production';
  }

  return 'forestry';
}

function residentIdFor(state: GameState, haulTaskId: string): string | null {
  return (
    state.logistics.activities.find((activity) => activity.id === haulTaskId)?.residentId ??
    state.logistics.recoveryHauls.find((haul) => haul.id === haulTaskId)?.residentId ??
    state.production.tasks.find((task) => task.id === haulTaskId)?.residentId ??
    state.agriculture.tasks.find((task) => task.haulTaskId === haulTaskId)?.residentId ??
    state.forestry.tasks.find((task) => task.id === haulTaskId)?.residentId ??
    null
  );
}

function residentForHaul(state: GameState, haulTaskId: string): Resident | undefined {
  const residentId =
    state.logistics.hauls.find((haul) => haul.id === haulTaskId)?.residentId ??
    state.logistics.recoveryHauls.find((haul) => haul.id === haulTaskId)?.residentId ??
    state.logistics.activities.find((activity) => activity.id === haulTaskId)?.residentId ??
    state.production.tasks.find((task) => task.id === haulTaskId)?.residentId ??
    state.agriculture.tasks.find((task) => task.haulTaskId === haulTaskId)?.residentId ??
    state.forestry.tasks.find((task) => task.id === haulTaskId)?.residentId ??
    null;

  if (residentId === null) {
    return undefined;
  }

  return state.residents.find((resident) => resident.id === residentId);
}
