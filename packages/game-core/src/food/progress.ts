import { eatFruit, fruitCount } from '../forestry/fruit';
import { removeDeceasedWorker } from '../labor/commands';
import { hasActiveUnit } from '../behavior/ownership';
import { consumeStored } from '../economy/commands';
import { recoverResidentLoads } from '../logistics/recover';
import { approachDoor, bestApproach, cellKey } from '../logistics/approach';
import { setDestination } from '../resident/commands';
import { stepDurationUnits } from '../resident/duration';
import type { Resident } from '../resident/types';
import { assignHomes } from '../housing/assign';
import { holdsPlotWork } from '../agriculture/query';
import { holdsForestryWork } from '../forestry/query';
import { mealWindowOpen } from '../labor/schedule';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { canSearchFood, absoluteGameMinute, edibleSupply, mealsEnabled } from './sources';
import type { FoodSourceKind, MealTask, ResidentFoodState } from './types';
import { recordStarvation } from '../campaign/progress';
import { removeResidentHealth } from '../wellbeing/health';

type Moment = { units: bigint; fraction: number };

type Candidate = {
  facilityId: string;
  source: FoodSourceKind;
  resourceId: string;
  slotId: string | null;
  approach: GridCoord;
  cost: bigint;
};

export function holdsMealTask(state: GameState, residentId: string): boolean {
  return state.food.tasks.some((task) => task.residentId === residentId);
}

/** Soonest remaining walk among meal tasks. Zero means someone is already idle. */
export function soonestMealDelay(state: GameState): Moment | null {
  let best: Moment | null = null;

  for (const task of state.food.tasks) {
    const resident = findResident(state, task.residentId);

    if (resident === undefined) {
      continue;
    }

    const delay = journeyRemaining(state, resident);

    if (best === null || earlier(delay, best)) {
      best = delay;
    }
  }

  return best;
}

/**
 * `08:00` judges starvation before any meal at that minute.
 * `23:00` keeps active meal walks. `open` eats arrivals and may start another walk.
 */
export function settleFoodSlice(state: GameState, slice: '08:00' | '23:00' | 'open'): GameState {
  if (!mealsEnabled(state.stage)) {
    return state;
  }

  if (slice === '08:00') {
    state = starve(state);
    // Yesterday's missing path or empty slot is not a permanent ban.
    for (const record of state.food.residents)
      if (record.supplyMark !== null) state = clearMark(state, record.residentId);
  }

  if (slice === '23:00' || !mealWindow(state)) {
    return continueOpenMeals(state);
  }

  return openMeals(state);
}

function openMeals(state: GameState): GameState {
  const ids = residentIds(state);
  let current = state;

  for (const id of ids) {
    current = arriveMeal(current, id);
  }

  for (const id of residentIds(current)) {
    current = startMeal(current, id);
  }

  return current;
}

function arriveMeal(state: GameState, residentId: string): GameState {
  const task = findTask(state, residentId);
  const resident = findResident(state, residentId);

  if (task === undefined || resident === undefined || resident.status !== 'idle') {
    return state;
  }

  if (resident.cell.x !== task.approach.x || resident.cell.y !== task.approach.y) {
    // Displaced by another route. The original kitchen can still have food.
    return retryOnce(state, residentId, null);
  }

  const eaten = consumeMeal(state, residentId, task);

  if (eaten === null) {
    return retryOnce(state, residentId, task.facilityId);
  }

  return eaten;
}

function retryOnce(state: GameState, residentId: string, excluded: string | null): GameState {
  const cleared = dropTask(clearMark(state, residentId), residentId);
  const resident = findResident(cleared, residentId);

  if (resident === undefined) {
    return cleared;
  }

  const chosen = chooseSource(cleared, resident, excluded);

  if (chosen === null) {
    return markSupply(cleared, residentId, edibleSupply(cleared));
  }

  return walkOrEat(cleared, residentId, chosen, false);
}

function startMeal(state: GameState, residentId: string): GameState {
  const record = findFood(state, residentId);
  const resident = findResident(state, residentId);

  if (record === undefined || resident === undefined || resident.status !== 'idle') {
    return state;
  }

  if (
    hasActiveUnit(state, residentId) ||
    state.commutes?.some((t) => t.id === residentId) ||
    state.uniformReturns?.some((t) => t.id === residentId) ||
    findTask(state, residentId) !== undefined ||
    holdsWorkLoad(state, residentId)
  ) {
    return state;
  }

  const now = nowMinute(state);

  if (now < record.hungryAt) {
    return state;
  }

  const supply = edibleSupply(state);

  if (!canSearchFood(state, record, supply)) {
    return state;
  }

  const chosen = chooseSource(state, resident, null);

  if (chosen === null) {
    return markSupply(state, residentId, supply);
  }

  return walkOrEat(clearMark(state, residentId), residentId, chosen, true);
}

function walkOrEat(
  state: GameState,
  residentId: string,
  chosen: Candidate,
  allowRetry: boolean,
): GameState {
  const resident = findResident(state, residentId);

  if (resident === undefined) {
    return state;
  }

  const tasked = putTask(state, {
    residentId,
    facilityId: chosen.facilityId,
    source: chosen.source,
    resourceId: chosen.resourceId,
    slotId: chosen.slotId,
    approach: chosen.approach,
  });

  if (resident.cell.x !== chosen.approach.x || resident.cell.y !== chosen.approach.y) {
    const walked = setDestination(tasked, residentId, chosen.approach);
    return walked.ok ? walked.state : dropTask(tasked, residentId);
  }

  const eaten = consumeMeal(tasked, residentId, {
    residentId,
    facilityId: chosen.facilityId,
    source: chosen.source,
    resourceId: chosen.resourceId,
    slotId: chosen.slotId,
    approach: chosen.approach,
  });

  if (eaten !== null) {
    return eaten;
  }

  return allowRetry
    ? retryOnce(tasked, residentId, chosen.facilityId)
    : markSupply(dropTask(tasked, residentId), residentId, edibleSupply(tasked));
}

function consumeMeal(state: GameState, residentId: string, task: MealTask): GameState | null {
  const food = state.stage.foodCatalog.find((item) => item.resourceId === task.resourceId);
  const quantity = state.stage.mealQuantity;

  if (food === undefined) {
    return null;
  }

  const taken =
    task.source === 'tree'
      ? eatFruit(state, task.facilityId, task.resourceId, quantity, nowMinute(state))
      : task.source === 'storage'
        ? takeStorage(state, task, quantity)
        : takeOutput(state, task, quantity);

  if (taken === null) {
    return null;
  }

  const now = nowMinute(taken);

  return dropTask(setIntake(taken, residentId, now, now + food.satietyGameMinutes), residentId);
}

function takeStorage(state: GameState, task: MealTask, quantity: number): GameState | null {
  if (task.slotId === null) {
    return null;
  }

  const consumed = consumeStored(state, {
    facilityId: task.facilityId,
    slotId: task.slotId,
    resourceId: task.resourceId,
    quantity,
  });

  return consumed.ok ? consumed.state : null;
}

function takeOutput(state: GameState, task: MealTask, quantity: number): GameState | null {
  const stock = state.production.outputBuffer.find(
    (item) => item.facilityId === task.facilityId && item.resourceId === task.resourceId,
  );

  if (stock === undefined || stock.quantity < quantity) {
    return null;
  }

  const quantityLeft = stock.quantity - quantity;
  const outputBuffer =
    quantityLeft === 0
      ? state.production.outputBuffer.filter((item) => item !== stock)
      : state.production.outputBuffer.map((item) =>
          item === stock ? { ...item, quantity: quantityLeft } : item,
        );

  return {
    ...state,
    production: { ...state.production, outputBuffer },
  };
}

function chooseSource(
  state: GameState,
  resident: Resident,
  excluded: string | null,
): Candidate | null {
  let best: Candidate | null = null;

  for (const storage of state.economy.storage) {
    if (storage.facilityId === excluded) {
      continue;
    }

    const slot = firstFoodSlot(state, storage.facilityId);

    if (slot === null) {
      continue;
    }

    const facility = finishedFacility(state, storage.facilityId);

    if (facility === undefined) {
      continue;
    }

    const approach = approachDoor(state, resident.cell, facility);

    if (approach === null) {
      continue;
    }

    best = prefer(best, {
      facilityId: storage.facilityId,
      source: 'storage',
      resourceId: slot.resourceId,
      slotId: slot.slotId,
      approach: approach.cell,
      cost: approach.cost,
    });
  }

  const seen = new Set<string>();

  for (const stock of state.production.outputBuffer) {
    if (
      stock.facilityId === excluded ||
      seen.has(stock.facilityId) ||
      !isFood(state, stock.resourceId)
    ) {
      continue;
    }

    if (stock.quantity < state.stage.mealQuantity) {
      continue;
    }

    seen.add(stock.facilityId);
    const facility = finishedFacility(state, stock.facilityId);

    if (facility === undefined) {
      continue;
    }

    const approach = approachDoor(state, resident.cell, facility);

    if (approach === null) {
      continue;
    }

    best = prefer(best, {
      facilityId: stock.facilityId,
      source: 'output',
      resourceId: stock.resourceId,
      slotId: null,
      approach: approach.cell,
      cost: approach.cost,
    });
  }

  for (const tree of state.forestry.trees) {
    if (tree.id === excluded) continue;
    const sp = state.stage.treeCatalog.find((v) => v.speciesId === tree.speciesId);
    if (
      !sp?.fruitResourceId ||
      !isFood(state, sp.fruitResourceId) ||
      fruitCount(tree, sp, nowMinute(state)) < state.stage.mealQuantity
    )
      continue;
    const approach = bestApproach(state, resident.cell, [tree], new Set([cellKey(tree.x, tree.y)]));
    if (approach)
      best = prefer(best, {
        facilityId: tree.id,
        source: 'tree',
        resourceId: sp.fruitResourceId,
        slotId: null,
        approach: approach.cell,
        cost: approach.cost,
      });
  }
  return best;
}

function firstFoodSlot(
  state: GameState,
  facilityId: string,
): { slotId: string; resourceId: string } | null {
  const facility = state.economy.storage.find((item) => item.facilityId === facilityId);

  if (facility === undefined) {
    return null;
  }

  for (const slot of facility.slots) {
    if (
      slot.resourceId !== null &&
      isFood(state, slot.resourceId) &&
      slot.quantity >= state.stage.mealQuantity
    ) {
      return { slotId: slot.id, resourceId: slot.resourceId };
    }
  }

  return null;
}

function prefer(best: Candidate | null, next: Candidate): Candidate {
  if (best === null || next.cost < best.cost) {
    return next;
  }

  if (next.cost > best.cost) {
    return best;
  }

  return next.facilityId < best.facilityId ? next : best;
}

function starve(state: GameState): GameState {
  const now = nowMinute(state);
  const limit = 3 * state.stage.ticksPerDay;
  let current = state;

  for (const id of residentIds(current)) {
    const record = findFood(current, id);

    if (record !== undefined && now - record.lastMealAt >= limit) {
      current = endResident(current, id, 'starvation');
    }
  }

  return current;
}

export function endResident(
  state: GameState,
  residentId: string,
  cause: 'starvation' | 'aging',
): GameState {
  const resident = findResident(state, residentId);

  if (resident === undefined) {
    return state;
  }

  const recovered = recoverResidentLoads(state, residentId);

  const ended = assignHomes(
    removeDeceasedWorker(
      {
        ...recovered,
        residents: recovered.residents.filter((item) => item.id !== residentId),
        food: {
          residents: recovered.food.residents.filter((item) => item.residentId !== residentId),
          tasks: recovered.food.tasks.filter((item) => item.residentId !== residentId),
          deceased: [
            ...recovered.food.deceased,
            {
              residentId,
              cell: { x: resident.cell.x, y: resident.cell.y },
              cause,
            },
          ],
        },
      },
      residentId,
    ),
  );

  const cleared = removeResidentHealth(ended, residentId);
  return cause === 'starvation' ? recordStarvation(cleared) : cleared;
}

function continueOpenMeals(state: GameState): GameState {
  let current = state;

  for (const id of residentIds(current)) {
    if (findTask(current, id) === undefined) {
      continue;
    }

    current = arriveMeal(current, id);
  }

  return current;
}

function holdsWorkLoad(state: GameState, residentId: string): boolean {
  if (
    state.nursery?.tasks.some((t) => t.residentId === residentId) ||
    state.logistics.recoveryHauls.some((t) => t.residentId === residentId)
  )
    return true;
  return (
    state.logistics.carries.some((carry) => carry.residentId === residentId) ||
    state.logistics.activities.some((activity) => activity.residentId === residentId) ||
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId) ||
    state.constructionProgress.tasks.some((task) => task.residentId === residentId) ||
    state.production.carries.some((carry) => carry.residentId === residentId) ||
    state.production.tasks.some((task) => task.residentId === residentId) ||
    holdsPlotWork(state, residentId) ||
    holdsForestryWork(state, residentId)
  );
}

function journeyRemaining(state: GameState, resident: Resident): Moment {
  if (resident.status !== 'moving' || resident.nextCell === null) {
    return { units: 0n, fraction: 0 };
  }

  let units = resident.remainingUnits;

  for (const cell of resident.path) {
    units += stepDurationUnits(state, cell.x, cell.y);
  }

  return { units, fraction: resident.remainingFraction };
}

function earlier(left: Moment, right: Moment): boolean {
  return left.units < right.units || (left.units === right.units && left.fraction < right.fraction);
}

function mealWindow(state: GameState): boolean {
  return mealWindowOpen(state.stage, state.time.minuteOfDay);
}

function nowMinute(state: GameState): number {
  return absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
}

function isFood(state: GameState, resourceId: string): boolean {
  return state.stage.foodCatalog.some((food) => food.resourceId === resourceId);
}

function finishedFacility(state: GameState, facilityId: string) {
  return state.construction.facilities.find((facility) => facility.id === facilityId);
}

function residentIds(state: GameState): string[] {
  return state.residents
    .map((resident) => resident.id)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

function findResident(state: GameState, residentId: string): Resident | undefined {
  return state.residents.find((resident) => resident.id === residentId);
}

function findFood(state: GameState, residentId: string): ResidentFoodState | undefined {
  return state.food.residents.find((food) => food.residentId === residentId);
}

function findTask(state: GameState, residentId: string): MealTask | undefined {
  return state.food.tasks.find((task) => task.residentId === residentId);
}

function putTask(state: GameState, task: MealTask): GameState {
  return {
    ...state,
    food: {
      ...state.food,
      tasks: [...state.food.tasks.filter((item) => item.residentId !== task.residentId), task],
    },
  };
}

function dropTask(state: GameState, residentId: string): GameState {
  if (!holdsMealTask(state, residentId)) {
    return state;
  }

  return {
    ...state,
    food: {
      ...state.food,
      tasks: state.food.tasks.filter((task) => task.residentId !== residentId),
    },
  };
}

export function setIntake(
  state: GameState,
  residentId: string,
  lastMealAt: number,
  hungryAt: number,
): GameState {
  return {
    ...state,
    food: {
      ...state.food,
      residents: state.food.residents.map((food) =>
        food.residentId === residentId ? { ...food, lastMealAt, hungryAt, supplyMark: null } : food,
      ),
    },
  };
}

function markSupply(state: GameState, residentId: string, supply: number): GameState {
  return {
    ...state,
    food: {
      ...state.food,
      residents: state.food.residents.map((food) =>
        food.residentId === residentId
          ? { ...food, supplyMark: supply, lastSearchAt: nowMinute(state) }
          : food,
      ),
    },
  };
}

function clearMark(state: GameState, residentId: string): GameState {
  const food = findFood(state, residentId);

  if (food === undefined || food.supplyMark === null) {
    return state;
  }

  return {
    ...state,
    food: {
      ...state.food,
      residents: state.food.residents.map((item) =>
        item.residentId === residentId ? { ...item, supplyMark: null } : item,
      ),
    },
  };
}
