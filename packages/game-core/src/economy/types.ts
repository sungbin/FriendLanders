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
  | 'invalid-quantity';

export type StockChange = {
  facilityId: string;
  slotId: string;
  resourceId: string;
  quantity: number;
};
