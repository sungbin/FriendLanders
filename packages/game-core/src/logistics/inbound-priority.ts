import { outputStore } from '../economy/output-store';
import { readyForPost } from '../labor/workplace';
import { freeToAssign } from '../life/query';
import { inboundCapacity, sharedCapacityVolume } from '../economy/commands';
import type { Resident } from '../resident/types';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { bestApproach, cellKey } from './approach';
import type { InboundWait } from '../economy/types';

function warehouseOnly(state: GameState, id: string) {
  return (
    state.production.tasks.some((t) => t.id === id && t.direction === 'output') ||
    state.logistics.recoveryHauls.some((h) => h.id === id && h.transfer)
  );
}
type Room = {
  local?: boolean;
  kind: string | null;
  available: number;
  allowed: readonly string[];
  poolId?: string;
};

/**
 * True when this haul cannot place its goods after earlier executable waits
 * have taken the compatible slots. An earlier wait that has no source, no
 * path, or no worker does not take capacity and does not lose its sequence.
 */
export function earlierWaitHoldsSlot(
  state: GameState,
  haulTaskId: string,
  resourceId: string,
  quantity: number,
): boolean {
  const own = state.economy.inboundWaits.find((wait) => wait.haulTaskId === haulTaskId);
  const ownSequence = own?.waitingSequence ?? Number.POSITIVE_INFINITY;
  const rooms = roomsOf(state);
  const pool = freeWorkers(state);
  const sources = new Map<string, number>();
  const ordered = [...state.economy.inboundWaits]
    .filter(
      (wait) =>
        wait.cityId === state.economy.cityId &&
        state.economy.inboundReservations.every(
          (reservation) => reservation.haulTaskId !== wait.haulTaskId,
        ),
    )
    .sort((left, right) => left.waitingSequence - right.waitingSequence);

  for (const wait of ordered) {
    if (wait.haulTaskId === haulTaskId) {
      return !place(
        rooms,
        resourceId,
        quantity,
        unitVolume(state, resourceId),
        warehouseOnly(state, haulTaskId),
      );
    }

    if (wait.waitingSequence < ownSequence && executable(state, wait, rooms, pool, sources)) {
      place(
        rooms,
        wait.resourceId,
        wait.quantity,
        unitVolume(state, wait.resourceId),
        warehouseOnly(state, wait.haulTaskId),
      );
    }
  }

  return !place(
    rooms,
    resourceId,
    quantity,
    unitVolume(state, resourceId),
    warehouseOnly(state, haulTaskId),
  );
}

function executable(
  state: GameState,
  wait: InboundWait,
  rooms: Room[],
  pool: string[],
  sources: Map<string, number>,
): boolean {
  const source = sourceCell(state, wait);
  const stock = sourceStock(state, wait);

  if (source === null || stock === null) {
    return false;
  }

  const left = sources.get(stock.key) ?? stock.available;

  if (left < wait.quantity) {
    return false;
  }

  const trial = rooms.map((room) => ({ ...room }));

  if (
    !place(
      trial,
      wait.resourceId,
      wait.quantity,
      unitVolume(state, wait.resourceId),
      warehouseOnly(state, wait.haulTaskId),
    )
  ) {
    return false;
  }

  if (!claimWorker(state, wait, source, pool)) {
    return false;
  }

  sources.set(stock.key, left - wait.quantity);
  return true;
}

function claimWorker(
  state: GameState,
  wait: InboundWait,
  source: GridCoord,
  pool: string[],
): boolean {
  const occupant = occupantOf(state, wait.haulTaskId);

  if (occupant !== null) {
    const resident = state.residents.find((item) => item.id === occupant);
    return (
      resident !== undefined &&
      reachable(state, resident, source) &&
      reachesStorage(state, resident, wait.resourceId)
    );
  }

  const index = pool.findIndex((id) => {
    const resident = state.residents.find((item) => item.id === id);
    return (
      resident !== undefined &&
      canPerform(state, id, wait.haulTaskId) &&
      reachable(state, resident, source) &&
      reachesStorage(state, resident, wait.resourceId)
    );
  });

  if (index < 0) {
    return false;
  }

  pool.splice(index, 1);
  return true;
}

/** A pre-acquisition wait with nowhere to put its goods, or behind a wait that can. */
export function inboundAssignmentBlocked(state: GameState, haulTaskId: string): boolean {
  const wait = state.economy.inboundWaits.find((item) => item.haulTaskId === haulTaskId);

  if (
    wait === undefined ||
    state.economy.inboundReservations.some((reservation) => reservation.haulTaskId === haulTaskId)
  ) {
    return false;
  }

  return earlierWaitHoldsSlot(state, haulTaskId, wait.resourceId, wait.quantity);
}

function roomsOf(state: GameState): Room[] {
  const rooms: Room[] = [];
  for (const f of state.construction.facilities) {
    const b = outputStore(state, f.id);
    if (b)
      rooms.push({
        local: true,
        kind: b.resourceId,
        allowed: [b.resourceId],
        available: inboundCapacity(state, f.id, b.slotId)?.availableIncomingVolume ?? 0,
      });
  }

  for (const storage of state.economy.storage) {
    const finished = state.construction.facilities.find(
      (facility) => facility.id === storage.facilityId,
    );

    if (finished === undefined) {
      continue;
    }

    const definition = state.stage.storageCatalog.find(
      (item) => item.facilityKind === finished.kind,
    );

    if (definition === undefined) {
      continue;
    }

    const shared = sharedCapacityVolume(state, storage.facilityId);

    for (const slot of storage.slots) {
      const capacity = inboundCapacity(state, storage.facilityId, slot.id);

      if (capacity === null) {
        continue;
      }

      rooms.push({
        kind: slot.resourceId,
        available: capacity.availableIncomingVolume,
        allowed: definition.allowedResourceIds,
        ...(shared === null ? {} : { poolId: storage.facilityId }),
      });
    }
  }

  return rooms;
}

function place(
  rooms: Room[],
  resourceId: string,
  quantity: number,
  unit: number,
  publicOnly: boolean,
): boolean {
  const need = quantity * unit;
  const order = [...rooms].sort((left, right) => {
    const leftSame = left.kind === resourceId ? 0 : 1;
    const rightSame = right.kind === resourceId ? 0 : 1;
    return leftSame - rightSame;
  });

  for (const room of order) {
    if ((publicOnly && room.local) || !room.allowed.includes(resourceId)) {
      continue;
    }

    if (room.kind !== null && room.kind !== resourceId) {
      continue;
    }

    if (room.available < need) {
      continue;
    }

    if (room.poolId === undefined) {
      room.available -= need;
    } else {
      const left = room.available - need;
      for (const peer of rooms) {
        if (peer.poolId === room.poolId) {
          peer.available = left;
        }
      }
    }

    if (room.kind === null) {
      room.kind = resourceId;
    }

    return true;
  }

  return false;
}

function unitVolume(state: GameState, resourceId: string): number {
  return (
    state.stage.resourceCatalog.find((resource) => resource.id === resourceId)?.unitVolume ?? 1
  );
}

function freeWorkers(state: GameState): string[] {
  const occupied = new Set<string>();

  for (const id of occupantIds(state)) {
    occupied.add(id);
  }

  return state.residents
    .filter((resident) => resident.status === 'idle' && !occupied.has(resident.id))
    .map((resident) => resident.id);
}

function occupantIds(state: GameState): string[] {
  return [
    ...state.logistics.activities.map((item) => item.residentId),
    ...state.logistics.recoveryHauls.map((item) => item.residentId),
    ...state.forestry.tasks.map((item) => item.residentId),
    ...state.agriculture.tasks.map((item) => item.residentId),
    ...state.production.tasks.map((item) => item.residentId),
    ...state.constructionProgress.tasks.map((item) => item.residentId),
    ...state.food.tasks.map((item) => item.residentId),
  ].filter((id): id is string => id !== null);
}

function occupantOf(state: GameState, haulTaskId: string): string | null {
  return (
    state.logistics.activities.find((item) => item.id === haulTaskId)?.residentId ??
    state.logistics.recoveryHauls.find((item) => item.id === haulTaskId)?.residentId ??
    state.forestry.tasks.find((item) => item.id === haulTaskId)?.residentId ??
    state.production.tasks.find((item) => item.id === haulTaskId)?.residentId ??
    state.agriculture.tasks.find((item) => item.haulTaskId === haulTaskId)?.residentId ??
    null
  );
}

function sourceCell(state: GameState, wait: InboundWait): GridCoord | null {
  const forestry = state.forestry.tasks.find((task) => task.id === wait.haulTaskId);

  if (forestry !== undefined) {
    if (forestry.purpose === 'pick' || forestry.purpose === 'fell') {
      const tree = state.forestry.trees.find((item) => item.id === forestry.treeId);
      return tree === undefined ? null : { x: tree.x, y: tree.y };
    }

    if (forestry.yieldId !== null) {
      const pile = state.forestry.yields.find((item) => item.id === forestry.yieldId);
      return pile === undefined || pile.quantity <= 0 ? null : { x: pile.x, y: pile.y };
    }

    return { x: forestry.x, y: forestry.y };
  }

  const activity = state.logistics.activities.find((item) => item.id === wait.haulTaskId);

  if (activity !== undefined) {
    const source = state.logistics.sources.find((item) => item.id === activity.sourceId);
    return source === undefined || source.quantity < wait.quantity
      ? null
      : { x: source.x, y: source.y };
  }

  const recovery = state.logistics.recoveryHauls.find((item) => item.id === wait.haulTaskId);

  if (recovery !== undefined) {
    const goods = state.economy.recoveries.find((item) => item.id === recovery.recoveryId);
    return goods === undefined || goods.quantity < wait.quantity
      ? null
      : { x: goods.x, y: goods.y };
  }

  const plot = state.agriculture.tasks.find((item) => item.haulTaskId === wait.haulTaskId);

  if (plot !== undefined) {
    const field = state.agriculture.plots.find((item) => item.id === plot.plotId);
    return field === undefined ? null : { x: field.x, y: field.y };
  }

  const produced = state.production.tasks.find((item) => item.id === wait.haulTaskId);

  if (produced !== undefined) {
    const facility = state.construction.facilities.find((item) => item.id === produced.facilityId);
    return facility === undefined ? null : { x: facility.anchor.x, y: facility.anchor.y };
  }

  return null;
}

function sourceStock(
  state: GameState,
  wait: InboundWait,
): { key: string; available: number } | null {
  const forestry = state.forestry.tasks.find((task) => task.id === wait.haulTaskId);

  if (forestry !== undefined) {
    if (forestry.yieldId !== null) {
      const pile = state.forestry.yields.find((item) => item.id === forestry.yieldId);
      return pile === undefined ? null : { key: `pile:${pile.id}`, available: pile.quantity };
    }

    return forestry.treeId === null
      ? null
      : { key: `tree:${forestry.treeId}:${forestry.purpose}`, available: 1 };
  }

  const activity = state.logistics.activities.find((item) => item.id === wait.haulTaskId);

  if (activity !== undefined) {
    const source = state.logistics.sources.find((item) => item.id === activity.sourceId);
    return source === undefined ? null : { key: `source:${source.id}`, available: source.quantity };
  }

  const recovery = state.logistics.recoveryHauls.find((item) => item.id === wait.haulTaskId);

  if (recovery !== undefined) {
    const goods = state.economy.recoveries.find((item) => item.id === recovery.recoveryId);
    return goods === undefined ? null : { key: `recovery:${goods.id}`, available: goods.quantity };
  }

  const plot = state.agriculture.tasks.find((item) => item.haulTaskId === wait.haulTaskId);

  if (plot !== undefined) {
    const piled = state.agriculture.yields
      .filter((item) => item.plotId === plot.plotId)
      .reduce((sum, item) => sum + item.quantity, 0);
    const field = state.agriculture.plots.find((item) => item.id === plot.plotId);
    const crop = state.stage.cropCatalog.find((item) => item.cropId === field?.cropId);
    const available =
      piled > 0 ? piled : field?.phase === 'mature' ? (crop?.yieldQuantity ?? 0) : 0;
    return { key: `plot:${plot.plotId}`, available };
  }

  const produced = state.production.tasks.find((item) => item.id === wait.haulTaskId);

  if (produced !== undefined) {
    const buffered = state.production.outputBuffer
      .filter(
        (item) => item.facilityId === produced.facilityId && item.resourceId === wait.resourceId,
      )
      .reduce((sum, item) => sum + item.quantity, 0);
    return { key: `buffer:${produced.facilityId}:${wait.resourceId}`, available: buffered };
  }

  return null;
}

function reachesStorage(state: GameState, resident: Resident, resourceId: string): boolean {
  if (
    state.construction.facilities.some(
      (f) =>
        outputStore(state, f.id)?.resourceId === resourceId && reachable(state, resident, f.anchor),
    )
  )
    return true;
  for (const storage of state.economy.storage) {
    const facility = state.construction.facilities.find((item) => item.id === storage.facilityId);

    if (facility === undefined) {
      continue;
    }

    const allowed = state.stage.storageCatalog.find(
      (item) => item.facilityKind === facility.kind,
    )?.allowedResourceIds;

    if (allowed === undefined || !allowed.includes(resourceId)) {
      continue;
    }

    if (reachable(state, resident, facility.anchor)) {
      return true;
    }
  }

  return false;
}

function canPerform(state: GameState, residentId: string, haulTaskId: string): boolean {
  const activity = state.logistics.activities.find((item) => item.id === haulTaskId);

  if (activity !== undefined) {
    return staffedAt(state, residentId, activity.laborFacilityId) && idle(state, residentId);
  }

  const produced = state.production.tasks.find((item) => item.id === haulTaskId);

  if (produced !== undefined) {
    return staffedAt(state, residentId, produced.facilityId) && idle(state, residentId);
  }

  return openWorker(state, residentId);
}

function reachable(state: GameState, resident: Resident, source: GridCoord): boolean {
  if (resident.cell.x === source.x && resident.cell.y === source.y) {
    return true;
  }

  return (
    bestApproach(state, resident.cell, [source], new Set([cellKey(source.x, source.y)])) !== null
  );
}

function idle(state: GameState, residentId: string): boolean {
  return state.residents.some(
    (resident) => resident.id === residentId && resident.status === 'idle',
  );
}

function staffedAt(state: GameState, residentId: string, facilityId: string): boolean {
  const facility = state.labor.facilities.find((item) => item.facilityId === facilityId);

  return (
    facility !== undefined &&
    facility.generalAssignedIds.includes(residentId) &&
    readyForPost(state, residentId, facility.facilityId)
  );
}

function openWorker(state: GameState, residentId: string): boolean {
  const resident = state.residents.find((item) => item.id === residentId);

  if (resident === undefined || !freeToAssign(state, resident)) {
    return false;
  }

  if (
    state.labor.facilities.some(
      (facility) =>
        facility.generalAssignedIds.includes(residentId) &&
        readyForPost(state, residentId, facility.facilityId),
    ) ||
    state.food.tasks.some((task) => task.residentId === residentId)
  ) {
    return false;
  }

  return (
    !state.production.tasks.some((task) => task.residentId === residentId) &&
    !state.production.carries.some((carry) => carry.residentId === residentId) &&
    !state.agriculture.tasks.some((task) => task.residentId === residentId) &&
    !state.agriculture.carries.some((carry) => carry.residentId === residentId) &&
    !state.forestry.tasks.some((task) => task.residentId === residentId) &&
    !state.forestry.carries.some((carry) => carry.residentId === residentId) &&
    !state.logistics.activities.some((activity) => activity.residentId === residentId) &&
    !state.logistics.carries.some((carry) => carry.residentId === residentId) &&
    !state.logistics.recoveryHauls.some((haul) => haul.residentId === residentId) &&
    !state.constructionProgress.tasks.some((task) => task.residentId === residentId) &&
    !state.constructionProgress.carries.some((carry) => carry.residentId === residentId)
  );
}
