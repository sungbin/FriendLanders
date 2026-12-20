import { fruitCount } from '../forestry/fruit';
import type { GameState, StageDefinition } from '../time/types';
import type { FoodDefinition, FoodState, InitialFoodState, InitialOutputStock } from './types';
import { emptyFoodState } from './types';

export type FoodStatus = 'satiated' | 'hungry' | 'seeking' | 'no-supply';

export type FoodResidentView = {
  residentId: string;
  status: FoodStatus;
  hungryAt: number;
  lastMealAt: number;
  resourceId: string | null;
  reason: string;
};

export type DeceasedResidentView = {
  residentId: string;
  cause: 'starvation' | 'aging';
};

export function absoluteGameMinute(day: number, minuteOfDay: number, ticksPerDay: number): number {
  return (day - 1) * ticksPerDay + minuteOfDay;
}

export function mealsEnabled(stage: StageDefinition): boolean {
  return stage.foodCatalog.length > 0 && stage.mealQuantity >= 1;
}

export function copyFoodCatalog(definition: StageDefinition): readonly FoodDefinition[] {
  const resources = new Set(definition.resourceCatalog.map((resource) => resource.id));
  const seen = new Set<string>();

  return Object.freeze(
    definition.foodCatalog.map((food) => {
      if (food.resourceId.trim() === '') {
        throw new RangeError('Food resource id is required.');
      }

      if (!resources.has(food.resourceId)) {
        throw new RangeError('Food catalog must refer to defined resources.');
      }

      if (seen.has(food.resourceId)) {
        throw new RangeError('Food resource ids must be unique.');
      }

      if (!Number.isSafeInteger(food.satietyGameMinutes) || food.satietyGameMinutes <= 0) {
        throw new RangeError('Food satiety must be a positive safe integer.');
      }

      seen.add(food.resourceId);
      return Object.freeze({
        resourceId: food.resourceId,
        satietyGameMinutes: food.satietyGameMinutes,
      });
    }),
  );
}

export function copyInitialFood(definition: StageDefinition): readonly InitialFoodState[] {
  const residents = new Set(definition.residents.map((resident) => resident.id));

  return Object.freeze(
    definition.initialFood.map((food) => {
      if (!residents.has(food.residentId)) {
        throw new RangeError('Initial food must refer to a stage resident.');
      }

      if (!Number.isSafeInteger(food.hungryAt) || !Number.isSafeInteger(food.lastMealAt)) {
        throw new RangeError('Initial food times must be safe integers.');
      }

      return Object.freeze({
        residentId: food.residentId,
        hungryAt: food.hungryAt,
        lastMealAt: food.lastMealAt,
      });
    }),
  );
}

export function copyInitialOutput(definition: StageDefinition): readonly InitialOutputStock[] {
  const facilities = new Set(definition.initialFacilities.map((facility) => facility.id));
  const resources = new Set(definition.resourceCatalog.map((resource) => resource.id));

  return Object.freeze(
    definition.initialOutputBuffer.map((stock) => {
      if (!facilities.has(stock.facilityId)) {
        throw new RangeError('Initial output must refer to a stage facility.');
      }

      if (!resources.has(stock.resourceId)) {
        throw new RangeError('Initial output must refer to a defined resource.');
      }

      if (!Number.isSafeInteger(stock.quantity) || stock.quantity <= 0) {
        throw new RangeError('Initial output quantity must be a positive safe integer.');
      }

      return Object.freeze({
        facilityId: stock.facilityId,
        resourceId: stock.resourceId,
        quantity: stock.quantity,
      });
    }),
  );
}

export function createFoodState(
  stage: StageDefinition,
  residentIds: readonly string[],
  day: number,
  minuteOfDay: number,
): FoodState {
  if (!mealsEnabled(stage)) {
    return emptyFoodState();
  }

  const bornAt = absoluteGameMinute(day, minuteOfDay, stage.ticksPerDay);
  const overrides = new Map(stage.initialFood.map((food) => [food.residentId, food]));
  const residents = residentIds.map((id) => {
    const override = overrides.get(id);

    return {
      residentId: id,
      hungryAt: override?.hungryAt ?? bornAt,
      lastMealAt: override?.lastMealAt ?? bornAt,
      supplyMark: null,
    };
  });

  return { residents, tasks: [], deceased: [] };
}

/** Edible units in storage slots and production output. Carries and inputs are not included. */
export function edibleSupply(state: GameState): number {
  const foods = new Set(state.stage.foodCatalog.map((food) => food.resourceId));
  let total = 0;

  for (const facility of state.economy.storage) {
    for (const slot of facility.slots) {
      if (slot.resourceId !== null && foods.has(slot.resourceId)) {
        total += slot.quantity;
      }
    }
  }

  for (const stock of state.production.outputBuffer) {
    if (foods.has(stock.resourceId)) {
      total += stock.quantity;
    }
  }

  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
  for (const tree of state.forestry.trees) {
    const sp = state.stage.treeCatalog.find((v) => v.speciesId === tree.speciesId);
    if (sp?.fruitResourceId && foods.has(sp.fruitResourceId)) total += fruitCount(tree, sp, now);
  }
  return total;
}

export function queryFoodResident(state: GameState, residentId: string): FoodResidentView | null {
  const record = state.food.residents.find((food) => food.residentId === residentId);

  if (record === undefined) {
    return null;
  }

  const task = state.food.tasks.find((item) => item.residentId === residentId);
  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
  const supply = edibleSupply(state);
  let status: FoodStatus = now >= record.hungryAt ? 'hungry' : 'satiated';

  if (task !== undefined) {
    status = 'seeking';
  } else if (status === 'hungry' && !canSearchFood(state, record, supply)) {
    status = 'no-supply';
  }

  return {
    residentId,
    status,
    hungryAt: record.hungryAt,
    lastMealAt: record.lastMealAt,
    resourceId: task?.resourceId ?? null,
    reason: reasonFor(status),
  };
}

export function queryDeceased(state: GameState): readonly DeceasedResidentView[] {
  return state.food.deceased.map((resident) => ({
    residentId: resident.residentId,
    cause: resident.cause,
  }));
}

function reasonFor(status: FoodStatus): string {
  if (status === 'satiated') {
    return 'Satiated';
  }

  if (status === 'seeking') {
    return 'Seeking food';
  }

  if (status === 'no-supply') {
    return 'No supply';
  }

  return 'Hungry';
}

/** More supply wakes a resident immediately; unchanged supply is retried on the stage clock. */
export function canSearchFood(
  state: GameState,
  record: GameState['food']['residents'][number],
  supply: number,
) {
  if (record.supplyMark === null || supply > record.supplyMark) return true;
  const interval = state.stage.lifeFoodResearchMinutes;
  if (interval === undefined) return false;
  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
  return record.lastSearchAt === undefined || now - record.lastSearchAt >= interval;
}
