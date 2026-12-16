import { assignHomes } from '../housing/assign';
import { consumeStored } from '../economy/commands';
import { createStorageSlots } from '../economy/create-economy';
import { createFacilityLabor } from '../labor/commands';
import { bestApproach, cellKey } from '../logistics/approach';
import { holdsPlotWork } from '../agriculture/query';
import { holdsForestryWork } from '../forestry/query';
import { holdsMealTask } from '../food/progress';
import { holdsProductionLoad } from '../production/progress';
import { setDestination } from '../resident/commands';
import type { Resident } from '../resident/types';
import { unitsPerTick } from '../time/scale';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { activeOrder, siteIsSupplied, unmetQuantity, WORKSHOP_KIND } from './requirements';
import type {
  ConstructionCarry,
  ConstructionOrder,
  ConstructionProgress,
  ConstructionTask,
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
): GameState {
  const ids = state.residents
    .map((resident) => resident.id)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  let current = state;

  for (const residentId of ids) {
    current = stepBuilder(current, residentId);
  }

  return tickWork(current, elapsedUnits, elapsedFraction);
}

/** Finishes a load already picked up. Does not start a new construction haul. */
export function continueConstructionCarries(state: GameState): GameState {
  let current = state;

  for (const carry of state.constructionProgress.carries) {
    current = stepBuilder(current, carry.residentId);
  }

  return current;
}

function stepBuilder(state: GameState, residentId: string): GameState {
  const resident = findResident(state, residentId);

  if (resident === undefined) {
    return state;
  }

  const carry = findConstructionCarry(state, residentId);
  const task = findTask(state, residentId);
  const gathering = holdsGatherLoad(state, residentId);

  if (task !== undefined && carry === undefined && !isBuilder(state, residentId)) {
    return dropTask(state, residentId);
  }

  if (task?.phase === 'to-storage' && carry === undefined) {
    return stepTowardStorage(state, resident, task);
  }

  if (carry !== undefined) {
    return stepTowardSite(state, resident, carry, task);
  }

  if (
    gathering ||
    holdsProductionLoad(state, residentId) ||
    holdsMealTask(state, residentId) ||
    holdsPlotWork(state, residentId) ||
    holdsForestryWork(state, residentId) ||
    task !== undefined ||
    resident.status !== 'idle' ||
    !isBuilder(state, residentId)
  ) {
    return state;
  }

  return startHaul(state, resident);
}

function stepTowardStorage(
  state: GameState,
  resident: Resident,
  task: ConstructionTask,
): GameState {
  if (!idleOn(resident, task.approach)) {
    if (resident.status !== 'idle') {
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

  return stepTowardSite(carried, mover, load, undefined);
}

function stepTowardSite(
  state: GameState,
  resident: Resident,
  carry: ConstructionCarry,
  task: ConstructionTask | undefined,
): GameState {
  const order = state.construction.orders.find((item) => item.id === carry.orderId);

  if (order === undefined) {
    return state;
  }

  const approach =
    task?.phase === 'to-site'
      ? task.approach
      : bestApproach(
          state,
          resident.cell,
          order.cells,
          new Set(order.cells.map((cell) => cellKey(cell.x, cell.y))),
        )?.cell;

  if (approach === undefined) {
    return state;
  }

  if (!idleOn(resident, approach)) {
    if (resident.status !== 'idle' && task?.phase === 'to-site') {
      return state;
    }

    const walked = setDestination(state, resident.id, approach);

    if (!walked.ok) {
      return state;
    }

    const moved = findResident(walked.state, resident.id);

    if (moved !== undefined && idleOn(moved, approach)) {
      return deliver(walked.state, moved.id, carry);
    }

    return putTask(walked.state, {
      residentId: resident.id,
      orderId: carry.orderId,
      resourceId: carry.resourceId,
      phase: 'to-site',
      storageId: null,
      approach,
    });
  }

  return deliver(state, resident.id, carry);
}

function startHaul(state: GameState, resident: Resident): GameState {
  const order = activeOrder(state);

  if (order === null) {
    return state;
  }

  const resourceId = firstUnmet(state, order);

  if (resourceId === null) {
    return state;
  }

  const storage = chooseStockedStorage(state, resident, resourceId);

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

function tickWork(state: GameState, elapsedUnits: bigint, elapsedFraction: number): GameState {
  const order = activeOrder(state);

  if (order === null || !siteIsSupplied(state, order) || !builderAtSite(state, order)) {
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
          remainingUnits: unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay),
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
        facilities: [...state.construction.facilities, facility],
      },
    },
    {
      siteStock: state.constructionProgress.siteStock.filter((item) => item.orderId !== order.id),
      carries: state.constructionProgress.carries.filter((item) => item.orderId !== order.id),
      tasks: state.constructionProgress.tasks.filter((item) => item.orderId !== order.id),
      work: state.constructionProgress.work.filter((item) => item.orderId !== order.id),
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

  if (stored.stage.laborCatalog.some((item) => item.facilityKind === order.kind)) {
    return assignHomes(createFacilityLabor(stored, order.id));
  }

  return assignHomes(stored);
}

function chooseStockedStorage(
  state: GameState,
  resident: Resident,
  resourceId: string,
): { facilityId: string; cell: GridCoord; cost: bigint } | null {
  let best: { facilityId: string; cell: GridCoord; cost: bigint } | null = null;

  for (const storage of state.economy.storage) {
    if (stockedSlot(state, storage.facilityId, resourceId) === null) {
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

function withdraw(
  state: GameState,
  facilityId: string,
  resourceId: string,
  quantity: number,
): GameState | null {
  const slotId = stockedSlot(state, facilityId, resourceId);

  if (slotId === null) {
    return null;
  }

  const consumed = consumeStored(state, { facilityId, slotId, resourceId, quantity });
  return consumed.ok ? consumed.state : null;
}

function stockedSlot(state: GameState, facilityId: string, resourceId: string): string | null {
  const storage = state.economy.storage.find((item) => item.facilityId === facilityId);
  const slot = storage?.slots.find(
    (item) => item.resourceId === resourceId && item.quantity >= HAUL_QUANTITY,
  );
  return slot?.id ?? null;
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

function builderAtSite(state: GameState, order: ConstructionOrder): boolean {
  const blocked = new Set(order.cells.map((cell) => cellKey(cell.x, cell.y)));

  return state.residents.some((resident) => {
    if (!isBuilder(state, resident.id) || resident.status !== 'idle') {
      return false;
    }

    const approach = bestApproach(state, resident.cell, order.cells, blocked);
    return approach !== null && approach.cost === 0n;
  });
}

function isBuilder(state: GameState, residentId: string): boolean {
  for (const labor of state.labor.facilities) {
    const site = state.construction.facilities.find((facility) => facility.id === labor.facilityId);

    if (site?.kind !== WORKSHOP_KIND) {
      continue;
    }

    if (
      labor.generalAssignedIds.includes(residentId) ||
      labor.assignedHeroIds.includes(residentId)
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
