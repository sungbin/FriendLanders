import { outputStore } from '../economy/output-store';
import { inboundCapacity } from '../economy/commands';
import type { Resident } from '../resident/types';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { approachDoor } from './approach';

export type StorageChoice = {
  facilityId: string;
  cell: GridCoord;
  cost: bigint;
};

/** Nearest finished storage that can still accept this resource. Slot order stays same-kind, then empty. */
export function chooseStorage(
  state: GameState,
  resident: Resident,
  resourceId: string,
  exclude: ReadonlySet<string>,
  exceptHaulTaskId?: string,
): StorageChoice | null {
  let best: StorageChoice | null = null;

  for (const storage of state.construction.facilities.map((f) => ({ facilityId: f.id }))) {
    if (exclude.has(storage.facilityId)) {
      continue;
    }

    if (acceptingSlots(state, storage.facilityId, resourceId, exceptHaulTaskId).length === 0) {
      continue;
    }

    const finished = state.construction.facilities.find(
      (facility) => facility.id === storage.facilityId,
    );

    if (finished === undefined) {
      continue;
    }

    const approach = approachDoor(state, resident.cell, finished, 'distance');

    if (approach === null) {
      continue;
    }

    if (
      best === null ||
      approach.cost < best.cost ||
      (approach.cost === best.cost && storage.facilityId < best.facilityId)
    ) {
      best = { facilityId: storage.facilityId, cell: approach.cell, cost: approach.cost };
    }
  }

  return best;
}

export function acceptingSlots(
  state: GameState,
  facilityId: string,
  resourceId: string,
  exceptHaulTaskId?: string,
): string[] {
  const finished = state.construction.facilities.find((facility) => facility.id === facilityId);
  const storage = state.economy.storage.find((item) => item.facilityId === facilityId);
  const resource = state.stage.resourceCatalog.find((item) => item.id === resourceId);

  const buf = outputStore(state, facilityId);
  const local =
    buf?.resourceId === resourceId &&
    (inboundCapacity(state, facilityId, buf.slotId, exceptHaulTaskId)?.availableIncomingVolume ??
      0) >= buf.unit
      ? [buf.slotId]
      : [];
  if (!storage) return local;
  if (finished === undefined || storage === undefined || resource === undefined) {
    return [];
  }

  const definition = state.stage.storageCatalog.find((item) => item.facilityKind === finished.kind);

  if (definition === undefined || !definition.allowedResourceIds.includes(resourceId)) {
    return local;
  }

  const same: string[] = [];
  const empty: string[] = [];

  for (const slot of storage.slots) {
    const capacity = inboundCapacity(state, facilityId, slot.id, exceptHaulTaskId);

    if (capacity === null || capacity.availableIncomingVolume < resource.unitVolume) {
      continue;
    }

    if (slot.resourceId === resourceId) {
      same.push(slot.id);
    } else if (slot.resourceId === null) {
      empty.push(slot.id);
    }
  }

  return [...local, ...same, ...empty];
}
