import type { StageDefinition } from '../time/types';
import type { HappinessBand, HappinessSettings } from './types';

export const DEFAULT_HAPPINESS_SETTINGS: HappinessSettings = Object.freeze({
  weights: Object.freeze({ housing: 0.35, population: 0.2, satiety: 0.45 }),
  population: Object.freeze({
    targetProductiveShare: 0.5,
    smallVillageMax: 6,
    smallVillageFloor: 80,
  }),
  emptyVillageScore: 100,
  starvingAfterDays: 2,
  birthMultipliers: Object.freeze([
    Object.freeze({ min: 90, max: 100, value: 1.3 }),
    Object.freeze({ min: 70, max: 89, value: 1.1 }),
    Object.freeze({ min: 40, max: 69, value: 1 }),
    Object.freeze({ min: 20, max: 39, value: 0.7 }),
    Object.freeze({ min: 0, max: 19, value: 0.3 }),
  ]),
  healthDeltas: Object.freeze([
    Object.freeze({ min: 90, max: 100, value: 2 }),
    Object.freeze({ min: 70, max: 89, value: 1 }),
    Object.freeze({ min: 40, max: 69, value: 0 }),
    Object.freeze({ min: 20, max: 39, value: -1 }),
    Object.freeze({ min: 0, max: 19, value: -2 }),
  ]),
  mealHealth: Object.freeze({ satiated: 0, hungry: -1, starving: -3 }),
  defaultHealth: 100,
});

export function happinessSettings(stage: StageDefinition): HappinessSettings {
  return stage.happiness ?? DEFAULT_HAPPINESS_SETTINGS;
}

export function copyHappinessSettings(settings: HappinessSettings): HappinessSettings {
  validateHappinessSettings(settings);
  return Object.freeze({
    weights: Object.freeze({ ...settings.weights }),
    population: Object.freeze({ ...settings.population }),
    emptyVillageScore: settings.emptyVillageScore,
    starvingAfterDays: settings.starvingAfterDays,
    birthMultipliers: Object.freeze(
      settings.birthMultipliers.map((band) => Object.freeze({ ...band })),
    ),
    healthDeltas: Object.freeze(settings.healthDeltas.map((band) => Object.freeze({ ...band }))),
    mealHealth: Object.freeze({ ...settings.mealHealth }),
    defaultHealth: settings.defaultHealth,
  });
}

export function validateHappinessSettings(settings: HappinessSettings): void {
  const weightSum =
    settings.weights.housing + settings.weights.population + settings.weights.satiety;

  if (
    !isUnit(settings.weights.housing) ||
    !isUnit(settings.weights.population) ||
    !isUnit(settings.weights.satiety) ||
    Math.abs(weightSum - 1) > 1e-9
  ) {
    throw new RangeError('Happiness weights must be from 0 through 1 and sum to 1.');
  }

  if (
    !isUnit(settings.population.targetProductiveShare) ||
    settings.population.targetProductiveShare <= 0
  ) {
    throw new RangeError('Target productive share must be greater than 0 and at most 1.');
  }

  if (
    !Number.isSafeInteger(settings.population.smallVillageMax) ||
    settings.population.smallVillageMax < 0
  ) {
    throw new RangeError('Small village size must be a non-negative safe integer.');
  }

  if (!isScore(settings.population.smallVillageFloor) || !isScore(settings.emptyVillageScore)) {
    throw new RangeError('Happiness floors must be from 0 through 100.');
  }

  if (!Number.isFinite(settings.starvingAfterDays) || settings.starvingAfterDays <= 0) {
    throw new RangeError('Starving threshold must be a positive number of days.');
  }

  validateBands(settings.birthMultipliers, 'Birth multipliers');
  validateBands(settings.healthDeltas, 'Health deltas');

  if (
    !Number.isFinite(settings.mealHealth.satiated) ||
    !Number.isFinite(settings.mealHealth.hungry) ||
    !Number.isFinite(settings.mealHealth.starving)
  ) {
    throw new RangeError('Meal health deltas must be finite numbers.');
  }

  if (!isScore(settings.defaultHealth)) {
    throw new RangeError('Default health must be from 0 through 100.');
  }
}

export function bandValue(bands: readonly HappinessBand[], score: number): number {
  const rounded = clampScore(score);
  const band = bands.find((item) => rounded >= item.min && rounded <= item.max);

  if (band === undefined) {
    throw new RangeError(`No happiness band covers ${rounded}.`);
  }

  return band.value;
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(100, Math.max(0, value));
}

export function roundScore(value: number): number {
  return Math.round(clampScore(value));
}

function validateBands(bands: readonly HappinessBand[], label: string): void {
  if (bands.length === 0) {
    throw new RangeError(`${label} must include at least one band.`);
  }

  for (const band of bands) {
    if (
      !Number.isFinite(band.min) ||
      !Number.isFinite(band.max) ||
      !Number.isFinite(band.value) ||
      band.min > band.max
    ) {
      throw new RangeError(`${label} must use finite min, max, and value.`);
    }
  }
}

function isUnit(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function isScore(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}
