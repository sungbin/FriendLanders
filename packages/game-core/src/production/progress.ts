import { consumeStored, storeResource } from '../economy/commands';
import { holdsPlotWork } from '../agriculture/query';
import { holdsForestryWork } from '../forestry/query';
import { holdsMealTask } from '../food/progress';
import { bestApproach, cellKey } from '../logistics/approach';
import { setDestination } from '../resident/commands';
import type { Resident } from '../resident/types';
import { unitsPerTick } from '../time/scale';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import {
  inputCarrying,
  inputDelivered,
  newSupply,
  outputStored,
  runnableRecipe,
  unmetInput,
} from './requirements';
import type {
  ProductionCarry,
  ProductionDefinition,
  ProductionProgress,
  ProductionTask,
} from './types';

/**
 * Provisional implementation values, not product rules.
 * One unit per trip. One game minute once the inputs are at the facility.
 * Extra workers do not change that duration, and one advance ticks each facility once.
 */
export const PRODUCTION_HAUL_QUANTITY = 1;

type Moment = {
  units: bigint;
  fraction: number;
};

export function holdsProductionLoad(state: GameState, residentId: string): boolean {
  return (
    state.production.carries.some((carry) => carry.residentId === residentId) ||
    state.production.tasks.some((task) => task.residentId === residentId)
  );
}

export function advanceProduction(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
): GameState {
  const ids = state.residents
    .map((resident) => resident.id)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  let current = state;

  for (const residentId of ids) {
    current = stepProducer(current, residentId);
  }

  return tickFacilities(current, elapsedUnits, elapsedFraction);
}

function stepProducer(state: GameState, residentId: string): GameState {
  const resident = findResident(state, residentId);

  if (resident === undefined) {
    return state;
  }

  const carry = findCarry(state, residentId);
  const task = findTask(state, residentId);

  if (carry !== undefined) {
    return carry.direction === 'input'
      ? deliverInput(state, resident, carry)
      : deliverOutput(state, resident, carry, task);
  }

  if (task !== undefined && !isProducer(state, residentId, task.facilityId)) {
    return dropTask(state, residentId);
  }

  if (holdsOtherLoad(state, residentId)) {
    return task === undefined ? state : dropTask(state, residentId);
  }

  if (task?.direction === 'input' && task.phase === 'to-storage') {
    return stepInputPickup(state, resident, task);
  }

  if (task?.direction === 'output' && task.phase === 'to-facility') {
    return stepOutputPickup(state, resident, task);
  }

  if (
    task !== undefined ||
    resident.status !== 'idle' ||
    holdsMealTask(state, residentId) ||
    holdsPlotWork(state, residentId) ||
    holdsForestryWork(state, residentId)
  ) {
    return state;
  }

  const facilityId = producerFacility(state, residentId);

  if (facilityId === null) {
    return state;
  }

  return startWork(state, resident, facilityId);
}

function startWork(state: GameState, resident: Resident, facilityId: string): GameState {
  const recipe = runnableRecipe(state, facilityId);
  const facility = state.construction.facilities.find((item) => item.id === facilityId);

  if (recipe === null || facility === undefined) {
    return state;
  }

  const output = recipe.outputs[0];

  if (
    output !== undefined &&
    outputStored(state, facilityId, output.resourceId) >= PRODUCTION_HAUL_QUANTITY
  ) {
    return walkToFacility(state, resident, facilityId, output.resourceId, 'output');
  }

  const input = recipe.inputs[0];

  if (
    input === undefined ||
    unmetInput(state, facilityId, input.resourceId) < PRODUCTION_HAUL_QUANTITY
  ) {
    return state;
  }

  if (unmetInput(state, facilityId, input.resourceId) > newSupply(state, input.resourceId)) {
    return state;
  }

  const storage = chooseStockedStorage(state, resident, input.resourceId);

  if (storage === null) {
    return state;
  }

  const walked = setDestination(state, resident.id, storage.cell);

  if (!walked.ok) {
    return state;
  }

  const task: ProductionTask = {
    residentId: resident.id,
    facilityId,
    resourceId: input.resourceId,
    direction: 'input',
    phase: 'to-storage',
    storageId: storage.facilityId,
    approach: storage.cell,
  };
  const tasked = putTask(walked.state, task);
  const moved = findResident(tasked, resident.id);

  if (moved !== undefined && idleOn(moved, storage.cell)) {
    return stepInputPickup(tasked, moved, task);
  }

  return tasked;
}

function walkToFacility(
  state: GameState,
  resident: Resident,
  facilityId: string,
  resourceId: string,
  direction: ProductionCarry['direction'],
): GameState {
  const facility = state.construction.facilities.find((item) => item.id === facilityId);

  if (facility === undefined) {
    return state;
  }

  const approach = bestApproach(
    state,
    resident.cell,
    facility.cells,
    new Set(facility.cells.map((cell) => cellKey(cell.x, cell.y))),
  );

  if (approach === null) {
    return state;
  }

  const walked = setDestination(state, resident.id, approach.cell);

  if (!walked.ok) {
    return state;
  }

  const task: ProductionTask = {
    residentId: resident.id,
    facilityId,
    resourceId,
    direction,
    phase: 'to-facility',
    storageId: null,
    approach: approach.cell,
  };
  const tasked = putTask(walked.state, task);
  const moved = findResident(tasked, resident.id);

  if (moved !== undefined && idleOn(moved, approach.cell) && direction === 'output') {
    return stepOutputPickup(tasked, moved, task);
  }

  return tasked;
}

function stepInputPickup(state: GameState, resident: Resident, task: ProductionTask): GameState {
  if (!idleOn(resident, task.approach)) {
    if (resident.status !== 'idle') {
      return state;
    }

    const walked = setDestination(state, resident.id, task.approach);
    return walked.ok ? walked.state : state;
  }

  if (
    task.storageId === null ||
    unmetInput(state, task.facilityId, task.resourceId) < PRODUCTION_HAUL_QUANTITY ||
    unmetInput(state, task.facilityId, task.resourceId) > newSupply(state, task.resourceId)
  ) {
    return dropTask(state, resident.id);
  }

  const withdrawn = withdraw(state, task.storageId, task.resourceId, PRODUCTION_HAUL_QUANTITY);

  if (withdrawn === null) {
    return dropTask(state, resident.id);
  }

  const carried = withProduction(withdrawn, {
    ...withdrawn.production,
    carries: [
      ...withdrawn.production.carries,
      {
        residentId: resident.id,
        facilityId: task.facilityId,
        direction: 'input',
        resourceId: task.resourceId,
        quantity: PRODUCTION_HAUL_QUANTITY,
      },
    ],
    tasks: withdrawn.production.tasks.filter((item) => item.residentId !== resident.id),
  });
  const mover = findResident(carried, resident.id);
  const load = findCarry(carried, resident.id);

  if (mover === undefined || load === undefined) {
    return carried;
  }

  return deliverInput(carried, mover, load);
}

function deliverInput(state: GameState, resident: Resident, carry: ProductionCarry): GameState {
  const facility = state.construction.facilities.find((item) => item.id === carry.facilityId);

  if (facility === undefined) {
    return state;
  }

  const approach = bestApproach(
    state,
    resident.cell,
    facility.cells,
    new Set(facility.cells.map((cell) => cellKey(cell.x, cell.y))),
  );

  if (approach === null) {
    return state;
  }

  if (!idleOn(resident, approach.cell)) {
    if (resident.status !== 'idle') {
      return putTask(state, inputDeliveryTask(resident.id, carry, approach.cell));
    }

    const walked = setDestination(state, resident.id, approach.cell);

    if (!walked.ok) {
      return state;
    }

    const moved = findResident(walked.state, resident.id);

    if (moved !== undefined && idleOn(moved, approach.cell)) {
      return placeInput(walked.state, resident.id, carry);
    }

    return putTask(walked.state, inputDeliveryTask(resident.id, carry, approach.cell));
  }

  return placeInput(state, resident.id, carry);
}

function placeInput(state: GameState, residentId: string, carry: ProductionCarry): GameState {
  const stock = state.production.inputStock;
  const existing = stock.find(
    (item) => item.facilityId === carry.facilityId && item.resourceId === carry.resourceId,
  );
  const inputStock = existing
    ? stock.map((item) =>
        item === existing ? { ...item, quantity: item.quantity + carry.quantity } : item,
      )
    : [
        ...stock,
        {
          facilityId: carry.facilityId,
          resourceId: carry.resourceId,
          quantity: carry.quantity,
        },
      ];

  return withProduction(state, {
    ...state.production,
    inputStock,
    carries: state.production.carries.filter((item) => item.residentId !== residentId),
    tasks: state.production.tasks.filter((item) => item.residentId !== residentId),
  });
}

function stepOutputPickup(state: GameState, resident: Resident, task: ProductionTask): GameState {
  if (!idleOn(resident, task.approach)) {
    if (resident.status !== 'idle') {
      return state;
    }

    const walked = setDestination(state, resident.id, task.approach);
    return walked.ok ? walked.state : state;
  }

  if (outputStored(state, task.facilityId, task.resourceId) < PRODUCTION_HAUL_QUANTITY) {
    return dropTask(state, resident.id);
  }

  const picked = withProduction(state, {
    ...state.production,
    outputBuffer: reduceQuantity(
      state.production.outputBuffer,
      task.facilityId,
      task.resourceId,
      PRODUCTION_HAUL_QUANTITY,
    ),
    carries: [
      ...state.production.carries,
      {
        residentId: resident.id,
        facilityId: task.facilityId,
        direction: 'output',
        resourceId: task.resourceId,
        quantity: PRODUCTION_HAUL_QUANTITY,
      },
    ],
    tasks: state.production.tasks.filter((item) => item.residentId !== resident.id),
  });
  const mover = findResident(picked, resident.id);
  const load = findCarry(picked, resident.id);

  if (mover === undefined || load === undefined) {
    return picked;
  }

  return deliverOutput(picked, mover, load, undefined);
}

function deliverOutput(
  state: GameState,
  resident: Resident,
  carry: ProductionCarry,
  task: ProductionTask | undefined,
  excluded: ReadonlySet<string> = new Set(),
): GameState {
  const storage = chooseAcceptingStorage(state, resident, carry.resourceId, excluded);

  if (storage === null) {
    return putTask(state, {
      residentId: resident.id,
      facilityId: carry.facilityId,
      resourceId: carry.resourceId,
      direction: 'output',
      phase: 'to-storage',
      storageId: null,
      approach: resident.cell,
    });
  }

  if (
    task?.phase === 'to-storage' &&
    task.storageId === storage.facilityId &&
    !idleOn(resident, storage.cell)
  ) {
    if (resident.status !== 'idle') {
      return state;
    }
  }

  if (!idleOn(resident, storage.cell)) {
    const walked = setDestination(state, resident.id, storage.cell);

    if (!walked.ok) {
      return state;
    }

    const moved = findResident(walked.state, resident.id);

    if (moved !== undefined && idleOn(moved, storage.cell)) {
      return depositOutput(walked.state, moved, carry, storage.facilityId);
    }

    return putTask(walked.state, {
      residentId: resident.id,
      facilityId: carry.facilityId,
      resourceId: carry.resourceId,
      direction: 'output',
      phase: 'to-storage',
      storageId: storage.facilityId,
      approach: storage.cell,
    });
  }

  return depositOutput(state, resident, carry, storage.facilityId);
}

function depositOutput(
  state: GameState,
  resident: Resident,
  carry: ProductionCarry,
  facilityId: string,
): GameState {
  const slotId = acceptingSlot(state, facilityId, carry.resourceId);

  if (slotId === null) {
    return deliverOutput(state, resident, carry, undefined, new Set([facilityId]));
  }

  const stored = storeResource(state, {
    facilityId,
    slotId,
    resourceId: carry.resourceId,
    quantity: carry.quantity,
  });

  if (!stored.ok) {
    return deliverOutput(stored.state, resident, carry, undefined, new Set([facilityId]));
  }

  return withProduction(stored.state, {
    ...stored.state.production,
    carries: stored.state.production.carries.filter((item) => item.residentId !== resident.id),
    tasks: stored.state.production.tasks.filter((item) => item.residentId !== resident.id),
  });
}

function tickFacilities(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
): GameState {
  const ids = state.construction.facilities
    .map((facility) => facility.id)
    .filter((facilityId) => runnableRecipe(state, facilityId) !== null)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  let current = state;

  for (const facilityId of ids) {
    current = tickFacility(current, facilityId, elapsedUnits, elapsedFraction);
  }

  return current;
}

function tickFacility(
  state: GameState,
  facilityId: string,
  elapsedUnits: bigint,
  elapsedFraction: number,
): GameState {
  const recipe = runnableRecipe(state, facilityId);
  const input = recipe?.inputs[0];
  const output = recipe?.outputs[0];

  if (recipe === null || input === undefined || output === undefined) {
    return state;
  }

  const ready =
    inputCarrying(state, facilityId, input.resourceId) === 0 &&
    inputDelivered(state, facilityId, input.resourceId) >= input.quantity;
  const space =
    outputStored(state, facilityId, output.resourceId) + output.quantity <= recipe.outputCapacity;
  const current = state.production.work.find((item) => item.facilityId === facilityId);

  if (current !== undefined && current.remainingUnits <= 0n && current.remainingFraction <= 0) {
    return ready && space ? commit(state, facilityId, recipe) : state;
  }

  if (!ready || !space || !producerAtFacility(state, facilityId)) {
    return state;
  }

  if (current === undefined) {
    return withProduction(state, {
      ...state.production,
      work: [
        ...state.production.work,
        {
          facilityId,
          jobId: recipe.jobId,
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
    return withProduction(state, {
      ...state.production,
      work: state.production.work.map((item) =>
        item.facilityId === facilityId
          ? { ...item, remainingUnits: left.units, remainingFraction: left.fraction }
          : item,
      ),
    });
  }

  return ready && space
    ? commit(state, facilityId, recipe)
    : withProduction(state, {
        ...state.production,
        work: state.production.work.map((item) =>
          item.facilityId === facilityId
            ? { ...item, remainingUnits: 0n, remainingFraction: 0 }
            : item,
        ),
      });
}

function commit(state: GameState, facilityId: string, recipe: ProductionDefinition): GameState {
  const input = recipe.inputs[0];
  const output = recipe.outputs[0];

  if (input === undefined || output === undefined) {
    return state;
  }

  if (inputDelivered(state, facilityId, input.resourceId) < input.quantity) {
    return state;
  }

  if (
    outputStored(state, facilityId, output.resourceId) + output.quantity >
    recipe.outputCapacity
  ) {
    return state;
  }

  const buffer = state.production.outputBuffer;
  const existing = buffer.find(
    (item) => item.facilityId === facilityId && item.resourceId === output.resourceId,
  );
  const outputBuffer = existing
    ? buffer.map((item) =>
        item === existing ? { ...item, quantity: item.quantity + output.quantity } : item,
      )
    : [...buffer, { facilityId, resourceId: output.resourceId, quantity: output.quantity }];

  return withProduction(state, {
    ...state.production,
    inputStock: reduceQuantity(
      state.production.inputStock,
      facilityId,
      input.resourceId,
      input.quantity,
    ),
    outputBuffer,
    work: state.production.work.filter((item) => item.facilityId !== facilityId),
  });
}

function reduceQuantity<T extends { facilityId: string; resourceId: string; quantity: number }>(
  items: readonly T[],
  facilityId: string,
  resourceId: string,
  quantity: number,
): T[] {
  return items.flatMap((item) => {
    if (item.facilityId !== facilityId || item.resourceId !== resourceId) {
      return [item];
    }

    const next = item.quantity - quantity;

    if (next <= 0) {
      return [];
    }

    return [{ ...item, quantity: next }];
  });
}

function chooseStockedStorage(
  state: GameState,
  resident: Resident,
  resourceId: string,
): { facilityId: string; cell: GridCoord } | null {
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

  return best === null ? null : { facilityId: best.facilityId, cell: best.cell };
}

function chooseAcceptingStorage(
  state: GameState,
  resident: Resident,
  resourceId: string,
  excluded: ReadonlySet<string>,
): { facilityId: string; cell: GridCoord } | null {
  let best: { facilityId: string; cell: GridCoord; cost: bigint } | null = null;

  for (const storage of state.economy.storage) {
    if (
      excluded.has(storage.facilityId) ||
      acceptingSlot(state, storage.facilityId, resourceId) === null
    ) {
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

  return best === null ? null : { facilityId: best.facilityId, cell: best.cell };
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
    (item) => item.resourceId === resourceId && item.quantity >= PRODUCTION_HAUL_QUANTITY,
  );
  return slot?.id ?? null;
}

function acceptingSlot(state: GameState, facilityId: string, resourceId: string): string | null {
  const finished = state.construction.facilities.find((facility) => facility.id === facilityId);
  const storage = state.economy.storage.find((item) => item.facilityId === facilityId);
  const resource = state.stage.resourceCatalog.find((item) => item.id === resourceId);

  if (finished === undefined || storage === undefined || resource === undefined) {
    return null;
  }

  const definition = state.stage.storageCatalog.find((item) => item.facilityKind === finished.kind);

  if (definition === undefined || !definition.allowedResourceIds.includes(resourceId)) {
    return null;
  }

  const same: string[] = [];
  const empty: string[] = [];

  for (const slot of storage.slots) {
    const occupied = slot.quantity * resource.unitVolume;

    if (!Number.isSafeInteger(occupied) || occupied + resource.unitVolume > slot.capacityVolume) {
      continue;
    }

    if (slot.quantity > 0 && slot.resourceId === resourceId) {
      same.push(slot.id);
    } else if (slot.quantity === 0 && slot.resourceId === null) {
      empty.push(slot.id);
    }
  }

  return same[0] ?? empty[0] ?? null;
}

function producerAtFacility(state: GameState, facilityId: string): boolean {
  const facility = state.construction.facilities.find((item) => item.id === facilityId);

  if (facility === undefined) {
    return false;
  }

  const blocked = new Set(facility.cells.map((cell) => cellKey(cell.x, cell.y)));

  return state.residents.some((resident) => {
    if (!isProducer(state, resident.id, facilityId) || resident.status !== 'idle') {
      return false;
    }

    const approach = bestApproach(state, resident.cell, facility.cells, blocked);
    return approach !== null && approach.cost === 0n;
  });
}

function producerFacility(state: GameState, residentId: string): string | null {
  for (const labor of state.labor.facilities) {
    if (!isProducer(state, residentId, labor.facilityId)) {
      continue;
    }

    if (runnableRecipe(state, labor.facilityId) !== null) {
      return labor.facilityId;
    }
  }

  return null;
}

function isProducer(state: GameState, residentId: string, facilityId: string): boolean {
  const labor = state.labor.facilities.find((item) => item.facilityId === facilityId);

  if (labor === undefined || runnableRecipe(state, facilityId) === null) {
    return false;
  }

  return (
    labor.generalAssignedIds.includes(residentId) || labor.assignedHeroIds.includes(residentId)
  );
}

function holdsOtherLoad(state: GameState, residentId: string): boolean {
  return (
    state.logistics.carries.some((carry) => carry.residentId === residentId) ||
    state.logistics.activities.some((activity) => activity.residentId === residentId) ||
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId) ||
    state.constructionProgress.tasks.some((task) => task.residentId === residentId)
  );
}

function inputDeliveryTask(
  residentId: string,
  carry: ProductionCarry,
  approach: GridCoord,
): ProductionTask {
  return {
    residentId,
    facilityId: carry.facilityId,
    resourceId: carry.resourceId,
    direction: 'input',
    phase: 'to-facility',
    storageId: null,
    approach,
  };
}

function findResident(state: GameState, residentId: string): Resident | undefined {
  return state.residents.find((resident) => resident.id === residentId);
}

function findTask(state: GameState, residentId: string): ProductionTask | undefined {
  return state.production.tasks.find((task) => task.residentId === residentId);
}

function findCarry(state: GameState, residentId: string): ProductionCarry | undefined {
  return state.production.carries.find((carry) => carry.residentId === residentId);
}

function idleOn(resident: Resident, cell: GridCoord): boolean {
  return resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y;
}

function withProduction(state: GameState, production: ProductionProgress): GameState {
  return { ...state, production };
}

function putTask(state: GameState, task: ProductionTask): GameState {
  return withProduction(state, {
    ...state.production,
    tasks: [...state.production.tasks.filter((item) => item.residentId !== task.residentId), task],
  });
}

function dropTask(state: GameState, residentId: string): GameState {
  return withProduction(state, {
    ...state.production,
    tasks: state.production.tasks.filter((item) => item.residentId !== residentId),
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
