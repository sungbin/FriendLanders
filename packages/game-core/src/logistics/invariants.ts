import { queryTrees } from '../forestry/query';
import { outputStore } from '../economy/output-store';
import { inboundCapacity, sharedAvailableVolume, sharedCapacityVolume } from '../economy/commands';
import { edibleSupply } from '../food/sources';
import type { GameState } from '../time/types';

export type LogisticsViolation = {
  id: string;
  detail: string;
  gameMinute: number;
  haulTaskId: string | null;
  residentId: string | null;
  reservationId: string | null;
  waitingSequence: number | null;
  slotId: string | null;
  resourceId: string | null;
};

/** Reports INV-LOG breaches. This does not delete or repair state. */
export function checkLogisticsInvariants(state: GameState): LogisticsViolation[] {
  const found: LogisticsViolation[] = [];
  const minute = (state.time.day - 1) * state.stage.ticksPerDay + state.time.minuteOfDay;

  const report = (
    id: string,
    detail: string,
    fields: Partial<Omit<LogisticsViolation, 'id' | 'detail' | 'gameMinute'>> = {},
  ): void => {
    found.push({
      id,
      detail,
      gameMinute: minute,
      haulTaskId: fields.haulTaskId ?? null,
      residentId: fields.residentId ?? null,
      reservationId: fields.reservationId ?? null,
      waitingSequence: fields.waitingSequence ?? null,
      slotId: fields.slotId ?? null,
      resourceId: fields.resourceId ?? null,
    });
  };

  const haulIds = liveHaulIds(state);

  for (const reservation of state.economy.inboundReservations) {
    if (!haulIds.has(reservation.haulTaskId)) {
      report('INV-LOG-001', 'Inbound reservation has no live haul.', {
        haulTaskId: reservation.haulTaskId,
        reservationId: reservation.reservationId,
        slotId: reservation.destinationSlotId,
        resourceId: reservation.resourceId,
      });
    }
  }

  const reservationCounts = new Map<string, number>();

  for (const reservation of state.economy.inboundReservations) {
    reservationCounts.set(
      reservation.haulTaskId,
      (reservationCounts.get(reservation.haulTaskId) ?? 0) + 1,
    );
  }

  for (const [haulTaskId, count] of reservationCounts) {
    if (count > 1) {
      report('INV-LOG-005', 'One haul holds more than one inbound reservation.', { haulTaskId });
    }
  }

  for (const wait of state.economy.inboundWaits) {
    if (!haulIds.has(wait.haulTaskId)) {
      report('INV-LOG-002', 'Inbound wait has no live haul.', {
        haulTaskId: wait.haulTaskId,
        waitingSequence: wait.waitingSequence,
        resourceId: wait.resourceId,
      });
    }

    if (state.economy.inboundReservations.some((item) => item.haulTaskId === wait.haulTaskId)) {
      report('INV-LOG-006', 'A haul still has both a wait and a reservation.', {
        haulTaskId: wait.haulTaskId,
        waitingSequence: wait.waitingSequence,
      });
    }

    const occupant = occupantOf(state, wait.haulTaskId);

    if (occupant !== null && !acquired(state, occupant) && !hasOpenSlot(state, wait.resourceId)) {
      report('INV-LOG-010', 'An unacquired wait with no open slot still holds a worker.', {
        haulTaskId: wait.haulTaskId,
        residentId: occupant,
        waitingSequence: wait.waitingSequence,
        resourceId: wait.resourceId,
      });
    }

    if (
      occupant !== null &&
      carriesFor(state, occupant) > 0 &&
      !reservationCounts.has(wait.haulTaskId)
    ) {
      report('INV-LOG-007', 'A waiting haul already has a carry.', {
        haulTaskId: wait.haulTaskId,
        residentId: occupant,
        waitingSequence: wait.waitingSequence,
      });
    }
  }

  for (const f of state.construction.facilities) {
    const b = outputStore(state, f.id);
    if (!b) continue;
    const cap = inboundCapacity(state, f.id, b.slotId);
    if (cap && cap.availableIncomingVolume < 0)
      report('INV-LOG-003', 'Output and held stock exceed output capacity.', {
        slotId: b.slotId,
        resourceId: b.resourceId,
      });
  }
  for (const storage of state.economy.storage) {
    const shared = sharedCapacityVolume(state, storage.facilityId);
    if (shared !== null) {
      const stored = storage.slots.reduce((sum, slot) => {
        const capacity = inboundCapacity(state, storage.facilityId, slot.id);
        return sum + (capacity?.storedVolume ?? 0);
      }, 0);
      const reserved = state.economy.inboundReservations
        .filter((reservation) => reservation.destinationFacilityId === storage.facilityId)
        .reduce((sum, reservation) => {
          const resource = state.stage.resourceCatalog.find(
            (item) => item.id === reservation.resourceId,
          );
          return sum + reservation.quantity * (resource?.unitVolume ?? 0);
        }, 0);
      if (stored + reserved > shared || sharedAvailableVolume(state, storage.facilityId) === null) {
        report('INV-LOG-003', 'Stored volume plus reservations exceed shared warehouse capacity.', {
          slotId: storage.facilityId,
        });
      }
    }

    for (const slot of storage.slots) {
      const capacity = inboundCapacity(state, storage.facilityId, slot.id);

      if (
        shared === null &&
        capacity !== null &&
        capacity.storedVolume + capacity.reservedIncomingVolume > slot.capacityVolume
      ) {
        report('INV-LOG-003', 'Stored volume plus reservations exceed slot capacity.', {
          slotId: slot.id,
          resourceId: slot.resourceId,
        });
      }

      for (const reservation of state.economy.inboundReservations) {
        if (
          reservation.destinationSlotId === slot.id &&
          slot.resourceId !== null &&
          slot.resourceId !== reservation.resourceId
        ) {
          report('INV-LOG-004', 'A slot reservation disagrees with the stored resource.', {
            haulTaskId: reservation.haulTaskId,
            reservationId: reservation.reservationId,
            slotId: slot.id,
            resourceId: reservation.resourceId,
          });
        }
      }
    }
  }

  for (const haul of state.logistics.hauls) {
    const moduleResident = occupantOf(state, haul.id);

    if (haul.residentId !== moduleResident) {
      report(
        'INV-LOG-012',
        `Haul record occupancy ${haul.residentId} disagrees with module ${moduleResident}.`,
        {
          haulTaskId: haul.id,
          residentId: haul.residentId ?? moduleResident,
        },
      );
    }
  }

  for (const resident of state.residents) {
    const posts = occupiedBy(state, resident.id);

    if (posts > 1) {
      report('INV-LOG-012', 'A resident occupies more than one haul or work task.', {
        residentId: resident.id,
      });
    }
  }

  for (const deceased of state.food.deceased) {
    if (occupiedBy(state, deceased.residentId) > 0) {
      report('INV-LOG-011', 'A dead resident still occupies work.', {
        residentId: deceased.residentId,
      });
    }
  }

  for (const carry of state.logistics.carries) {
    const owner = state.residents.find((resident) => resident.id === carry.residentId);

    if (owner === undefined) {
      report('INV-LOG-008', 'Hauled goods have no living owner.', {
        residentId: carry.residentId,
        resourceId: carry.resourceId,
      });
      continue;
    }

    if (carryOwnerHaul(state, carry.residentId) === null) {
      report('INV-LOG-006', 'A carry remains after its haul ended.', {
        residentId: carry.residentId,
        resourceId: carry.resourceId,
      });
    }
  }

  for (const goods of state.economy.recoveries) {
    if (goods.quantity < 0) {
      report('INV-LOG-014', 'Recovery quantity is negative.', { resourceId: goods.resourceId });
    }
  }

  const foods = new Set(state.stage.foodCatalog.map((food) => food.resourceId));
  let carriedFood = 0;

  for (const resourceId of foods) {
    carriedFood += carriesForResource(state, resourceId);
    carriedFood += state.economy.recoveries
      .filter((goods) => goods.resourceId === resourceId)
      .reduce((sum, goods) => sum + goods.quantity, 0);
  }

  if (carriedFood > 0 && edibleSupply(state) > accessibleFood(state)) {
    report('INV-LOG-013', 'Edible supply counts food that is only carried or recoverable.');
  }

  return found;
}

function liveHaulIds(state: GameState): Set<string> {
  const ids = new Set<string>();
  for (const work of state.production.work) for (const id of work.trips ?? []) ids.add(id);

  for (const activity of state.logistics.activities) {
    ids.add(activity.id);
  }

  for (const haul of state.logistics.recoveryHauls) {
    ids.add(haul.id);
  }

  for (const task of state.forestry.tasks) {
    ids.add(task.id);
  }

  for (const task of state.agriculture.tasks) {
    if (task.haulTaskId !== null) {
      ids.add(task.haulTaskId);
    }
  }

  for (const task of state.production.tasks) {
    ids.add(task.id);
  }

  return ids;
}

function carryOwnerHaul(state: GameState, residentId: string): string | null {
  return (
    state.logistics.activities.find((activity) => activity.residentId === residentId)?.id ??
    state.logistics.recoveryHauls.find((haul) => haul.residentId === residentId)?.id ??
    state.forestry.tasks.find((task) => task.residentId === residentId)?.id ??
    state.agriculture.tasks.find((task) => task.residentId === residentId)?.haulTaskId ??
    state.production.tasks.find((task) => task.residentId === residentId)?.id ??
    state.constructionProgress.tasks.find((task) => task.residentId === residentId)?.orderId ??
    null
  );
}

function occupantOf(state: GameState, haulTaskId: string): string | null {
  return (
    state.logistics.activities.find((activity) => activity.id === haulTaskId)?.residentId ??
    state.logistics.recoveryHauls.find((haul) => haul.id === haulTaskId)?.residentId ??
    state.forestry.tasks.find((task) => task.id === haulTaskId)?.residentId ??
    state.production.tasks.find((task) => task.id === haulTaskId)?.residentId ??
    state.agriculture.tasks.find((task) => task.haulTaskId === haulTaskId)?.residentId ??
    null
  );
}

function occupiedBy(state: GameState, residentId: string): number {
  return (
    state.logistics.activities.filter((activity) => activity.residentId === residentId).length +
    state.logistics.recoveryHauls.filter((haul) => haul.residentId === residentId).length +
    state.forestry.tasks.filter((task) => task.residentId === residentId).length +
    state.agriculture.tasks.filter((task) => task.residentId === residentId).length +
    state.production.tasks.filter((task) => task.residentId === residentId).length +
    state.constructionProgress.tasks.filter((task) => task.residentId === residentId).length +
    state.food.tasks.filter((task) => task.residentId === residentId).length
  );
}

function acquired(state: GameState, residentId: string): boolean {
  return carriesFor(state, residentId) > 0;
}

function carriesFor(state: GameState, residentId: string): number {
  return (
    state.logistics.carries.filter((carry) => carry.residentId === residentId).length +
    state.forestry.carries.filter((carry) => carry.residentId === residentId).length +
    state.agriculture.carries.filter((carry) => carry.residentId === residentId).length +
    state.production.carries.filter((carry) => carry.residentId === residentId).length +
    state.constructionProgress.carries.filter((carry) => carry.residentId === residentId).length
  );
}

function carriesForResource(state: GameState, resourceId: string): number {
  return (
    state.logistics.carries
      .filter((carry) => carry.resourceId === resourceId)
      .reduce((sum, carry) => sum + carry.quantity, 0) +
    state.forestry.carries
      .filter((carry) => carry.resourceId === resourceId)
      .reduce((sum, carry) => sum + carry.quantity, 0) +
    state.agriculture.carries
      .filter((carry) => carry.resourceId === resourceId)
      .reduce((sum, carry) => sum + carry.quantity, 0) +
    state.production.carries
      .filter((carry) => carry.resourceId === resourceId)
      .reduce((sum, carry) => sum + carry.quantity, 0)
  );
}

function hasOpenSlot(state: GameState, resourceId: string): boolean {
  if (
    state.construction.facilities.some((f) => {
      const b = outputStore(state, f.id);
      return (
        b?.resourceId === resourceId &&
        (inboundCapacity(state, f.id, b.slotId)?.availableIncomingVolume ?? 0) >= b.unit
      );
    })
  )
    return true;
  return state.economy.storage.some((storage) =>
    storage.slots.some((slot) => {
      const capacity = inboundCapacity(state, storage.facilityId, slot.id);

      if (capacity === null || capacity.availableIncomingVolume <= 0) {
        return false;
      }

      return slot.resourceId === null || slot.resourceId === resourceId;
    }),
  );
}

function accessibleFood(state: GameState): number {
  const foods = new Set(state.stage.foodCatalog.map((food) => food.resourceId));
  const onsite = queryTrees(state).reduce(
    (sum, t) => sum + (t.fruitResourceId && foods.has(t.fruitResourceId) ? t.fruitCount : 0),
    0,
  );
  let total =
    onsite +
    state.production.outputBuffer
      .filter((b) => foods.has(b.resourceId))
      .reduce((n, b) => n + b.quantity, 0);

  for (const storage of state.economy.storage) {
    for (const slot of storage.slots) {
      if (slot.resourceId !== null && foods.has(slot.resourceId)) {
        total += slot.quantity;
      }
    }
  }

  return total;
}
