export type ResourceDefinition = {
  id: string;
  /** Volume of one unit. The same id always uses this value. */
  unitVolume: number;
};

/**
 * A reservation record only. `id` identifies this record, not a task.
 * No command in this slice creates or changes one.
 */
export type ResourceReservation = {
  id: string;
  resourceId: string;
  quantity: number;
};

/**
 * Space held for one haul. This is not stored goods and not a supply reservation.
 * `haulTaskId` is the haul, so the hold survives a worker change.
 */
export type InboundStorageReservation = {
  reservationId: string;
  haulTaskId: string;
  destinationFacilityId: string;
  destinationSlotId: string;
  resourceId: string;
  quantity: number;
};

export type InboundReserveRequest = {
  haulTaskId: string;
  facilityId: string;
  slotId: string;
  resourceId: string;
  quantity: number;
};

export type InboundCommitRequest = {
  reservationId: string;
  haulTaskId: string;
  quantity: number;
};

export type StorageFacilityDefinition = {
  facilityKind: string;
  slotCount: number;
  slotCapacityVolume: number;
  allowedResourceIds: readonly string[];
};

export type StorageSlotState = {
  id: string;
  resourceId: string | null;
  quantity: number;
  capacityVolume: number;
};

export type StorageFacilityState = {
  facilityId: string;
  slots: readonly StorageSlotState[];
};

export type InitialStorageStock = {
  facilityId: string;
  slotId: string;
  resourceId: string;
  quantity: number;
};

export type EconomyState = {
  cityId: string;
  storage: readonly StorageFacilityState[];
  reservations: readonly ResourceReservation[];
  inboundReservations: readonly InboundStorageReservation[];
};

export type EconomyRejection =
  | 'unknown-resource'
  | 'unknown-facility'
  | 'not-storage'
  | 'unknown-slot'
  | 'resource-not-allowed'
  | 'mixed-resource'
  | 'capacity-exceeded'
  | 'insufficient-quantity'
  | 'invalid-quantity'
  | 'already-reserved'
  | 'unknown-reservation'
  | 'reservation-mismatch';

export type StockChange = {
  facilityId: string;
  slotId: string;
  resourceId: string;
  quantity: number;
};
