import type { CommandResult, GameState } from '../time/types';
import type {
  EconomyRejection,
  ResourceDefinition,
  StockChange,
  StorageFacilityState,
  StorageSlotState,
} from './types';

type LocatedSlot = {
  resource: ResourceDefinition;
  storageIndex: number;
  slotIndex: number;
  slot: StorageSlotState;
};

function isPositiveSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function occupiedVolume(quantity: number, unitVolume: number): number | null {
  if (!Number.isSafeInteger(quantity) || quantity < 0 || !isPositiveSafeInteger(unitVolume)) {
    return null;
  }

  const product = quantity * unitVolume;

  if (!Number.isSafeInteger(product)) {
    return null;
  }

  return product;
}

function reject(state: GameState, reason: EconomyRejection): CommandResult {
  return { ok: false, state, reason };
}

function locate(state: GameState, change: StockChange): LocatedSlot | EconomyRejection {
  const resource = state.stage.resourceCatalog.find((item) => item.id === change.resourceId);

  if (resource === undefined) {
    return 'unknown-resource';
  }

  const finished = state.construction.facilities.find((item) => item.id === change.facilityId);

  if (finished === undefined) {
    const order = state.construction.orders.find((item) => item.id === change.facilityId);
    return order === undefined ? 'unknown-facility' : 'not-storage';
  }

  const storageIndex = state.economy.storage.findIndex(
    (item) => item.facilityId === change.facilityId,
  );
  const storage = storageIndex < 0 ? undefined : state.economy.storage[storageIndex];

  if (storage === undefined) {
    return 'not-storage';
  }

  const definition = state.stage.storageCatalog.find((item) => item.facilityKind === finished.kind);

  if (definition === undefined || !definition.allowedResourceIds.includes(change.resourceId)) {
    return 'resource-not-allowed';
  }

  const slotIndex = storage.slots.findIndex((item) => item.id === change.slotId);
  const slot = slotIndex < 0 ? undefined : storage.slots[slotIndex];

  if (slot === undefined) {
    return 'unknown-slot';
  }

  return { resource, storageIndex, slotIndex, slot };
}

function replaceSlot(
  state: GameState,
  storageIndex: number,
  slotIndex: number,
  slot: StorageSlotState,
): GameState {
  const storage = state.economy.storage.map((facility, index) => {
    if (index !== storageIndex) {
      return facility;
    }

    const slots = facility.slots.map((current, currentIndex) =>
      currentIndex === slotIndex ? slot : current,
    );
    const next: StorageFacilityState = { facilityId: facility.facilityId, slots };
    return next;
  });

  return {
    ...state,
    economy: {
      ...state.economy,
      storage,
    },
  };
}

export function storeResource(state: GameState, change: StockChange): CommandResult {
  if (!isPositiveSafeInteger(change.quantity)) {
    return reject(state, 'invalid-quantity');
  }

  const located = locate(state, change);

  if (typeof located === 'string') {
    return reject(state, located);
  }

  if (located.slot.quantity > 0 && located.slot.resourceId !== change.resourceId) {
    return reject(state, 'mixed-resource');
  }

  const current = occupiedVolume(located.slot.quantity, located.resource.unitVolume);
  const added = occupiedVolume(change.quantity, located.resource.unitVolume);

  if (current === null || added === null || !Number.isSafeInteger(current + added)) {
    return reject(state, 'invalid-quantity');
  }

  if (current + added > located.slot.capacityVolume) {
    return reject(state, 'capacity-exceeded');
  }

  return {
    ok: true,
    state: replaceSlot(state, located.storageIndex, located.slotIndex, {
      ...located.slot,
      resourceId: change.resourceId,
      quantity: located.slot.quantity + change.quantity,
    }),
  };
}

/**
 * Removes quantity from one slot. This does not read or change reservation records,
 * and it is not a check against availableForNewSupply.
 */
export function consumeStored(state: GameState, change: StockChange): CommandResult {
  if (!isPositiveSafeInteger(change.quantity)) {
    return reject(state, 'invalid-quantity');
  }

  const located = locate(state, change);

  if (typeof located === 'string') {
    return reject(state, located);
  }

  if (located.slot.resourceId !== change.resourceId || located.slot.quantity < change.quantity) {
    return reject(state, 'insufficient-quantity');
  }

  const quantity = located.slot.quantity - change.quantity;

  return {
    ok: true,
    state: replaceSlot(state, located.storageIndex, located.slotIndex, {
      ...located.slot,
      resourceId: quantity === 0 ? null : change.resourceId,
      quantity,
    }),
  };
}
