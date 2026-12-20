import { absoluteGameMinute, mealsEnabled, queryFoodResident } from '../food/sources';
import { availableGeneralIds } from '../labor/query';
import { birthProbability, canWork, lifeStage } from '../population/life';
import type { GameState } from '../time/types';
import { bandValue, clampScore, happinessSettings, roundScore } from './settings';
import type { HappinessView, HousingStats, MealMood, VillageStats } from './types';

const STARVATION_DAYS = 3;

export function queryHousingStats(state: GameState): HousingStats {
  const capacities = new Map(
    state.stage.housingCatalog.map((item) => [item.facilityKind, item.residentCapacity]),
  );
  const houses = state.construction.facilities.filter((facility) => capacities.has(facility.kind));
  const houseIds = new Set(houses.map((house) => house.id));
  const housed = state.residents.filter(
    (resident) => resident.homeFacilityId !== null && houseIds.has(resident.homeFacilityId),
  ).length;

  return {
    houses: houses.length,
    capacity: houses.reduce((sum, house) => sum + (capacities.get(house.kind) ?? 0), 0),
    housed,
    homeless: state.residents.length - housed,
  };
}

export function queryMealMood(state: GameState, residentId: string): MealMood {
  if (!mealsEnabled(state.stage)) {
    return 'satiated';
  }

  const food = queryFoodResident(state, residentId);
  const record = state.food.residents.find((item) => item.residentId === residentId);

  if (food === null || record === undefined) {
    return 'satiated';
  }

  if (food.status === 'satiated') {
    return 'satiated';
  }

  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
  const starvingAfter = happinessSettings(state.stage).starvingAfterDays * state.stage.ticksPerDay;

  if (food.status === 'no-supply' || now - record.lastMealAt >= starvingAfter) {
    return 'starving';
  }

  return 'hungry';
}

/** 0–100 satiety from the meal clock. Meals-off stages stay at 100. */
export function querySatiety(state: GameState, residentId: string): number {
  if (!mealsEnabled(state.stage)) {
    return 100;
  }

  const record = state.food.residents.find((item) => item.residentId === residentId);

  if (record === undefined) {
    return 100;
  }

  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);

  if (now < record.hungryAt) {
    return 100;
  }

  const starvationAt = record.lastMealAt + STARVATION_DAYS * state.stage.ticksPerDay;
  const span = Math.max(1, starvationAt - record.hungryAt);
  return clampScore((100 * (starvationAt - now)) / span);
}

export function queryHappiness(state: GameState): HappinessView {
  const settings = happinessSettings(state.stage);
  const population = state.residents.length;

  if (population === 0) {
    const empty = roundScore(settings.emptyVillageScore);
    return {
      overall: empty,
      categories: { housing: empty, population: empty, satiety: empty },
      birthMultiplier: bandValue(settings.birthMultipliers, empty),
      healthDelta: bandValue(settings.healthDeltas, empty),
    };
  }

  const housing = queryHousingStats(state);
  const housingScore = roundScore((100 * housing.housed) / population);
  const populationScore = populationMixScore(state);
  const satietyScore = roundScore(
    state.residents.reduce((sum, resident) => sum + querySatiety(state, resident.id), 0) /
      population,
  );
  const overall = roundScore(
    housingScore * settings.weights.housing +
      populationScore * settings.weights.population +
      satietyScore * settings.weights.satiety,
  );

  return {
    overall,
    categories: {
      housing: housingScore,
      population: populationScore,
      satiety: satietyScore,
    },
    birthMultiplier: bandValue(settings.birthMultipliers, overall),
    healthDelta: bandValue(settings.healthDeltas, overall),
  };
}

export function queryVillageStats(state: GameState): VillageStats {
  let adults = 0;
  let children = 0;
  let elderly = 0;
  let satiated = 0;
  let hungry = 0;
  let starving = 0;
  let satietyTotal = 0;
  let healthTotal = 0;

  for (const resident of state.residents) {
    const stage = lifeStage(state, resident);

    if (stage === 'child') {
      children += 1;
    } else if (stage === 'elderly') {
      elderly += 1;
    } else {
      adults += 1;
    }

    const mood = queryMealMood(state, resident.id);
    if (mood === 'satiated') {
      satiated += 1;
    } else if (mood === 'starving') {
      starving += 1;
    } else {
      hungry += 1;
    }

    satietyTotal += querySatiety(state, resident.id);
    healthTotal += readHealth(state, resident.id);
  }

  const housing = queryHousingStats(state);
  const happiness = queryHappiness(state);
  const population = state.residents.length;

  return {
    population,
    adults,
    children,
    elderly,
    houses: housing.houses,
    housingCapacity: housing.capacity,
    housed: housing.housed,
    homeless: housing.homeless,
    unassigned: availableGeneralIds(state).length,
    satiated,
    hungry,
    starving,
    averageSatiety: population === 0 ? 100 : roundScore(satietyTotal / population),
    averageHealth:
      population === 0
        ? happinessSettings(state.stage).defaultHealth
        : roundScore(healthTotal / population),
    happiness: happiness.overall,
    happinessCategories: happiness.categories,
  };
}

export function effectiveBirthProbability(state: GameState): number {
  const base = birthProbability(state);
  if (base <= 0) return 0;
  return clampChance(base * queryHappiness(state).birthMultiplier);
}

function populationMixScore(state: GameState): number {
  const settings = happinessSettings(state.stage);
  const population = state.residents.length;
  const productive = state.residents.filter((resident) => canWork(state, resident.id)).length;
  const share = productive / population;
  const raw = clampScore((100 * share) / settings.population.targetProductiveShare);

  if (population <= settings.population.smallVillageMax) {
    return roundScore(Math.max(raw, settings.population.smallVillageFloor));
  }

  return roundScore(raw);
}

function clampChance(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }

  return Math.min(1, value);
}

function readHealth(state: GameState, residentId: string): number {
  const record = state.health?.residents.find((item) => item.residentId === residentId);
  return record === undefined
    ? happinessSettings(state.stage).defaultHealth
    : clampScore(record.health);
}
