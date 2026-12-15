import type { GameState } from '../time/types';

function quantityInSlots(state: GameState, resourceId: string): number {
  let total = 0;

  for (const facility of state.economy.storage) {
    for (const slot of facility.slots) {
      if (slot.resourceId === resourceId) {
        total += slot.quantity;
      }
    }
  }

  return total;
}

/** Quantity held in storage facilities only. */
export function storedQuantity(state: GameState, resourceId: string): number {
  return quantityInSlots(state, resourceId);
}

/**
 * Quantity across every location this economy tracks.
 * Storage slots are the only tracked location in this slice, so the value matches storedQuantity.
 * A later location is added once, in this function, and is not added to storedQuantity.
 */
export function totalQuantity(state: GameState, resourceId: string): number {
  return storedQuantity(state, resourceId);
}

/**
 * Stored quantity minus recorded reservations.
 * This is only the supply figure for new construction and production.
 * It does not decide meals or other consumption.
 */
export function availableForNewSupply(state: GameState, resourceId: string): number {
  let reserved = 0;

  for (const reservation of state.economy.reservations) {
    if (reservation.resourceId === resourceId) {
      reserved += reservation.quantity;
    }
  }

  const available = storedQuantity(state, resourceId) - reserved;
  return available > 0 ? available : 0;
}
