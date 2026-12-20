import type { FacilityInstance } from '../construction/types';
import type { StageDefinition } from '../time/types';
import type {
  EconomyState,
  InitialStorageStock,
  ResourceDefinition,
  StorageFacilityDefinition,
  StorageFacilityState,
  StorageSlotState,
} from './types';

function isPositiveSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function requireText(value: string, label: string): void {
  if (value.trim() === '') {
    throw new RangeError(`${label} is required.`);
  }
}

function validateResources(catalog: readonly ResourceDefinition[]): Set<string> {
  const ids = new Set<string>();

  for (const resource of catalog) {
    requireText(resource.id, 'Resource id');

    if (ids.has(resource.id)) {
      throw new RangeError('Resource ids must be unique.');
    }

    if (!isPositiveSafeInteger(resource.unitVolume)) {
      throw new RangeError('Resource unitVolume must be a positive safe integer.');
    }

    ids.add(resource.id);
  }

  return ids;
}

function validateStorage(
  catalog: readonly StorageFacilityDefinition[],
  resourceIds: ReadonlySet<string>,
): void {
  const kinds = new Set<string>();

  for (const definition of catalog) {
    requireText(definition.facilityKind, 'Storage facility kind');

    if (kinds.has(definition.facilityKind)) {
      throw new RangeError('Storage facility kinds must be unique.');
    }

    if (
      !isPositiveSafeInteger(definition.slotCount) ||
      !isPositiveSafeInteger(definition.slotCapacityVolume)
    ) {
      throw new RangeError('Storage slot count and capacity must be positive safe integers.');
    }

    if (
      definition.sharedCapacityVolume !== undefined &&
      !isPositiveSafeInteger(definition.sharedCapacityVolume)
    ) {
      throw new RangeError('Shared storage capacity must be a positive safe integer.');
    }

    for (const resourceId of definition.allowedResourceIds) {
      requireText(resourceId, 'Allowed resource id');

      if (!resourceIds.has(resourceId)) {
        throw new RangeError('Storage facilities must refer to defined resources.');
      }
    }

    kinds.add(definition.facilityKind);
  }
}

function validateInitialStock(
  stocks: readonly InitialStorageStock[],
  resourceIds: ReadonlySet<string>,
): void {
  for (const stock of stocks) {
    requireText(stock.facilityId, 'Initial storage facility id');
    requireText(stock.slotId, 'Initial storage slot id');
    requireText(stock.resourceId, 'Initial storage resource id');

    if (!resourceIds.has(stock.resourceId)) {
      throw new RangeError('Initial storage must refer to defined resources.');
    }

    if (!isPositiveSafeInteger(stock.quantity)) {
      throw new RangeError('Initial storage quantity must be a positive safe integer.');
    }
  }
}

export function validateEconomyDefinition(stage: StageDefinition): void {
  requireText(stage.cityId, 'City id');
  const resourceIds = validateResources(stage.resourceCatalog);
  validateStorage(stage.storageCatalog, resourceIds);
  validateInitialStock(stage.initialStorage, resourceIds);
}

/** Deterministic slot ids for one finished facility. Later construction completion reuses this. */
export function createStorageSlots(
  facilityId: string,
  definition: StorageFacilityDefinition,
): StorageFacilityState {
  const slots: StorageSlotState[] = [];

  for (let index = 1; index <= definition.slotCount; index += 1) {
    slots.push({
      id: `${facilityId}:slot-${index}`,
      resourceId: null,
      quantity: 0,
      capacityVolume: definition.slotCapacityVolume,
    });
  }

  return definition.sharedCapacityVolume === undefined
    ? { facilityId, slots }
    : { facilityId, slots, capacityVolume: definition.sharedCapacityVolume };
}

/**
 * Slots are created only for finished facilities whose kind has a storage definition.
 * Construction orders are not facilities and are ignored here.
 */
export function createEconomy(
  stage: StageDefinition,
  facilities: readonly FacilityInstance[],
): EconomyState {
  validateEconomyDefinition(stage);
  const storage: StorageFacilityState[] = [];

  for (const facility of facilities) {
    const definition = stage.storageCatalog.find((item) => item.facilityKind === facility.kind);

    if (definition !== undefined) {
      storage.push(createStorageSlots(facility.id, definition));
    }
  }

  return {
    cityId: stage.cityId,
    storage,
    reservations: [],
    inboundReservations: [],
    inboundWaits: [],
    nextInboundWaitSequence: 1,
    recoveries: [],
    nextRecoverySerial: 1,
  };
}
