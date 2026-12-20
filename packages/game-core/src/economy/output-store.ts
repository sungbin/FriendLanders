import type { GameState } from '../time/types';
export function outputStore(s: GameState, id: string) {
  const facility = s.construction.facilities.find((f) => f.id === id);
  if (!facility) return;
  const def = s.stage.facilityCatalog.find((f) => f.kind === facility.kind)?.outputStore;
  const recipe = s.stage.productionCatalog.find((r) => r.facilityKind === facility.kind);
  const resourceId = def?.resourceId ?? recipe?.outputs[0]?.resourceId;
  const capacity = def?.capacity ?? recipe?.outputCapacity;
  if (!resourceId || !capacity || !Number.isSafeInteger(capacity) || capacity < 1) return;
  const unit = s.stage.resourceCatalog.find((r) => r.id === resourceId)?.unitVolume;
  if (!unit) return;
  const slotId = id + ':output';
  const quantity = s.production.outputBuffer
    .filter((b) => b.facilityId === id && b.resourceId === resourceId)
    .reduce((n, b) => n + b.quantity, 0);
  return { resourceId, capacity, quantity, unit, slotId };
}
export function incomingOutput(s: GameState, id: string, except?: string) {
  return s.economy.inboundReservations
    .filter(
      (h) =>
        h.destinationFacilityId === id &&
        h.destinationSlotId === id + ':output' &&
        h.haulTaskId !== except,
    )
    .reduce((n, h) => n + h.quantity, 0);
}

// Active work owns its whole output until commit or cancellation. Derive the
// hold from work so it cannot survive that work as an orphan haul reservation.
export function localOutputHold(state: GameState, id: string) {
  const work = state.production.work.find((w) => w.facilityId === id);
  if (!work || work.trips) return 0;
  const facility = state.construction.facilities.find((f) => f.id === id);
  const recipe = state.stage.productionCatalog.find(
    (r) => r.facilityKind === facility?.kind && r.jobId === work.jobId,
  );
  return recipe?.outputs[0]?.quantity ?? 0;
}
