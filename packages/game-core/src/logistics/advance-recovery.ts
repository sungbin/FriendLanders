import { executeJobs } from '../work/jobs';
import { newLaborAllowed } from '../behavior/policy';
import { freeToAssign, walkKeepsDestination, holdsWork, isCarrying } from '../life/query';
import { unclaimedStock, withdraw } from './supply';
import { recoverResidentLoads } from './recover';
import { approachDoor } from './approach';
import { acceptingSlots } from './storage-target';
import { syncJob, type TransportClaim } from '../work/transport';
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

/** Only opt-in stores request automatic relocation. Reuse normal source and warehouse reservations. */
export function dispatchStoredOutput(state: GameState) {
  let current = state;
  for (const stock of state.production.outputBuffer) {
    if (stock.quantity <= 0) continue;
    const site = state.construction.facilities.find((f) => f.id === stock.facilityId);
    const store = state.stage.facilityCatalog.find((f) => f.kind === site?.kind)?.outputStore;
    if (
      !store?.autoTransfer ||
      stock.quantity < store.capacity ||
      store.resourceId !== stock.resourceId
    )
      continue;
    if (current.logistics.recoveryHauls.some((h) => h.transfer?.facilityId === stock.facilityId))
      continue;
    for (const r of current.residents) {
      if (
        r.status !== 'idle' ||
        current.labor.facilities.some((f) => f.generalAssignedIds.includes(r.id))
      )
        continue;
      const next = startStorageTransfer(current, r.id, stock.facilityId, stock.resourceId);
      if (next) {
        current = next;
        break;
      }
    }
  }
  return current;
}
export function advanceRecovery(state: GameState): GameState {
  return executeJobs(
    state,
    state.logistics.recoveryHauls.map((h) => h.id),
    (s, key) => {
      const residentId = s.logistics.recoveryHauls.find((h) => h.id === key)?.residentId;
      return residentId ? { key, residentId, continuing: true } : null;
    },
    (s, { key, residentId }) => noteRecoveryHaul(stepRecovery(s, key), residentId),
    false,
  );
}

export function progressRecoveryHaul(state: GameState, residentId: string): GameState {
  const haul = state.logistics.recoveryHauls.find((item) => item.residentId === residentId);
  const stepped = haul === undefined ? state : stepRecovery(state, haul.id);
  return noteRecoveryHaul(stepped, residentId);
}

export function recoveryHaulClaim(state: GameState, residentId: string): TransportClaim | null {
  const haul = state.logistics.recoveryHauls.find((item) => item.residentId === residentId);

  if (haul === undefined) {
    return null;
  }

  return {
    kind: 'wu-13',
    residentId,
    jobId: haul.transfer ? 'transfer' : 'recovery',
    targetId: haul.id,
    phase: haul.phase === 'to-storage' ? 'to-dest' : 'to-source',
  };
}

function noteRecoveryHaul(state: GameState, residentId: string | null): GameState {
  if (residentId === null) {
    return state;
  }

  const claim = recoveryHaulClaim(state, residentId);
  return syncJob(state, residentId, claim?.jobId ?? 'recovery', claim);
}

function stepRecovery(state: GameState, haulId: string): GameState {
  const haul = state.logistics.recoveryHauls.find((item) => item.id === haulId);

  if (haul === undefined) {
    return state;
  }

  if (haul.phase === 'to-storage') {
    return walkStorage(state, haul);
  }

  if (haul.transfer) return pickupTransfer(state, haul);
  if (haul.recoveryId === null) return finish(state, haul, haul.residentId);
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
  return walkStorage(putHaul(noted, { ...haul, phase: 'to-storage' }), {
    ...haul,
    phase: 'to-storage',
  });
}

/** Explicit one-item relocation. Null rejects the request without taking stock or space. */
export function startStorageTransfer(
  state: GameState,
  residentId: string,
  facilityId: string,
  resourceId: string,
): GameState | null {
  const resident = findResident(state, residentId);
  const source = state.construction.facilities.find((f) => f.id === facilityId);
  if (
    !resident ||
    !source ||
    holdsWork(state, residentId) ||
    isCarrying(state, residentId) ||
    !freeToAssign(state, resident) ||
    !newLaborAllowed(state, residentId) ||
    !state.labor.eligibility.some((e) => e.residentId === residentId && e.eligible) ||
    unclaimedStock(state, facilityId, resourceId) < 1
  )
    return null;
  const path = approachDoor(state, resident.cell, source);
  if (!path) return null;
  const { state: issued, haulTaskId: id } = issueHaulTaskId(state);
  const haul: RecoveryHaul = {
    id,
    recoveryId: null,
    transfer: { facilityId, resourceId },
    residentId,
    phase: 'to-source',
    approachX: path.cell.x,
    approachY: path.cell.y,
  };
  const claim = claimInboundCapacity(putHaul(issued, haul), {
    haulTaskId: id,
    resident: { ...resident, cell: path.cell },
    resourceId,
    quantity: 1,
    excludeFacilityId: facilityId,
  });
  if (!claim.reservation) return null;
  return noteRecoveryHaul(pickupTransfer(claim.state, haul), residentId);
}
function pickupTransfer(state: GameState, haul: RecoveryHaul): GameState {
  const resident = haul.residentId && findResident(state, haul.residentId);
  const source = state.construction.facilities.find((f) => f.id === haul.transfer?.facilityId);
  if (!resident || !source || !haul.transfer || !reservationFor(state, haul.id))
    return finish(state, haul, haul.residentId);
  const path = approachDoor(state, resident.cell, source);
  if (!path) return finish(state, haul, resident.id);
  if (!idleOn(resident, path.cell)) return walk(state, haul, resident.id, path.cell, 'to-source');
  const { resourceId } = haul.transfer;
  const held = reservationFor(state, haul.id);
  if (
    !held ||
    !acceptingSlots(state, held.destinationFacilityId, resourceId, haul.id).includes(
      held.destinationSlotId,
    )
  )
    return finish(state, haul, resident.id);
  const taken = withdraw(state, source.id, resourceId, 1);
  if (!taken) return finish(state, haul, resident.id);
  const load = { residentId: resident.id, resourceId, quantity: 1 };
  const loaded = upsertHaul(
    { ...taken, logistics: { ...taken.logistics, carries: [...taken.logistics.carries, load] } },
    { ...load, id: haul.id, module: 'recovery', acquired: true },
  );
  const next = { ...haul, phase: 'to-storage' as const };
  return walkStorage(putHaul(loaded, next), next);
}

function walkStorage(state: GameState, haul: RecoveryHaul): GameState {
  const resident = haul.residentId && findResident(state, haul.residentId);
  const carry = state.logistics.carries.find((c) => c.residentId === haul.residentId);
  if (!resident || !carry) return finish(state, haul, haul.residentId);
  let current = state;
  for (let i = 0; i < 2; i++) {
    let held = reservationFor(current, haul.id);
    if (!held) {
      const claim = claimInboundCapacity(current, {
        haulTaskId: haul.id,
        resident,
        resourceId: carry.resourceId,
        quantity: carry.quantity,
        excludeFacilityId: haul.transfer?.facilityId,
      });
      if (!claim.reservation) break;
      held = claim.reservation;
      current = upsertHaul(claim.state, {
        ...carry,
        id: haul.id,
        module: 'recovery',
        acquired: true,
      });
    }
    const { destinationFacilityId: id, destinationSlotId: slotId } = held;
    const facility = current.construction.facilities.find((f) => f.id === id);
    const route =
      facility &&
      acceptingSlots(current, id, carry.resourceId, haul.id).includes(slotId) &&
      approachDoor(current, resident.cell, facility);
    if (route) {
      if (!idleOn(resident, route.cell))
        return walk(current, haul, resident.id, route.cell, 'to-storage');
      const committed = commitInboundStorage(current, {
        reservationId: held.reservationId,
        haulTaskId: haul.id,
        quantity: carry.quantity,
      });
      if (committed.ok)
        return finish(
          {
            ...committed.state,
            logistics: {
              ...committed.state.logistics,
              carries: committed.state.logistics.carries.filter(
                (c) => c.residentId !== resident.id,
              ),
            },
          },
          haul,
          resident.id,
        );
    }
    current = releaseHaulInbound(current, haul.id);
  }
  return recoverResidentLoads(clearQueuedPath(current, resident.id), resident.id);
}

function walk(
  state: GameState,
  haul: RecoveryHaul,
  residentId: string,
  cell: GridCoord,
  phase: RecoveryHaul['phase'],
): GameState {
  const resident = findResident(state, residentId);
  if (resident && haul.phase === phase && walkKeepsDestination(resident, cell)) return state;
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
