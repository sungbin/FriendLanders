import { harvestCarriedQuantity } from '../agriculture/query';
import { forestryCarriedQuantity } from '../forestry/query';
import { constructionHeldQuantity } from '../construction/requirements';
import { carriedQuantity } from '../logistics/query';
import { productionHeldQuantity } from '../production/requirements';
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

/** Shared warehouse volume counted once. Per-slot warehouses keep the sum of slot caps. */
export function storageCapacityVolume(state: GameState, facilityId: string): number | null {
  const storage = state.economy.storage.find((item) => item.facilityId === facilityId);
  if (storage === undefined) {
    return null;
  }

  if (storage.capacityVolume !== undefined) {
    return storage.capacityVolume;
  }

  return storage.slots.reduce((sum, slot) => sum + slot.capacityVolume, 0);
}

/**
 * City holdings. Storage, gather carries, construction carries, construction
 * site stock, production inputs, production carries, facility output,
 * and harvest carries each count once. Recovery goods left at a death cell count once.
 * Field yield, forestry ground piles, and natural source stock stay out.
 * A forestry carry counts once, like a harvest carry.
 */
export function totalQuantity(state: GameState, resourceId: string): number {
  return (
    storedQuantity(state, resourceId) +
    carriedQuantity(state, resourceId) +
    constructionHeldQuantity(state, resourceId) +
    productionHeldQuantity(state, resourceId) +
    harvestCarriedQuantity(state, resourceId) +
    forestryCarriedQuantity(state, resourceId) +
    recoveredQuantity(state, resourceId)
  );
}

function recoveredQuantity(state: GameState, resourceId: string): number {
  let total = 0;

  for (const goods of state.economy.recoveries) {
    if (goods.resourceId === resourceId) {
      total += goods.quantity;
    }
  }

  return total;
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
