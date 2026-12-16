import { commitInboundStorage } from '../economy/commands';
import type { RecoverableGoods } from '../economy/types';
import { clearQueuedPath, setDestination } from '../resident/commands';
import type { Resident } from '../resident/types';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { bestApproach, cellKey } from './approach';
import { inboundAssignmentBlocked } from './inbound-priority';
import {
  assignHaulResident,
  claimInboundCapacity,
  ensureInboundWait,
  issueHaulTaskId,
  releaseHaulInbound,
  reservationFor,
  upsertHaul,
} from './inbound-queue';
import { chooseStorage } from './storage-target';
import type { RecoveryHaul } from './types';

/** Registers recovery waits, then walks an assigned resident from the pile to storage. */
export function queueRecoveryWaits(state: GameState): GameState {
  let current = state;

  for (const goods of state.economy.recoveries) {
    if (goods.quantity <= 0) {
      continue;
    }

    if (current.logistics.recoveryHauls.some((haul) => haul.recoveryId === goods.id)) {
      continue;
    }

    const witness = current.residents[0];

    if (witness === undefined) {
      continue;
    }

    const issued = issueHaulTaskId(current);
    current = putHaul(issued.state, {
      id: issued.haulTaskId,
      recoveryId: goods.id,
      residentId: null,
      phase: 'awaiting-capacity',
      approachX: null,
      approachY: null,
    });
    current = ensureInboundWait(current, {
      haulTaskId: issued.haulTaskId,
      resourceId: goods.resourceId,
      quantity: goods.quantity,
      resident: witness,
    });
  }

  return current;
}

/** Deposits a recovery load already on the way to storage. */
export function continueRecoveryDeposits(state: GameState): GameState {
  let current = state;

  for (const haul of state.logistics.recoveryHauls) {
    if (haul.phase !== 'to-storage') {
      continue;
    }

    current = stepRecovery(current, haul.id);
  }

  return current;
}

export function advanceRecovery(state: GameState): GameState {
  let current = state;
  const ids = current.logistics.recoveryHauls.map((haul) => haul.id);

  for (const id of ids) {
    current = stepRecovery(current, id);
  }

  return current;
}

function stepRecovery(state: GameState, haulId: string): GameState {
  const haul = state.logistics.recoveryHauls.find((item) => item.id === haulId);

  if (haul === undefined) {
    return state;
  }

  if (haul.phase === 'to-storage') {
    return walkStorage(state, haul);
  }

  const goods = findGoods(state, haul.recoveryId);

  if (goods === undefined || goods.quantity <= 0) {
    return finish(state, haul, haul.residentId);
  }

  if (haul.residentId === null) {
    return state;
  }

  const claimed = ensureReservation(state, haul, goods);

  if (claimed === null) {
    return releaseOccupant(state, haul.id);
  }

  const resident = findResident(claimed.state, haul.residentId);

  if (resident === undefined) {
    return releaseOccupant(claimed.state, haul.id);
  }

  const approach = approachTo(claimed.state, resident, goods);

  if (approach === null) {
    return releaseOccupant(claimed.state, haul.id);
  }

  if (!idleOn(resident, approach) && !idleOn(resident, { x: goods.x, y: goods.y })) {
    return walk(claimed.state, haul, resident.id, approach, 'to-source');
  }

  return pickUp(claimed.state, haul, resident, goods, claimed.quantity);
}

function ensureReservation(
  state: GameState,
  haul: RecoveryHaul,
  goods: RecoverableGoods,
): { state: GameState; quantity: number } | null {
  const existing = reservationFor(state, haul.id);

  if (existing !== undefined) {
    return { state, quantity: existing.quantity };
  }

  if (inboundAssignmentBlocked(state, haul.id) || haul.residentId === null) {
    return null;
  }

  const resident = findResident(state, haul.residentId);

  if (resident === undefined) {
    return null;
  }

  const claimed = claimInboundCapacity(state, {
    haulTaskId: haul.id,
    resourceId: goods.resourceId,
    quantity: goods.quantity,
    resident,
  });

  if (claimed.reservation === null) {
    return null;
  }

  return { state: claimed.state, quantity: claimed.reservation.quantity };
}

function pickUp(
  state: GameState,
  haul: RecoveryHaul,
  resident: Resident,
  goods: RecoverableGoods,
  quantity: number,
): GameState {
  if (goods.quantity < quantity) {
    return releaseOccupant(state, haul.id);
  }

  const left = goods.quantity - quantity;
  const recoveries =
    left > 0
      ? state.economy.recoveries.map((item) =>
          item.id === goods.id ? { ...item, quantity: left } : item,
        )
      : state.economy.recoveries.filter((item) => item.id !== goods.id);
  const carried: GameState = {
    ...state,
    economy: { ...state.economy, recoveries },
    logistics: {
      ...state.logistics,
      carries: [
        ...state.logistics.carries.filter((item) => item.residentId !== resident.id),
        { residentId: resident.id, resourceId: goods.resourceId, quantity },
      ],
    },
  };
  const noted = upsertHaul(carried, {
    id: haul.id,
    module: 'recovery',
    resourceId: goods.resourceId,
    quantity,
    acquired: true,
    residentId: resident.id,
  });
  const choice = chooseStorage(noted, resident, goods.resourceId, new Set(), haul.id);

  if (choice === null) {
    return putHaul(noted, { ...haul, phase: 'to-storage', approachX: null, approachY: null });
  }

  return walk(noted, haul, resident.id, choice.cell, 'to-storage');
}

function walkStorage(state: GameState, haul: RecoveryHaul): GameState {
  const resident = haul.residentId === null ? undefined : findResident(state, haul.residentId);
  const carry =
    resident === undefined
      ? undefined
      : state.logistics.carries.find((item) => item.residentId === resident.id);
  const reservation = reservationFor(state, haul.id);

  if (resident === undefined || carry === undefined || reservation === undefined) {
    return releaseOccupant(state, haul.id);
  }

  const choice = chooseStorage(state, resident, carry.resourceId, new Set(), haul.id);

  if (choice === null) {
    return state;
  }

  if (!idleOn(resident, choice.cell)) {
    return walk(state, haul, resident.id, choice.cell, 'to-storage');
  }

  const committed = commitInboundStorage(state, {
    reservationId: reservation.reservationId,
    haulTaskId: haul.id,
    quantity: carry.quantity,
  });

  if (!committed.ok) {
    return state;
  }

  const stored: GameState = {
    ...committed.state,
    logistics: {
      ...committed.state.logistics,
      carries: committed.state.logistics.carries.filter((item) => item.residentId !== resident.id),
    },
  };

  return finish(stored, haul, resident.id);
}

function walk(
  state: GameState,
  haul: RecoveryHaul,
  residentId: string,
  cell: GridCoord,
  phase: RecoveryHaul['phase'],
): GameState {
  const walked = setDestination(state, residentId, cell);
  const next = walked.ok ? walked.state : state;

  return putHaul(next, {
    ...haul,
    residentId,
    phase,
    approachX: cell.x,
    approachY: cell.y,
  });
}

function finish(state: GameState, haul: RecoveryHaul, residentId: string | null): GameState {
  const released = releaseHaulInbound(state, haul.id);
  const cleared = residentId === null ? released : clearQueuedPath(released, residentId);

  return {
    ...cleared,
    logistics: {
      ...cleared.logistics,
      recoveryHauls: cleared.logistics.recoveryHauls.filter((item) => item.id !== haul.id),
    },
  };
}

function releaseOccupant(state: GameState, haulId: string): GameState {
  const haul = state.logistics.recoveryHauls.find((item) => item.id === haulId);

  if (haul?.residentId === null || haul?.residentId === undefined) {
    return state;
  }

  const cleared = assignHaulResident(clearQueuedPath(state, haul.residentId), haulId, null);

  return putHaul(cleared, {
    ...haul,
    residentId: null,
    phase: 'awaiting-capacity',
    approachX: null,
    approachY: null,
  });
}

function approachTo(
  state: GameState,
  resident: Resident,
  goods: RecoverableGoods,
): GridCoord | null {
  if (resident.cell.x === goods.x && resident.cell.y === goods.y) {
    return { x: goods.x, y: goods.y };
  }

  return (
    bestApproach(
      state,
      resident.cell,
      [{ x: goods.x, y: goods.y }],
      new Set([cellKey(goods.x, goods.y)]),
    )?.cell ?? null
  );
}

function putHaul(state: GameState, haul: RecoveryHaul): GameState {
  return {
    ...state,
    logistics: {
      ...state.logistics,
      recoveryHauls: [...state.logistics.recoveryHauls.filter((item) => item.id !== haul.id), haul],
    },
  };
}

function findGoods(state: GameState, recoveryId: string): RecoverableGoods | undefined {
  return state.economy.recoveries.find((item) => item.id === recoveryId);
}

function findResident(state: GameState, residentId: string): Resident | undefined {
  return state.residents.find((resident) => resident.id === residentId);
}

function idleOn(resident: Resident, cell: GridCoord): boolean {
  return resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y;
}
