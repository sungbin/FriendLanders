import {
  commitInboundStorage,
  inboundCapacity,
  releaseInboundStorageReservation,
  reserveInboundStorage,
} from '../economy/commands';
import { setDestination } from '../resident/commands';
import type { Resident } from '../resident/types';
import { unitsPerTick } from '../time/scale';
import type { GameState, StageDefinition } from '../time/types';
import type { GridCoord } from '../world/types';
import { holdsPlotWork } from '../agriculture/query';
import { holdsForestryWork } from '../forestry/query';
import { holdsMealTask } from '../food/progress';
import { holdsProductionLoad } from '../production/progress';
import { bestApproach, cellKey } from './approach';
import type { Carry, GatherActivity, GatheringDefinition, LogisticsState } from './types';

/**
 * Provisional implementation values, not product rules.
 * One unit per completion, one load at a time, and one game minute of gathering.
 */
export const GATHER_QUANTITY = 1;

type StorageChoice = {
  facilityId: string;
  cell: GridCoord;
  cost: bigint;
};

type Moment = {
  units: bigint;
  fraction: number;
};

export function gatherDurationUnits(stage: StageDefinition): bigint {
  return unitsPerTick(stage.realSecondsPerDay, stage.ticksPerDay);
}

export function advanceHaul(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
): GameState {
  const ids = state.residents
    .map((resident) => resident.id)
    .sort((left, right) => {
      if (left < right) {
        return -1;
      }

      if (left > right) {
        return 1;
      }

      return 0;
    });
  let current = state;

  for (const residentId of ids) {
    current = stepResidentHaul(current, residentId, elapsedUnits, elapsedFraction);
  }

  return current;
}

function stepResidentHaul(
  state: GameState,
  residentId: string,
  elapsedUnits: bigint,
  elapsedFraction: number,
): GameState {
  const resident = findResident(state, residentId);

  if (resident === undefined) {
    return state;
  }

  const activity = findActivity(state, residentId);

  if (
    activity !== undefined &&
    (activity.phase === 'to-source' || activity.phase === 'gathering') &&
    !stillAssigned(state, residentId, activity.laborFacilityId)
  ) {
    return dropActivity(state, residentId);
  }

  if (activity?.phase === 'to-source') {
    return stepTowardSource(state, resident, activity);
  }

  if (activity?.phase === 'gathering') {
    return stepGathering(state, residentId, activity, elapsedUnits, elapsedFraction);
  }

  if (activity?.phase === 'to-storage') {
    return stepTowardStorage(state, resident, activity);
  }

  if (activity?.phase === 'awaiting-storage') {
    const carry = findCarry(state, residentId);

    if (carry === undefined) {
      return dropActivity(state, residentId);
    }

    return walkToReservedStorage(state, resident, activity, carry);
  }

  if (findCarry(state, residentId) !== undefined) {
    return state;
  }

  return startGather(state, resident);
}

function stepTowardSource(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
): GameState {
  if (!idleOn(resident, activity.approach)) {
    if (resident.status !== 'idle') {
      return state;
    }

    const walked = setDestination(state, resident.id, activity.approach);
    return walked.ok ? walked.state : state;
  }

  return putActivity(state, {
    ...activity,
    phase: 'gathering',
    remainingUnits: gatherDurationUnits(state.stage),
    remainingFraction: 0,
  });
}

function stepGathering(
  state: GameState,
  residentId: string,
  activity: GatherActivity,
  elapsedUnits: bigint,
  elapsedFraction: number,
): GameState {
  const left = subtract(
    activity.remainingUnits,
    activity.remainingFraction,
    elapsedUnits,
    elapsedFraction,
  );

  if (left.units > 0n || (left.units === 0n && left.fraction > 0)) {
    return putActivity(state, {
      ...activity,
      remainingUnits: left.units,
      remainingFraction: left.fraction,
    });
  }

  const taken = take(state, residentId, activity);

  if (findActivity(taken, residentId) === undefined && findCarry(taken, residentId) === undefined) {
    const resident = findResident(taken, residentId);
    return resident === undefined ? taken : startGather(taken, resident);
  }

  return taken;
}

function stepTowardStorage(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
): GameState {
  const carry = findCarry(state, resident.id);

  if (carry === undefined || activity.storageId === null) {
    return dropActivity(state, resident.id);
  }

  if (!idleOn(resident, activity.approach)) {
    if (resident.status !== 'idle') {
      return state;
    }

    const walked = setDestination(state, resident.id, activity.approach);
    return walked.ok ? walked.state : state;
  }

  const deposited = deposit(state, activity, carry);

  if (deposited !== null) {
    return finishDelivery(deposited, resident.id);
  }

  return putActivity(state, {
    ...activity,
    phase: 'awaiting-storage',
    remainingUnits: 0n,
    remainingFraction: 0,
  });
}

function startGather(state: GameState, resident: Resident): GameState {
  if (
    resident.status !== 'idle' ||
    findCarry(state, resident.id) !== undefined ||
    holdsConstructionLoad(state, resident.id) ||
    holdsProductionLoad(state, resident.id) ||
    holdsMealTask(state, resident.id) ||
    holdsPlotWork(state, resident.id) ||
    holdsForestryWork(state, resident.id)
  ) {
    return state;
  }

  if (findActivity(state, resident.id) !== undefined) {
    return state;
  }

  const post = assignedPost(state, resident.id);

  if (post === null) {
    return state;
  }

  const source = chooseSource(state, resident, post.definitions);

  if (source === null) {
    return state;
  }

  const resourceId = state.logistics.sources.find(
    (item) => item.id === source.sourceId,
  )?.resourceId;

  if (resourceId === undefined) {
    return state;
  }

  const haulId = `haul-${state.logistics.nextHaulSerial}`;
  const reserved = reserveNearest(state, resident, resourceId, haulId, new Set());

  if (reserved === null) {
    return state;
  }

  const booked: GameState = {
    ...reserved.state,
    logistics: {
      ...reserved.state.logistics,
      nextHaulSerial: state.logistics.nextHaulSerial + 1,
    },
  };
  const walked = setDestination(booked, resident.id, source.cell);

  if (!walked.ok) {
    return state;
  }

  const arrived = idleOnResident(walked.state, resident.id, source.cell);

  return putActivity(walked.state, {
    id: haulId,
    residentId: resident.id,
    laborFacilityId: post.facilityId,
    phase: arrived ? 'gathering' : 'to-source',
    sourceId: source.sourceId,
    storageId: reserved.facilityId,
    slotId: reserved.slotId,
    approach: source.cell,
    remainingUnits: arrived ? gatherDurationUnits(walked.state.stage) : 0n,
    remainingFraction: 0,
  });
}

function take(state: GameState, residentId: string, activity: GatherActivity): GameState {
  const reservation = state.economy.inboundReservations.find(
    (item) => item.haulTaskId === activity.id,
  );
  const source = state.logistics.sources.find((item) => item.id === activity.sourceId);

  if (
    reservation === undefined ||
    source === undefined ||
    source.quantity < reservation.quantity ||
    source.resourceId !== reservation.resourceId
  ) {
    return dropActivity(state, residentId);
  }

  const sources = state.logistics.sources.map((item) =>
    item.id === source.id ? { ...item, quantity: item.quantity - reservation.quantity } : item,
  );
  const carries = [
    ...state.logistics.carries.filter((item) => item.residentId !== residentId),
    { residentId, resourceId: source.resourceId, quantity: reservation.quantity },
  ];
  const carried = withLogistics(state, { ...state.logistics, sources, carries });
  const resident = findResident(carried, residentId);
  const carry = findCarry(carried, residentId);

  if (resident === undefined || carry === undefined || activity.storageId === null) {
    return dropActivity(carried, residentId);
  }

  return walkToReservedStorage(carried, resident, activity, carry);
}

function walkToReservedStorage(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
  carry: Carry,
): GameState {
  if (activity.storageId === null) {
    return putActivity(state, { ...activity, phase: 'awaiting-storage' });
  }

  const finished = state.construction.facilities.find(
    (facility) => facility.id === activity.storageId,
  );
  const approach =
    finished === undefined
      ? null
      : bestApproach(
          state,
          resident.cell,
          finished.cells,
          new Set(finished.cells.map((cell) => cellKey(cell.x, cell.y))),
        );

  if (approach === null) {
    return putActivity(state, {
      ...activity,
      phase: 'awaiting-storage',
      remainingUnits: 0n,
      remainingFraction: 0,
    });
  }

  if (idleOn(resident, approach.cell)) {
    const deposited = deposit(state, activity, carry);
    return deposited === null
      ? putActivity(state, { ...activity, phase: 'awaiting-storage' })
      : finishDelivery(deposited, resident.id);
  }

  const walked = setDestination(state, resident.id, approach.cell);

  if (!walked.ok) {
    return putActivity(state, { ...activity, phase: 'awaiting-storage' });
  }

  return putActivity(walked.state, {
    ...activity,
    phase: 'to-storage',
    approach: approach.cell,
    remainingUnits: 0n,
    remainingFraction: 0,
  });
}

function finishDelivery(state: GameState, residentId: string): GameState {
  const cleared = withLogistics(state, {
    ...state.logistics,
    carries: state.logistics.carries.filter((item) => item.residentId !== residentId),
    activities: state.logistics.activities.filter((item) => item.residentId !== residentId),
  });
  const resident = findResident(cleared, residentId);
  return resident === undefined ? cleared : startGather(cleared, resident);
}

function deposit(state: GameState, activity: GatherActivity, carry: Carry): GameState | null {
  const reservation = state.economy.inboundReservations.find(
    (item) => item.haulTaskId === activity.id,
  );

  if (
    reservation === undefined ||
    reservation.destinationFacilityId !== activity.storageId ||
    reservation.destinationSlotId !== activity.slotId ||
    reservation.resourceId !== carry.resourceId ||
    reservation.quantity !== carry.quantity
  ) {
    return null;
  }

  const committed = commitInboundStorage(state, {
    reservationId: reservation.reservationId,
    haulTaskId: activity.id,
    quantity: carry.quantity,
  });

  return committed.ok ? committed.state : null;
}

function reserveNearest(
  state: GameState,
  resident: Resident,
  resourceId: string,
  haulTaskId: string,
  exclude: ReadonlySet<string>,
): { state: GameState; facilityId: string; slotId: string } | null {
  const choice = chooseStorage(state, resident, resourceId, exclude);

  if (choice === null) {
    return null;
  }

  for (const slotId of acceptingSlots(state, choice.facilityId, resourceId)) {
    const reserved = reserveInboundStorage(state, {
      haulTaskId,
      facilityId: choice.facilityId,
      slotId,
      resourceId,
      quantity: GATHER_QUANTITY,
    });

    if (reserved.ok) {
      return { state: reserved.state, facilityId: choice.facilityId, slotId };
    }
  }

  const next = new Set(exclude);
  next.add(choice.facilityId);
  return reserveNearest(state, resident, resourceId, haulTaskId, next);
}

function chooseSource(
  state: GameState,
  resident: Resident,
  definitions: readonly GatheringDefinition[],
): { sourceId: string; cell: GridCoord; cost: bigint } | null {
  let best: { sourceId: string; cell: GridCoord; cost: bigint } | null = null;

  for (const source of state.logistics.sources) {
    if (source.quantity < GATHER_QUANTITY) {
      continue;
    }

    const matches = definitions.some(
      (definition) =>
        definition.resourceId === source.resourceId && definition.naturalKind === source.kind,
    );

    if (!matches) {
      continue;
    }

    const approach = bestApproach(
      state,
      resident.cell,
      [{ x: source.x, y: source.y }],
      new Set([cellKey(source.x, source.y)]),
    );

    if (approach === null) {
      continue;
    }

    if (
      best === null ||
      approach.cost < best.cost ||
      (approach.cost === best.cost && source.id < best.sourceId)
    ) {
      best = { sourceId: source.id, cell: approach.cell, cost: approach.cost };
    }
  }

  return best;
}

export function chooseStorage(
  state: GameState,
  resident: Resident,
  resourceId: string,
  exclude: ReadonlySet<string>,
): StorageChoice | null {
  let best: StorageChoice | null = null;

  for (const storage of state.economy.storage) {
    if (exclude.has(storage.facilityId)) {
      continue;
    }

    if (acceptingSlots(state, storage.facilityId, resourceId).length === 0) {
      continue;
    }

    const finished = state.construction.facilities.find(
      (facility) => facility.id === storage.facilityId,
    );

    if (finished === undefined) {
      continue;
    }

    const approach = bestApproach(
      state,
      resident.cell,
      finished.cells,
      new Set(finished.cells.map((cell) => cellKey(cell.x, cell.y))),
    );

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

export function acceptingSlots(state: GameState, facilityId: string, resourceId: string): string[] {
  const finished = state.construction.facilities.find((facility) => facility.id === facilityId);
  const storage = state.economy.storage.find((item) => item.facilityId === facilityId);
  const resource = state.stage.resourceCatalog.find((item) => item.id === resourceId);

  if (finished === undefined || storage === undefined || resource === undefined) {
    return [];
  }

  const definition = state.stage.storageCatalog.find((item) => item.facilityKind === finished.kind);

  if (definition === undefined || !definition.allowedResourceIds.includes(resourceId)) {
    return [];
  }

  const same: string[] = [];
  const empty: string[] = [];

  for (const slot of storage.slots) {
    const capacity = inboundCapacity(state, facilityId, slot.id);

    if (capacity === null || capacity.availableIncomingVolume < resource.unitVolume) {
      continue;
    }

    if (slot.resourceId === resourceId) {
      same.push(slot.id);
    } else if (slot.resourceId === null) {
      empty.push(slot.id);
    }
  }

  return [...same, ...empty];
}

function assignedPost(
  state: GameState,
  residentId: string,
): { facilityId: string; definitions: readonly GatheringDefinition[] } | null {
  for (const facility of state.labor.facilities) {
    const assigned =
      facility.generalAssignedIds.includes(residentId) ||
      facility.assignedHeroIds.includes(residentId);

    if (!assigned) {
      continue;
    }

    const definitions = definitionsFor(state, facility.facilityId);

    if (definitions.length === 0) {
      continue;
    }

    return { facilityId: facility.facilityId, definitions };
  }

  return null;
}

function definitionsFor(state: GameState, facilityId: string): readonly GatheringDefinition[] {
  const site = state.construction.facilities.find((facility) => facility.id === facilityId);

  if (site === undefined) {
    return [];
  }

  return state.stage.gatheringCatalog.filter((definition) => definition.facilityKind === site.kind);
}

function stillAssigned(state: GameState, residentId: string, facilityId: string): boolean {
  const facility = state.labor.facilities.find((item) => item.facilityId === facilityId);

  if (facility === undefined) {
    return false;
  }

  return (
    facility.generalAssignedIds.includes(residentId) ||
    facility.assignedHeroIds.includes(residentId)
  );
}

function findResident(state: GameState, residentId: string): Resident | undefined {
  return state.residents.find((resident) => resident.id === residentId);
}

function findActivity(state: GameState, residentId: string): GatherActivity | undefined {
  return state.logistics.activities.find((activity) => activity.residentId === residentId);
}

function findCarry(state: GameState, residentId: string): Carry | undefined {
  return state.logistics.carries.find((carry) => carry.residentId === residentId);
}

function idleOn(resident: Resident, cell: GridCoord): boolean {
  return resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y;
}

function idleOnResident(state: GameState, residentId: string, cell: GridCoord): boolean {
  return idleOnResidentState(findResident(state, residentId), cell);
}

function idleOnResidentState(resident: Resident | undefined, cell: GridCoord): boolean {
  return resident !== undefined && idleOn(resident, cell);
}

function withLogistics(state: GameState, logistics: LogisticsState): GameState {
  return { ...state, logistics };
}

function putActivity(state: GameState, activity: GatherActivity): GameState {
  return withLogistics(state, {
    ...state.logistics,
    activities: [
      ...state.logistics.activities.filter((item) => item.residentId !== activity.residentId),
      activity,
    ],
  });
}

function dropActivity(state: GameState, residentId: string): GameState {
  const activity = findActivity(state, residentId);
  const released = activity === undefined ? state : releaseHaulReservation(state, activity.id);

  return withLogistics(released, {
    ...released.logistics,
    activities: released.logistics.activities.filter((item) => item.residentId !== residentId),
  });
}

function releaseHaulReservation(state: GameState, haulTaskId: string): GameState {
  const reservation = state.economy.inboundReservations.find(
    (item) => item.haulTaskId === haulTaskId,
  );

  if (reservation === undefined) {
    return state;
  }

  const released = releaseInboundStorageReservation(state, reservation.reservationId);
  return released.state;
}

function subtract(
  haveUnits: bigint,
  haveFraction: number,
  subUnits: bigint,
  subFraction: number,
): Moment {
  let units = haveUnits - subUnits;
  let fraction = haveFraction - subFraction;

  if (fraction < 0) {
    units -= 1n;
    fraction += 1;
  }

  if (fraction >= 1) {
    units += 1n;
    fraction -= 1;
  }

  return { units, fraction };
}

function holdsConstructionLoad(state: GameState, residentId: string): boolean {
  return (
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId) ||
    state.constructionProgress.tasks.some((task) => task.residentId === residentId)
  );
}
