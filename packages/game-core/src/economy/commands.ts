import { outputStore, incomingOutput, localOutputHold } from './output-store';
import type { CommandResult, GameState } from '../time/types';
import type {
  EconomyRejection,
  InboundCommitRequest,
  InboundReserveRequest,
  InboundStorageReservation,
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

function slotReservations(
  state: GameState,
  facilityId: string,
  slotId: string,
): readonly InboundStorageReservation[] {
  return state.economy.inboundReservations.filter(
    (reservation) =>
      reservation.destinationFacilityId === facilityId && reservation.destinationSlotId === slotId,
  );
}

function reservedIncomingVolume(
  state: GameState,
  facilityId: string,
  slotId: string,
  exceptHaulTaskId?: string,
): number | null {
  return reservedVolume(
    state,
    slotReservations(state, facilityId, slotId),
    exceptHaulTaskId,
  );
}

function reservedVolume(
  state: GameState,
  reservations: readonly InboundStorageReservation[],
  exceptHaulTaskId?: string,
): number | null {
  let total = 0;

  for (const reservation of reservations) {
    if (exceptHaulTaskId !== undefined && reservation.haulTaskId === exceptHaulTaskId) {
      continue;
    }

    const resource = state.stage.resourceCatalog.find((item) => item.id === reservation.resourceId);
    const volume =
      resource === undefined ? null : occupiedVolume(reservation.quantity, resource.unitVolume);

    if (volume === null || !Number.isSafeInteger(total + volume)) {
      return null;
    }

    total += volume;
  }

  return total;
}

function storageDefinition(state: GameState, facilityId: string) {
  const finished = state.construction.facilities.find((item) => item.id === facilityId);
  return finished === undefined
    ? undefined
    : state.stage.storageCatalog.find((item) => item.facilityKind === finished.kind);
}

/** Shared warehouse volume, or null when each slot keeps its own cap. */
export function sharedCapacityVolume(state: GameState, facilityId: string): number | null {
  const storage = state.economy.storage.find((item) => item.facilityId === facilityId);
  if (storage?.capacityVolume !== undefined) {
    return storage.capacityVolume;
  }

  return storageDefinition(state, facilityId)?.sharedCapacityVolume ?? null;
}

function slotStoredVolume(state: GameState, slot: StorageSlotState): number | null {
  if (slot.quantity === 0) {
    return 0;
  }

  const storedResource =
    slot.resourceId === null
      ? undefined
      : state.stage.resourceCatalog.find((item) => item.id === slot.resourceId);
  return storedResource === undefined
    ? null
    : occupiedVolume(slot.quantity, storedResource.unitVolume);
}

function facilityStoredVolume(state: GameState, facilityId: string): number | null {
  const storage = state.economy.storage.find((item) => item.facilityId === facilityId);
  if (storage === undefined) {
    return null;
  }

  let total = 0;
  for (const slot of storage.slots) {
    const stored = slotStoredVolume(state, slot);
    if (stored === null || !Number.isSafeInteger(total + stored)) {
      return null;
    }
    total += stored;
  }

  return total;
}

/** One remaining volume for a shared warehouse. Slot queries must not multiply this. */
export function sharedAvailableVolume(
  state: GameState,
  facilityId: string,
  exceptHaulTaskId?: string,
): number | null {
  const shared = sharedCapacityVolume(state, facilityId);
  if (shared === null) {
    return null;
  }

  const stored = facilityStoredVolume(state, facilityId);
  const reserved = reservedVolume(
    state,
    state.economy.inboundReservations.filter(
      (reservation) => reservation.destinationFacilityId === facilityId,
    ),
    exceptHaulTaskId,
  );

  if (stored === null || reserved === null || !Number.isSafeInteger(stored + reserved)) {
    return null;
  }

  const available = shared - stored - reserved;
  return available > 0 ? available : 0;
}

/** Stored volume, reserved inbound volume, and the volume still open for a new hold. */
export function inboundCapacity(
  state: GameState,
  facilityId: string,
  slotId: string,
  exceptHaulTaskId?: string,
): {
  storedVolume: number;
  reservedIncomingVolume: number;
  availableIncomingVolume: number;
} | null {
  if (slotId === facilityId + ':output') {
    const buf = outputStore(state, facilityId);
    if (!buf) return null;
    const reserved =
      incomingOutput(state, facilityId, exceptHaulTaskId) + localOutputHold(state, facilityId);
    return {
      storedVolume: buf.quantity * buf.unit,
      reservedIncomingVolume: reserved * buf.unit,
      availableIncomingVolume: (buf.capacity - buf.quantity - reserved) * buf.unit,
    };
  }
  const storage = state.economy.storage.find((item) => item.facilityId === facilityId);
  const slot = storage?.slots.find((item) => item.id === slotId);

  if (slot === undefined) {
    return null;
  }

  const stored = slotStoredVolume(state, slot);
  const reserved = reservedIncomingVolume(state, facilityId, slotId, exceptHaulTaskId);

  if (stored === null || reserved === null || !Number.isSafeInteger(stored + reserved)) {
    return null;
  }

  const sharedAvailable = sharedAvailableVolume(state, facilityId, exceptHaulTaskId);
  const available =
    sharedAvailable === null ? slot.capacityVolume - stored - reserved : sharedAvailable;

  return {
    storedVolume: stored,
    reservedIncomingVolume: reserved,
    availableIncomingVolume: available > 0 ? available : 0,
  };
}

function replaceReservations(
  state: GameState,
  inboundReservations: readonly InboundStorageReservation[],
): GameState {
  return {
    ...state,
    economy: {
      ...state.economy,
      inboundReservations,
    },
  };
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
    const next: StorageFacilityState =
      facility.capacityVolume === undefined
        ? { facilityId: facility.facilityId, slots }
        : { facilityId: facility.facilityId, slots, capacityVolume: facility.capacityVolume };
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

  if (located.slot.resourceId !== null && located.slot.resourceId !== change.resourceId) {
    return reject(state, 'mixed-resource');
  }

  const held = slotReservations(state, change.facilityId, change.slotId);

  if (held.some((reservation) => reservation.resourceId !== change.resourceId)) {
    return reject(state, 'mixed-resource');
  }

  const added = occupiedVolume(change.quantity, located.resource.unitVolume);
  const capacity = inboundCapacity(state, change.facilityId, change.slotId);

  if (added === null || capacity === null) {
    return reject(state, 'invalid-quantity');
  }

  if (added > capacity.availableIncomingVolume) {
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
  const stillHeld = slotReservations(state, change.facilityId, change.slotId).length > 0;

  return {
    ok: true,
    state: replaceSlot(state, located.storageIndex, located.slotIndex, {
      ...located.slot,
      resourceId: quantity === 0 && !stillHeld ? null : change.resourceId,
      quantity,
    }),
  };
}

function clearBindingIfIdle(state: GameState, facilityId: string, slotId: string): GameState {
  const storageIndex = state.economy.storage.findIndex((item) => item.facilityId === facilityId);
  const storage = storageIndex < 0 ? undefined : state.economy.storage[storageIndex];
  const slotIndex = storage?.slots.findIndex((item) => item.id === slotId) ?? -1;
  const slot = slotIndex < 0 ? undefined : storage?.slots[slotIndex];

  if (slot === undefined || slot.quantity > 0 || slot.resourceId === null) {
    return state;
  }

  if (slotReservations(state, facilityId, slotId).length > 0) {
    return state;
  }

  return replaceSlot(state, storageIndex, slotIndex, { ...slot, resourceId: null });
}

/** Holds inbound space for one haul trip. Stock quantities stay unchanged. */
export function reserveInboundStorage(
  state: GameState,
  request: InboundReserveRequest,
): CommandResult {
  if (!isPositiveSafeInteger(request.quantity) || request.haulTaskId.trim() === '') {
    return reject(state, 'invalid-quantity');
  }

  if (state.economy.inboundReservations.some((item) => item.haulTaskId === request.haulTaskId)) {
    return reject(state, 'already-reserved');
  }

  if (request.slotId === request.facilityId + ':output') {
    const buf = outputStore(state, request.facilityId);
    if (!buf || buf.resourceId !== request.resourceId) return reject(state, 'resource-not-allowed');
    if (
      buf.quantity +
        incomingOutput(state, request.facilityId) +
        localOutputHold(state, request.facilityId) +
        request.quantity >
      buf.capacity
    )
      return reject(state, 'capacity-exceeded');
    return {
      ok: true,
      state: replaceReservations(state, [
        ...state.economy.inboundReservations,
        {
          reservationId: 'inbound-' + request.haulTaskId,
          haulTaskId: request.haulTaskId,
          destinationFacilityId: request.facilityId,
          destinationSlotId: request.slotId,
          resourceId: request.resourceId,
          quantity: request.quantity,
        },
      ]),
    };
  }
  const located = locate(state, {
    facilityId: request.facilityId,
    slotId: request.slotId,
    resourceId: request.resourceId,
    quantity: request.quantity,
  });

  if (typeof located === 'string') {
    return reject(state, located);
  }

  if (located.slot.resourceId !== null && located.slot.resourceId !== request.resourceId) {
    return reject(state, 'mixed-resource');
  }

  const held = slotReservations(state, request.facilityId, request.slotId);

  if (held.some((reservation) => reservation.resourceId !== request.resourceId)) {
    return reject(state, 'mixed-resource');
  }

  const added = occupiedVolume(request.quantity, located.resource.unitVolume);
  const capacity = inboundCapacity(state, request.facilityId, request.slotId);

  if (added === null || capacity === null) {
    return reject(state, 'invalid-quantity');
  }

  if (added > capacity.availableIncomingVolume) {
    return reject(state, 'capacity-exceeded');
  }

  const reservation: InboundStorageReservation = {
    reservationId: `inbound-${request.haulTaskId}`,
    haulTaskId: request.haulTaskId,
    destinationFacilityId: request.facilityId,
    destinationSlotId: request.slotId,
    resourceId: request.resourceId,
    quantity: request.quantity,
  };
  const withHold = replaceReservations(state, [...state.economy.inboundReservations, reservation]);

  if (located.slot.resourceId === request.resourceId) {
    return { ok: true, state: withHold };
  }

  return {
    ok: true,
    state: replaceSlot(withHold, located.storageIndex, located.slotIndex, {
      ...located.slot,
      resourceId: request.resourceId,
    }),
  };
}

/** Drops one hold. A missing id leaves stock and other holds untouched. */
export function releaseInboundStorageReservation(
  state: GameState,
  reservationId: string,
): CommandResult {
  const reservation = state.economy.inboundReservations.find(
    (item) => item.reservationId === reservationId,
  );

  if (reservation === undefined) {
    return reject(state, 'unknown-reservation');
  }

  const removed = replaceReservations(
    state,
    state.economy.inboundReservations.filter((item) => item.reservationId !== reservationId),
  );

  return {
    ok: true,
    state: clearBindingIfIdle(
      removed,
      reservation.destinationFacilityId,
      reservation.destinationSlotId,
    ),
  };
}

/**
 * Stores the reserved quantity and releases that hold together.
 * A repeated call finds no hold and does not store again.
 */
export function commitInboundStorage(
  state: GameState,
  request: InboundCommitRequest,
): CommandResult {
  if (!isPositiveSafeInteger(request.quantity)) {
    return reject(state, 'invalid-quantity');
  }

  const reservation = state.economy.inboundReservations.find(
    (item) => item.reservationId === request.reservationId,
  );

  if (reservation === undefined) {
    return reject(state, 'unknown-reservation');
  }

  if (reservation.haulTaskId !== request.haulTaskId || reservation.quantity !== request.quantity) {
    return reject(state, 'reservation-mismatch');
  }

  const id = reservation.destinationFacilityId;
  if (reservation.destinationSlotId === id + ':output') {
    const buf = outputStore(state, id);
    if (!buf || buf.resourceId !== reservation.resourceId)
      return reject(state, 'resource-not-allowed');
    if (buf.quantity + incomingOutput(state, id) + localOutputHold(state, id) > buf.capacity)
      return reject(state, 'capacity-exceeded');
    const released = replaceReservations(
      state,
      state.economy.inboundReservations.filter((h) => h !== reservation),
    );
    const outputBuffer = [
      ...state.production.outputBuffer.filter(
        (b) => b.facilityId !== id || b.resourceId !== buf.resourceId,
      ),
      { facilityId: id, resourceId: buf.resourceId, quantity: buf.quantity + request.quantity },
    ];
    return { ok: true, state: { ...released, production: { ...state.production, outputBuffer } } };
  }
  const located = locate(state, {
    facilityId: reservation.destinationFacilityId,
    slotId: reservation.destinationSlotId,
    resourceId: reservation.resourceId,
    quantity: request.quantity,
  });

  if (typeof located === 'string') {
    return reject(state, located);
  }

  if (located.slot.resourceId !== reservation.resourceId) {
    return reject(state, 'reservation-mismatch');
  }

  const added = occupiedVolume(request.quantity, located.resource.unitVolume);
  const stored =
    located.slot.quantity === 0
      ? 0
      : occupiedVolume(located.slot.quantity, located.resource.unitVolume);

  if (added === null || stored === null || !Number.isSafeInteger(stored + added)) {
    return reject(state, 'invalid-quantity');
  }

  const shared = sharedCapacityVolume(state, reservation.destinationFacilityId);
  const facilityStored =
    shared === null ? stored : facilityStoredVolume(state, reservation.destinationFacilityId);

  if (facilityStored === null) {
    return reject(state, 'invalid-quantity');
  }

  if (facilityStored + added > (shared ?? located.slot.capacityVolume)) {
    return reject(state, 'capacity-exceeded');
  }

  const storedState = replaceSlot(state, located.storageIndex, located.slotIndex, {
    ...located.slot,
    resourceId: reservation.resourceId,
    quantity: located.slot.quantity + request.quantity,
  });

  return {
    ok: true,
    state: replaceReservations(
      storedState,
      storedState.economy.inboundReservations.filter(
        (item) => item.reservationId !== reservation.reservationId,
      ),
    ),
  };
}
