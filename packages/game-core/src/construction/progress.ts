import { cancelProduction, detachProductionDestination } from '../production/batch';
import { runPostJobs } from '../work/jobs';
import { deliverSupply, supplySource, withdraw } from '../logistics/supply';

import { domainOwned } from '../behavior/ownership';
import { syncJob, type TransportClaim } from '../work/transport';
import { syncStation, stationOwner, mayOpenStation, untrackTarget } from '../work/station';
import { orderCancelled } from './cancel';
import { canStartNewUnit } from '../behavior/schedule';
import { assignHomes } from '../housing/assign';

import { createStorageSlots } from '../economy/create-economy';
import { createFacilityLabor, removeFacilityLabor } from '../labor/commands';
import { approachDoor } from '../logistics/approach';
import { holdsPlotWork } from '../agriculture/query';
import { holdsForestryWork } from '../forestry/query';
import { holdsMealTask } from '../food/progress';
import { holdsProductionLoad } from '../production/progress';
import { walkKeepsDestination } from '../life/query';
import { clearQueuedPath, setDestination } from '../resident/commands';
import type { Resident } from '../resident/types';

import type { GameState } from '../time/types';
import { recordFacilityComplete } from '../campaign/progress';
import type { GridCoord, Rotation } from '../world/types';
import {
  buildDurationUnits,
  activeOrder,
  siteIsSupplied,
  unmetQuantity,
  WORKSHOP_KIND,
} from './requirements';
import type {
  ConstructionCarry,
  ConstructionOrder,
  ConstructionProgress,
  ConstructionTask,
  DemolitionJob,
  FacilityInstance,
} from './types';

/**
 * Provisional implementation values, not product rules.
 * One unit per trip. One game minute of building once the site is supplied.
 * Extra builders do not change that duration.
 */
export const HAUL_QUANTITY = 1;

type Moment = {
  units: bigint;
  fraction: number;
};

export function advanceConstruction(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
  assignNew = true,
): GameState {
  const current = runPostJobs(state, assignNew, constructionBusy, (s, id) =>
    noteConstructionHaul(stepBuilder(s, id), id),
  );
  return noteBuildUnit(
    tickWork(current, elapsedUnits, elapsedFraction),
    elapsedUnits,
    elapsedFraction,
  );
}

export function progressConstructionHaul(state: GameState, residentId: string): GameState {
  return noteConstructionHaul(stepBuilder(state, residentId), residentId);
}

export function constructionHaulClaim(state: GameState, residentId: string): TransportClaim | null {
  const carry = state.constructionProgress.carries.find((item) => item.residentId === residentId);
  const task = state.constructionProgress.tasks.find((item) => item.residentId === residentId);

  if (carry === undefined && task?.phase !== 'to-storage') {
    return null;
  }

  return {
    kind: 'wu-05',
    residentId,
    jobId: 'construction',
    targetId: carry?.orderId ?? task?.orderId ?? residentId,
    phase: carry === undefined ? 'to-source' : 'to-dest',
  };
}

function noteConstructionHaul(state: GameState, residentId: string): GameState {
  return syncJob(state, residentId, 'construction', constructionHaulClaim(state, residentId));
}

function constructionBusy(state: GameState, residentId: string): boolean {
  return (
    state.constructionProgress.tasks.some((task) => task.residentId === residentId) ||
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId) ||
    demolitionsOf(state).some((job) => job.residentId === residentId)
  );
}

function stepBuilder(state: GameState, residentId: string): GameState {
  const resident = findResident(state, residentId);

  if (resident === undefined) {
    return state;
  }

  const assigned = demolitionsOf(state).find((job) => job.residentId === residentId);

  if (assigned !== undefined) {
    return stepDemolition(state, resident, assigned);
  }

  const carry = findConstructionCarry(state, residentId);
  const task = findTask(state, residentId);
  const gathering = holdsGatherLoad(state, residentId);

  if (task?.phase === 'to-storage' && carry === undefined) {
    return stepTowardStorage(state, resident, task);
  }

  if (carry !== undefined) {
    return stepTowardSite(state, resident, carry);
  }

  if (
    gathering ||
    holdsProductionLoad(state, residentId) ||
    holdsMealTask(state, residentId) ||
    holdsPlotWork(state, residentId) ||
    holdsForestryWork(state, residentId) ||
    task !== undefined ||
    resident.status !== 'idle' ||
    !isBuilder(state, residentId) ||
    !canStartNewUnit(state, residentId)
  ) {
    return state;
  }

  const open = demolitionsOf(state).find((job) => job.residentId === null);

  if (open !== undefined) {
    return stepDemolition(claimDemolition(state, open, resident.id), resident, {
      ...open,
      residentId: resident.id,
    });
  }

  return startHaul(state, resident);
}

function stepTowardStorage(
  state: GameState,
  resident: Resident,
  task: ConstructionTask,
): GameState {
  if (!idleOn(resident, task.approach)) {
    if (walkKeepsDestination(resident, task.approach)) {
      return state;
    }

    const walked = setDestination(state, resident.id, task.approach);
    return walked.ok ? walked.state : state;
  }

  if (
    task.storageId === null ||
    unmetQuantity(state, task.orderId, task.resourceId) < HAUL_QUANTITY
  ) {
    return dropTask(state, resident.id);
  }

  const withdrawn = withdraw(state, task.storageId, task.resourceId, HAUL_QUANTITY);

  if (withdrawn === null) {
    return dropTask(state, resident.id);
  }

  const order = withdrawn.construction.orders.find((item) => item.id === task.orderId);

  if (order === undefined) {
    return withdrawn;
  }

  const carried = withProgress(withdrawn, {
    ...withdrawn.constructionProgress,
    carries: [
      ...withdrawn.constructionProgress.carries,
      {
        residentId: resident.id,
        orderId: task.orderId,
        resourceId: task.resourceId,
        quantity: HAUL_QUANTITY,
      },
    ],
    tasks: withdrawn.constructionProgress.tasks.filter((item) => item.residentId !== resident.id),
  });
  const mover = findResident(carried, resident.id);
  const load = findConstructionCarry(carried, resident.id);

  if (mover === undefined || load === undefined) {
    return carried;
  }

  return stepTowardSite(carried, mover, load);
}

function stepTowardSite(state: GameState, resident: Resident, carry: ConstructionCarry): GameState {
  const site = state.construction.orders.find((o) => o.id === carry.orderId);
  return deliverSupply(
    state,
    resident,
    site,
    (s, cell) =>
      putTask(s, {
        residentId: resident.id,
        orderId: carry.orderId,
        resourceId: carry.resourceId,
        phase: 'to-site',
        storageId: null,
        approach: cell,
      }),
    (s) => deliver(s, resident.id, carry),
  );
}

function startHaul(state: GameState, resident: Resident): GameState {
  const order = activeOrder(state);

  if (order === null || orderCancelled(state, order.id)) {
    return state;
  }

  if (order.kind === 'road' || siteIsSupplied(state, order)) {
    const dest = approachDoor(state, resident.cell, order);
    if (!dest || dest.cost === 0n) return state;
    const walk = setDestination(state, resident.id, dest.cell);
    return walk.ok ? walk.state : state;
  }
  const resourceId = firstUnmet(state, order);

  if (resourceId === null) {
    return state;
  }

  const storage = supplySource(
    state,
    resident,
    { kind: 'wu-05', targetId: order.id, resourceId, quantity: HAUL_QUANTITY },
    unmetQuantity(state, order.id, resourceId),
  );

  if (storage === null) {
    return state;
  }

  const walked = setDestination(state, resident.id, storage.cell);

  if (!walked.ok) {
    return state;
  }

  const task: ConstructionTask = {
    residentId: resident.id,
    orderId: order.id,
    resourceId,
    phase: 'to-storage',
    storageId: storage.facilityId,
    approach: storage.cell,
  };
  const tasked = putTask(walked.state, task);
  const moved = findResident(tasked, resident.id);

  if (moved !== undefined && idleOn(moved, storage.cell)) {
    return stepTowardStorage(tasked, moved, task);
  }

  return tasked;
}

function deliver(state: GameState, residentId: string, carry: ConstructionCarry): GameState {
  if (orderCancelled(state, carry.orderId)) {
    return spillCancelledCarry(state, carry);
  }

  const stock = state.constructionProgress.siteStock;
  const existing = stock.find(
    (item) => item.orderId === carry.orderId && item.resourceId === carry.resourceId,
  );
  const siteStock = existing
    ? stock.map((item) =>
        item === existing ? { ...item, quantity: item.quantity + carry.quantity } : item,
      )
    : [
        ...stock,
        { orderId: carry.orderId, resourceId: carry.resourceId, quantity: carry.quantity },
      ];

  return withProgress(state, {
    ...state.constructionProgress,
    siteStock,
    carries: state.constructionProgress.carries.filter((item) => item.residentId !== residentId),
    tasks: state.constructionProgress.tasks.filter((item) => item.residentId !== residentId),
  });
}

function noteBuildUnit(state: GameState, elapsedUnits: bigint, elapsedFraction: number): GameState {
  for (const unit of state.behavior?.activeUnits ?? []) {
    if (unit.kind === 'wu-06' && unit.targetId !== activeOrder(state)?.id)
      state = untrackTarget(state, 'wu-06', unit.targetId);
  }
  const order = activeOrder(state);

  if (order === null || orderCancelled(state, order.id) || !siteIsSupplied(state, order)) {
    return order === null ? state : untrackTarget(state, 'wu-06', order.id);
  }

  const builderId = findSiteBuilder(state, order);
  const work = state.constructionProgress.work.find((item) => item.orderId === order.id);

  if (builderId === null || work === undefined) {
    return untrackTarget(state, 'wu-06', order.id);
  }

  return syncStation(
    state,
    {
      kind: 'wu-06',
      residentId: builderId,
      jobId: 'construction-build',
      targetId: order.id,
      phase: 'build',
    },
    work,
    elapsedUnits,
    elapsedFraction,
  );
}

function spillCancelledCarry(state: GameState, carry: ConstructionCarry): GameState {
  const resident = state.residents.find((item) => item.id === carry.residentId);
  const serial = state.economy.nextRecoverySerial;

  return {
    ...clearQueuedPath(state, carry.residentId),
    economy: {
      ...state.economy,
      nextRecoverySerial: serial + 1,
      recoveries: [
        ...state.economy.recoveries,
        {
          id: `recovery-${serial}`,
          resourceId: carry.resourceId,
          quantity: carry.quantity,
          x: resident?.cell.x ?? 0,
          y: resident?.cell.y ?? 0,
        },
      ],
    },
    constructionProgress: {
      ...state.constructionProgress,
      carries: state.constructionProgress.carries.filter(
        (item) => item.residentId !== carry.residentId,
      ),
      tasks: state.constructionProgress.tasks.filter(
        (item) => item.residentId !== carry.residentId,
      ),
    },
  };
}

function tickWork(state: GameState, elapsedUnits: bigint, elapsedFraction: number): GameState {
  const order = activeOrder(state);

  if (
    order === null ||
    orderCancelled(state, order.id) ||
    !siteIsSupplied(state, order) ||
    !builderAtSite(state, order)
  ) {
    return state;
  }

  const current = state.constructionProgress.work.find((item) => item.orderId === order.id);

  if (current === undefined) {
    return withProgress(state, {
      ...state.constructionProgress,
      work: [
        ...state.constructionProgress.work,
        {
          orderId: order.id,
          remainingUnits: buildDurationUnits(state, order.kind),
          remainingFraction: 0,
        },
      ],
    });
  }

  const left = subtract(
    current.remainingUnits,
    current.remainingFraction,
    elapsedUnits,
    elapsedFraction,
  );

  if (left.units > 0n || (left.units === 0n && left.fraction > 0)) {
    return withProgress(state, {
      ...state.constructionProgress,
      work: state.constructionProgress.work.map((item) =>
        item.orderId === order.id
          ? { ...item, remainingUnits: left.units, remainingFraction: left.fraction }
          : item,
      ),
    });
  }

  return completeOrder(state, order);
}

function completeOrder(state: GameState, order: ConstructionOrder): GameState {
  const facility: FacilityInstance = {
    id: order.id,
    kind: order.kind,
    anchor: { x: order.anchor.x, y: order.anchor.y },
    rotation: order.rotation,
    cells: order.cells.map((cell) => ({ x: cell.x, y: cell.y })),
  };
  const cleared = withProgress(
    {
      ...state,
      construction: {
        ...state.construction,
        orders: state.construction.orders.filter((item) => item.id !== order.id),
        facilities:
          order.kind === 'road'
            ? state.construction.facilities
            : [...state.construction.facilities, facility],
        roads:
          order.kind === 'road'
            ? [
                ...state.construction.roads,
                { id: 'road-' + state.construction.nextRoad, ...order.anchor },
              ]
            : state.construction.roads,
        nextRoad: state.construction.nextRoad + Number(order.kind === 'road'),
      },
    },
    {
      siteStock: state.constructionProgress.siteStock.filter((item) => item.orderId !== order.id),
      carries: state.constructionProgress.carries.filter((item) => item.orderId !== order.id),
      tasks: state.constructionProgress.tasks.filter((item) => item.orderId !== order.id),
      work: state.constructionProgress.work.filter((item) => item.orderId !== order.id),
      demolitions: demolitionsOf(state),
    },
  );
  const definition = cleared.stage.storageCatalog.find((item) => item.facilityKind === order.kind);
  const stored =
    definition === undefined
      ? cleared
      : {
          ...cleared,
          economy: {
            ...cleared.economy,
            storage: [...cleared.economy.storage, createStorageSlots(order.id, definition)],
          },
        };

  const finished = stored.stage.laborCatalog.some((item) => item.facilityKind === order.kind)
    ? assignHomes(createFacilityLabor(stored, order.id))
    : assignHomes(stored);

  return recordFacilityComplete(finished, order.kind);
}

function firstUnmet(state: GameState, order: ConstructionOrder): string | null {
  for (const requirement of state.stage.constructionCatalog) {
    if (
      requirement.facilityKind === order.kind &&
      unmetQuantity(state, order.id, requirement.resourceId) >= HAUL_QUANTITY
    ) {
      return requirement.resourceId;
    }
  }

  return null;
}

export function activeBuildRemaining(state: GameState): { units: bigint; fraction: number } | null {
  const order = activeOrder(state);

  if (order === null || !siteIsSupplied(state, order) || !builderAtSite(state, order)) {
    return null;
  }

  const current = state.constructionProgress.work.find((item) => item.orderId === order.id);

  if (current === undefined || (current.remainingUnits === 0n && current.remainingFraction === 0)) {
    return null;
  }

  return { units: current.remainingUnits, fraction: current.remainingFraction };
}

function findSiteBuilder(state: GameState, order: ConstructionOrder): string | null {
  const owner = stationOwner(state, 'wu-06', order.id);
  if (owner && builderStandsAt(state, owner.residentId, order)) return owner.residentId;
  const resident = state.residents.find(
    (item) => builderStandsAt(state, item.id, order) && mayOpenStation(state, item.id),
  );
  return resident?.id ?? null;
}

function builderAtSite(state: GameState, order: ConstructionOrder): boolean {
  return findSiteBuilder(state, order) !== null;
}

function builderStandsAt(state: GameState, residentId: string, order: ConstructionOrder): boolean {
  const resident = state.residents.find((item) => item.id === residentId);

  if (resident === undefined) {
    return false;
  }

  if (!domainOwned(state, resident.id)) {
    const unit = state.behavior?.activeUnits.find(
      (item) => item.residentId === resident.id && item.commitState === 'pending',
    );

    if (unit?.kind !== 'wu-06' || unit.targetId !== order.id) {
      return false;
    }
  }

  if (
    (!isBuilder(state, resident.id) &&
      stationOwner(state, 'wu-06', order.id)?.residentId !== resident.id) ||
    resident.status !== 'idle'
  ) {
    return false;
  }

  const approach = approachDoor(state, resident.cell, order);
  return approach !== null && approach.cost === 0n;
}

function isBuilder(state: GameState, residentId: string): boolean {
  for (const labor of state.labor.facilities) {
    const site = state.construction.facilities.find((facility) => facility.id === labor.facilityId);

    if (site?.kind !== WORKSHOP_KIND) {
      continue;
    }

    if (
      labor.generalAssignedIds.includes(residentId) &&
      (!state.workplaceVisits ||
        state.workplaceVisits.some(
          (v) => v.ready && v.id === residentId && v.facilityId === labor.facilityId,
        ))
    ) {
      return true;
    }
  }

  return false;
}

function holdsGatherLoad(state: GameState, residentId: string): boolean {
  return (
    state.logistics.carries.some((carry) => carry.residentId === residentId) ||
    state.logistics.activities.some((activity) => activity.residentId === residentId)
  );
}

function findResident(state: GameState, residentId: string): Resident | undefined {
  return state.residents.find((resident) => resident.id === residentId);
}

function findTask(state: GameState, residentId: string): ConstructionTask | undefined {
  return state.constructionProgress.tasks.find((task) => task.residentId === residentId);
}

function findConstructionCarry(
  state: GameState,
  residentId: string,
): ConstructionCarry | undefined {
  return state.constructionProgress.carries.find((carry) => carry.residentId === residentId);
}

function idleOn(resident: Resident, cell: GridCoord): boolean {
  return resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y;
}

function demolitionsOf(state: GameState): readonly DemolitionJob[] {
  return state.constructionProgress.demolitions ?? [];
}

function claimDemolition(state: GameState, job: DemolitionJob, residentId: string): GameState {
  return withProgress(state, {
    ...state.constructionProgress,
    demolitions: demolitionsOf(state).map((item) =>
      item.id === job.id ? { ...item, residentId } : item,
    ),
  });
}

function releaseDemolition(state: GameState, jobId: string): GameState {
  return withProgress(state, {
    ...state.constructionProgress,
    demolitions: demolitionsOf(state).map((item) =>
      item.id === jobId ? { ...item, residentId: null } : item,
    ),
  });
}

/** Walk an assigned builder to the site, then leave that site's materials on the ground. */
function stepDemolition(state: GameState, resident: Resident, job: DemolitionJob): GameState {
  if (
    findConstructionCarry(state, resident.id) !== undefined ||
    findTask(state, resident.id) !== undefined ||
    !isBuilder(state, resident.id)
  ) {
    return releaseDemolition(state, job.id);
  }

  const site = demolitionSite(state, job);

  if (site === null) {
    return withProgress(state, {
      ...state.constructionProgress,
      demolitions: demolitionsOf(state).filter((item) => item.id !== job.id),
    });
  }

  const approach = approachDoor(state, resident.cell, site)?.cell;

  if (approach === undefined) {
    return releaseDemolition(state, job.id);
  }

  if (!idleOn(resident, approach)) {
    if (walkKeepsDestination(resident, approach)) {
      return state;
    }

    const walked = setDestination(state, resident.id, approach);
    return walked.ok ? walked.state : state;
  }

  return finishDemolition(state, job);
}

function demolitionSite(
  state: GameState,
  job: DemolitionJob,
): { anchor: GridCoord; rotation: Rotation; cells: readonly GridCoord[] } | null {
  if (job.targetType === 'facility') {
    const facility = state.construction.facilities.find((item) => item.id === job.targetId);
    return facility ?? null;
  }

  if (job.targetType === 'order') {
    const order = state.construction.orders.find((item) => item.id === job.targetId);
    return order ?? null;
  }

  const road = state.construction.roads.find((item) => item.id === job.targetId);
  return road === undefined
    ? null
    : { anchor: { x: road.x, y: road.y }, rotation: 0, cells: [{ x: road.x, y: road.y }] };
}

function finishDemolition(state: GameState, job: DemolitionJob): GameState {
  const loads: { resourceId: string; quantity: number; x: number; y: number }[] = [];

  const push = (resourceId: string, quantity: number, x: number, y: number) => {
    if (quantity > 0) loads.push({ resourceId, quantity, x, y });
  };

  let current = state;

  if (job.targetType === 'order') {
    for (const stock of current.constructionProgress.siteStock) {
      if (stock.orderId === job.targetId) push(stock.resourceId, stock.quantity, job.x, job.y);
    }

    for (const carry of current.constructionProgress.carries) {
      if (carry.orderId !== job.targetId) continue;
      const carrier = findResident(current, carry.residentId);
      push(carry.resourceId, carry.quantity, carrier?.cell.x ?? job.x, carrier?.cell.y ?? job.y);
      current = clearQueuedPath(current, carry.residentId);
    }

    for (const task of current.constructionProgress.tasks) {
      if (task.orderId === job.targetId) current = clearQueuedPath(current, task.residentId);
    }

    current = {
      ...current,
      construction: {
        ...current.construction,
        orders: current.construction.orders.filter((item) => item.id !== job.targetId),
      },
      constructionProgress: {
        ...current.constructionProgress,
        siteStock: current.constructionProgress.siteStock.filter(
          (item) => item.orderId !== job.targetId,
        ),
        carries: current.constructionProgress.carries.filter(
          (item) => item.orderId !== job.targetId,
        ),
        tasks: current.constructionProgress.tasks.filter((item) => item.orderId !== job.targetId),
        work: current.constructionProgress.work.filter((item) => item.orderId !== job.targetId),
      },
    };
  } else if (job.targetType === 'road') {
    const road = current.construction.roads.find((item) => item.id === job.targetId);

    if (road !== undefined) {
      for (const cost of current.stage.constructionCatalog) {
        if (cost.facilityKind === 'road') push(cost.resourceId, cost.quantity, road.x, road.y);
      }
    }

    current = {
      ...current,
      construction: {
        ...current.construction,
        roads: current.construction.roads.filter((item) => item.id !== job.targetId),
      },
    };
  } else {
    const facility = current.construction.facilities.find((item) => item.id === job.targetId);

    if (facility !== undefined) {
      for (const cost of current.stage.constructionCatalog) {
        if (cost.facilityKind === facility.kind)
          push(cost.resourceId, cost.quantity, facility.anchor.x, facility.anchor.y);
      }

      const stored = current.economy.storage.find((item) => item.facilityId === facility.id);

      for (const slot of stored?.slots ?? []) {
        if (slot.resourceId !== null)
          push(slot.resourceId, slot.quantity, facility.anchor.x, facility.anchor.y);
      }
    }

    if (facility) {
      current = cancelProduction(detachProductionDestination(current, facility.id), facility.id);
      for (const item of current.production.outputBuffer)
        if (item.facilityId === facility.id)
          push(item.resourceId, item.quantity, facility.anchor.x, facility.anchor.y);
      current = {
        ...current,
        production: {
          ...current.production,
          outputBuffer: current.production.outputBuffer.filter((b) => b.facilityId !== facility.id),
        },
      };
    }
    current = removeFacilityLabor(
      {
        ...current,
        construction: {
          ...current.construction,
          facilities: current.construction.facilities.filter((item) => item.id !== job.targetId),
        },
        economy: {
          ...current.economy,
          storage: current.economy.storage.filter((item) => item.facilityId !== job.targetId),
        },
        ...(current.workplaceVisits
          ? {
              workplaceVisits: current.workplaceVisits.filter(
                (visit) => visit.facilityId !== job.targetId,
              ),
            }
          : {}),
      },
      job.targetId,
    );
    current = assignHomes(current);
  }

  let serial = current.economy.nextRecoverySerial;
  const recoveries = [...current.economy.recoveries];

  for (const load of loads) {
    recoveries.push({
      id: `recovery-${serial}`,
      resourceId: load.resourceId,
      quantity: load.quantity,
      x: load.x,
      y: load.y,
    });
    serial += 1;
  }

  return withProgress(
    {
      ...current,
      economy: { ...current.economy, recoveries, nextRecoverySerial: serial },
    },
    {
      ...current.constructionProgress,
      demolitions: demolitionsOf(current).filter((item) => item.id !== job.id),
    },
  );
}

function withProgress(state: GameState, constructionProgress: ConstructionProgress): GameState {
  return { ...state, constructionProgress };
}

function putTask(state: GameState, task: ConstructionTask): GameState {
  return withProgress(state, {
    ...state.constructionProgress,
    tasks: [
      ...state.constructionProgress.tasks.filter((item) => item.residentId !== task.residentId),
      task,
    ],
  });
}

function dropTask(state: GameState, residentId: string): GameState {
  return withProgress(state, {
    ...state.constructionProgress,
    tasks: state.constructionProgress.tasks.filter((item) => item.residentId !== residentId),
  });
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
