import { recoverResidentLoads } from '../logistics/recover';
import { withdrawHaulOrder } from '../logistics/withdraw';
import { reserveInboundStorage } from '../economy/commands';
import { issueHaulTaskId, releaseHaulInbound } from '../logistics/inbound-queue';
import { earlierWaitHoldsSlot } from '../logistics/inbound-priority';
import { acceptingSlots, chooseStorage } from '../logistics/storage-target';
import type { GameState } from '../time/types';
import { untrackTarget } from '../work/station';
import type { ProductionIngredient } from './types';

// Commit the tentative state only when a single facility can take every trip.
export function reserveBatch(
  state: GameState,
  facilityId: string,
  workerId: string,
  output: ProductionIngredient,
) {
  const resident = state.residents.find((r) => r.id === workerId);
  if (!resident) return null;
  const excluded = new Set([facilityId]);
  for (;;) {
    const dest = chooseStorage(state, resident, output.resourceId, excluded);
    if (!dest) return null;
    excluded.add(dest.facilityId);
    let trial = state;
    const ids: string[] = [];
    for (let i = 0; i < output.quantity; i++) {
      const issued = issueHaulTaskId(trial);
      if (earlierWaitHoldsSlot(trial, issued.haulTaskId, output.resourceId, 1)) break;
      const slotId = acceptingSlots(trial, dest.facilityId, output.resourceId)[0];
      if (!slotId) break;
      const hold = reserveInboundStorage(issued.state, {
        haulTaskId: issued.haulTaskId,
        facilityId: dest.facilityId,
        slotId,
        resourceId: output.resourceId,
        quantity: 1,
      });
      if (!hold.ok) break;
      ids.push(issued.haulTaskId);
      trial = hold.state;
    }
    if (ids.length === output.quantity) return { state: trial, ids };
  }
}

/** A single supply request, retained until a worker actually collects the output. */
export function requestOutputTransfer(state: GameState, facilityId: string): GameState {
  const requests = state.production.transferRequests ?? [];
  if (!state.construction.facilities.some((f) => f.id === facilityId)) return state;
  return {
    ...state,
    production: { ...state.production, transferRequests: [...requests, facilityId] },
  };
}

// Permanent termination only. An unstaffed or paused station retains its work.
export function cancelProduction(state: GameState, facilityId: string): GameState {
  const facility = state.construction.facilities.find((f) => f.id === facilityId);
  if (!facility) return state;
  const work = state.production.work.find((w) => w.facilityId === facilityId);
  const inputs = state.production.inputStock.filter((item) => item.facilityId === facilityId);
  const pending = state.production.tasks.filter(
    (t) => t.facilityId === facilityId && t.direct && t.phase === 'to-facility',
  );
  let current = state;
  for (const task of state.production.tasks.filter(
    (t) => t.facilityId === facilityId && t.direction === 'input' && t.residentId,
  )) {
    current = recoverResidentLoads(current, task.residentId!);
  }
  for (const trip of state.production.tasks.filter(
    (t) =>
      t.facilityId === facilityId &&
      !t.direct &&
      t.direction === 'output' &&
      t.phase === 'to-facility',
  )) {
    current = withdrawHaulOrder(current, trip.id).state;
  }
  if (current.production.transferRequests?.includes(facilityId)) {
    current = {
      ...current,
      production: {
        ...current.production,
        transferRequests: current.production.transferRequests.filter((id) => id !== facilityId),
      },
    };
  }
  if (!work && !inputs.length && !pending.length) return current;
  for (const id of [...(work?.trips ?? []), ...pending.map((t) => t.id)])
    current = releaseHaulInbound(current, id);
  const recoveries = [...current.economy.recoveries];
  let serial = current.economy.nextRecoverySerial;
  for (const item of [
    ...inputs,
    ...pending.map((t) => ({ resourceId: t.resourceId, quantity: 1 })),
  ]) {
    recoveries.push({
      id: 'recovery-' + serial++,
      resourceId: item.resourceId,
      quantity: item.quantity,
      ...facility.anchor,
    });
  }
  return untrackTarget(
    {
      ...current,
      economy: { ...current.economy, recoveries, nextRecoverySerial: serial },
      production: {
        ...current.production,
        work: current.production.work.filter((w) => w.facilityId !== facilityId),
        inputStock: current.production.inputStock.filter((i) => i.facilityId !== facilityId),
        tasks: current.production.tasks.filter((t) => !pending.includes(t)),
      },
    },
    'wu-08',
    facilityId,
  );
}

// A demolished destination can no longer honor a production reservation.
export function detachProductionDestination(state: GameState, id: string): GameState {
  let current = state;
  const invalid = new Set(
    state.economy.inboundReservations
      .filter((r) => r.destinationFacilityId === id)
      .map((r) => r.haulTaskId),
  );
  if (!invalid.size) return state;
  for (const w of state.production.work) {
    if (w.trips?.some((trip) => invalid.has(trip)))
      current = cancelProduction(current, w.facilityId);
  }
  for (const t of state.production.tasks) {
    if (t.direction === 'output' && invalid.has(t.id))
      current = withdrawHaulOrder(current, t.id).state;
  }
  return current;
}
