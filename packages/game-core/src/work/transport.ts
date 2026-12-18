import type { ActiveWorkUnit } from '../behavior/state';
import type { GameState } from '../time/types';

export const TRANSPORT_KINDS = ['wu-05', 'wu-07', 'wu-13'] as const;

export type TransportKind = (typeof TRANSPORT_KINDS)[number];

export type TransportClaim = {
  kind: TransportKind;
  residentId: string;
  jobId: string;
  targetId: string;
  phase: string;
  reservationIds?: readonly string[];
};

export type TransportDriver = {
  step: (state: GameState, residentId: string) => GameState;
  open: (state: GameState, residentId: string) => TransportClaim | null;
};

const drivers = new Map<TransportKind, TransportDriver>();

export function isTransportKind(kind: string): kind is TransportKind {
  return (TRANSPORT_KINDS as readonly string[]).includes(kind);
}

export function registerTransportDriver(kind: TransportKind, driver: TransportDriver): void {
  drivers.set(kind, driver);
}

/** Records the haul the common executor owns. Legacy loops skip that resident. */
export function claimHaul(state: GameState, claim: TransportClaim): GameState {
  const previous = state.behavior;
  const units = previous?.activeUnits ?? [];
  const haul =
    claim.kind === 'wu-13'
      ? state.logistics.hauls.find((h) => h.residentId === claim.residentId)
      : undefined;
  const reservations = haul
    ? state.economy.inboundReservations
        .filter((x) => x.haulTaskId === haul.id)
        .map((x) => x.reservationId)
    : claim.reservationIds;
  const unit = transportUnit({ ...claim, reservationIds: reservations }, haul?.quantity ?? 1);
  const nextUnits = units.some((item) => item.residentId === claim.residentId)
    ? units.map((item) => (item.residentId === claim.residentId ? unit : item))
    : [...units, unit];
  const ids = new Set(previous?.workUnitResidentIds ?? []);
  ids.add(claim.residentId);

  return {
    ...state,
    behavior: {
      workUnitResidentIds: [...ids].sort(),
      sessions: previous?.sessions ?? [],
      blockedKeys: previous?.blockedKeys ?? [],
      activeUnits: nextUnits,
    },
  };
}

/** Drops this resident's transport unit. Other unit kinds stay. */
export function releaseHaul(state: GameState, residentId: string, kind?: TransportKind): GameState {
  const previous = state.behavior;

  if (previous === undefined) {
    return state;
  }

  const removed = previous.activeUnits.some(
    (unit) =>
      unit.residentId === residentId &&
      isTransportKind(unit.kind) &&
      (kind === undefined || unit.kind === kind),
  );

  if (!removed) {
    return state;
  }

  const activeUnits = previous.activeUnits.filter(
    (unit) =>
      unit.residentId !== residentId ||
      !isTransportKind(unit.kind) ||
      (kind !== undefined && unit.kind !== kind),
  );
  const stillHere = activeUnits.some((unit) => unit.residentId === residentId);

  return {
    ...state,
    behavior: {
      ...previous,
      activeUnits,
      workUnitResidentIds: stillHere
        ? previous.workUnitResidentIds
        : previous.workUnitResidentIds.filter((id) => id !== residentId),
    },
  };
}

/** Claims this job, or releases it when the haul is no longer open. Other jobs stay. */
export function syncJob(
  state: GameState,
  residentId: string,
  jobId: string,
  claim: TransportClaim | null,
): GameState {
  if (claim !== null) {
    return claimHaul(state, claim);
  }

  const unit = state.behavior?.activeUnits.find(
    (item) => item.residentId === residentId && item.jobId === jobId,
  );

  if (unit === undefined || !isTransportKind(unit.kind)) {
    return state;
  }

  return releaseHaul(state, residentId, unit.kind);
}

/**
 * One haul step. `open` sets the path before the slice is chosen.
 * `progress` applies an arrival. A second call while already walking does not acquire again.
 */
export function progressTransportUnit(state: GameState, unit: ActiveWorkUnit): GameState {
  if (!isTransportKind(unit.kind)) {
    return state;
  }

  const driver = drivers.get(unit.kind);

  if (driver === undefined) {
    return state;
  }

  const stepped = driver.step(state, unit.residentId);
  const claim = driver.open(stepped, unit.residentId);

  if (claim === null) {
    return releaseHaul(stepped, unit.residentId, unit.kind);
  }

  return claimHaul(stepped, claim);
}

function transportUnit(claim: TransportClaim, quantity: number): ActiveWorkUnit {
  return {
    id: `transport:${claim.kind}:${claim.residentId}`,
    kind: claim.kind,
    phase: claim.phase,
    residentId: claim.residentId,
    jobId: claim.jobId,
    targetId: claim.targetId,
    reservationIds: claim.reservationIds ?? [],
    unitAmount: quantity,
    remainingUnits: 0n,
    remainingFraction: 0,
    commitState: 'pending',
    appliedTransitions: [],
  };
}
