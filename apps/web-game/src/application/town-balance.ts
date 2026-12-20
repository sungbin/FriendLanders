import { ensureHealth, unitsPerTick } from 'game-core';
import type { GameState, HappinessBand, HappinessSettings, StageDefinition } from 'game-core';

import productDocument from '../../../../packages/game-content/src/town-balance.json';

export type TownBalanceIssue = {
  path: string;
  reason: string;
};

export class TownBalanceError extends RangeError {
  readonly issues: readonly TownBalanceIssue[];

  constructor(issues: readonly TownBalanceIssue[]) {
    super(issues.map((issue) => `${issue.path}: ${issue.reason}`).join('; '));
    this.name = 'TownBalanceError';
    this.issues = issues;
  }
}

export type FacilityBalance = {
  outputResourceId?: string;
  outputCapacity?: number;
  displayReferenceQuantity?: Readonly<Record<string, number>>;
};

export type ResolvedTownBalance = {
  schemaVersion: 1;
  stageId: string;
  realSecondsPerDay: number;
  ticksPerDay: number;
  defaultSpeed: number;
  speeds: readonly number[];
  sleepPlaybackRate: number;
  workStartMinute: number;
  workEndMinute: number;
  sleepStartMinute: number;
  sleepEndMinute: number;
  daylightStartMinute: number;
  daylightEndMinute: number;
  gameMinutesPerCell: number;
  roadSpeedMultiplier: number;
  storage: {
    sharedCapacityVolume: number;
    slotCount: number;
  };
  food: {
    mealQuantity: number;
    satietyGameMinutes: Readonly<Record<string, number>>;
  };
  fieldTillGameMinutes: number;
  fieldSowGameMinutes: number;
  crops: Readonly<Record<string, { growthGameMinutes: number; yieldQuantity: number }>>;
  trees: Readonly<
    Record<
      string,
      {
        growthGameMinutes: number;
        woodQuantity: number;
        fruitQuantity: number;
        fruitRegenGameMinutes: number;
      }
    >
  >;
  life: {
    earlyReturnPermille: number;
    wanderRadius: number;
    wanderWaitMinutes: number;
    foodResearchMinutes: number;
  };
  facilities: Readonly<Record<string, FacilityBalance>>;
  population: {
    birthChancePerDay: number;
    agingDeathChancePerDay: number;
    adultAtMinute: number;
    elderlyAtMinute: number;
    maxBirthsPerJudgment: number;
  };
  happiness: HappinessSettings;
};

const DEFAULT_KEYS = [
  'realSecondsPerDay',
  'ticksPerDay',
  'defaultSpeed',
  'speeds',
  'sleepPlaybackRate',
  'workStart',
  'workEnd',
  'sleepStart',
  'sleepEnd',
  'daylightStart',
  'daylightEnd',
  'gameMinutesPerCell',
  'roadSpeedMultiplier',
  'storage',
  'food',
  'fieldTillGameMinutes',
  'fieldSowGameMinutes',
  'crops',
  'trees',
  'life',
  'facilities',
  'population',
  'happiness',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function issue(path: string, reason: string): TownBalanceIssue {
  return { path, reason };
}

function rejectUnknown(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  issues: TownBalanceIssue[],
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      issues.push(issue(`${path}.${key}`, 'unregistered key'));
    }
  }
}

function requireRecord(
  value: unknown,
  path: string,
  issues: TownBalanceIssue[],
): Record<string, unknown> | null {
  if (!isRecord(value)) {
    issues.push(issue(path, 'expected object'));
    return null;
  }
  return value;
}

function readInteger(
  value: unknown,
  path: string,
  issues: TownBalanceIssue[],
  options: { min: number; allowZero?: boolean },
): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    issues.push(issue(path, 'expected safe integer'));
    return null;
  }
  if (value < options.min || (!options.allowZero && value === 0 && options.min >= 0)) {
    issues.push(issue(path, `expected integer >= ${options.min}`));
    return null;
  }
  if (value < options.min) {
    issues.push(issue(path, `expected integer >= ${options.min}`));
    return null;
  }
  return value;
}

function readPositiveInteger(
  value: unknown,
  path: string,
  issues: TownBalanceIssue[],
): number | null {
  return readInteger(value, path, issues, { min: 1 });
}

function readNonNegativeInteger(
  value: unknown,
  path: string,
  issues: TownBalanceIssue[],
): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    issues.push(issue(path, 'expected integer >= 0'));
    return null;
  }
  return value;
}

function readFiniteNumber(value: unknown, path: string, issues: TownBalanceIssue[]): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    issues.push(issue(path, 'expected finite number'));
    return null;
  }
  return value;
}

function readChance(value: unknown, path: string, issues: TownBalanceIssue[]): number | null {
  const parsed = readFiniteNumber(value, path, issues);
  if (parsed === null) return null;
  if (parsed < 0 || parsed > 1) {
    issues.push(issue(path, 'expected number from 0 through 1'));
    return null;
  }
  return parsed;
}

function readScore(value: unknown, path: string, issues: TownBalanceIssue[]): number | null {
  const parsed = readFiniteNumber(value, path, issues);
  if (parsed === null) return null;
  if (parsed < 0 || parsed > 100) {
    issues.push(issue(path, 'expected number from 0 through 100'));
    return null;
  }
  return parsed;
}

function readBands(
  value: unknown,
  path: string,
  issues: TownBalanceIssue[],
): HappinessBand[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    issues.push(issue(path, 'expected non-empty band array'));
    return null;
  }
  const bands: HappinessBand[] = [];
  for (const [index, raw] of value.entries()) {
    const band = requireRecord(raw, `${path}[${index}]`, issues);
    if (!band) return null;
    rejectUnknown(band, ['min', 'max', 'value'], `${path}[${index}]`, issues);
    const min = readFiniteNumber(band.min, `${path}[${index}].min`, issues);
    const max = readFiniteNumber(band.max, `${path}[${index}].max`, issues);
    const bandValue = readFiniteNumber(band.value, `${path}[${index}].value`, issues);
    if (min === null || max === null || bandValue === null) return null;
    if (min > max) {
      issues.push(issue(`${path}[${index}]`, 'min must be at most max'));
      return null;
    }
    bands.push({ min, max, value: bandValue });
  }
  return bands;
}

function readClock(value: unknown, path: string, issues: TownBalanceIssue[]): number | null {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    issues.push(issue(path, 'expected HH:mm'));
    return null;
  }
  const [hours, minutes] = value.split(':').map(Number);
  return hours! * 60 + minutes!;
}

function mergeRecords(
  base: Record<string, unknown>,
  overlay: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (overlay === undefined) {
    return { ...base };
  }
  const next: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    const current = next[key];
    if (isRecord(current) && isRecord(value)) {
      next[key] = mergeRecords(current, value);
    } else {
      next[key] = value;
    }
  }
  return next;
}

function parseDocument(
  document: unknown,
  issues: TownBalanceIssue[],
): {
  defaults: Record<string, unknown>;
  stages: Record<string, unknown>;
} | null {
  const root = requireRecord(document, 'town-balance', issues);
  if (root === null) {
    return null;
  }
  rejectUnknown(root, ['schemaVersion', 'defaults', 'stages'], 'town-balance', issues);
  if (root.schemaVersion !== 1) {
    issues.push(issue('town-balance.schemaVersion', 'expected 1'));
  }
  const defaults = requireRecord(root.defaults, 'town-balance.defaults', issues);
  const stages = requireRecord(root.stages, 'town-balance.stages', issues);
  if (defaults === null || stages === null) {
    return null;
  }
  return { defaults, stages };
}

function resolveMerged(
  merged: Record<string, unknown>,
  path: string,
  issues: TownBalanceIssue[],
): ResolvedTownBalance | null {
  rejectUnknown(merged, DEFAULT_KEYS, path, issues);
  for (const key of DEFAULT_KEYS) {
    if (!(key in merged)) {
      issues.push(issue(`${path}.${key}`, 'missing required setting'));
    }
  }

  const realSecondsPerDay = readPositiveInteger(
    merged.realSecondsPerDay,
    `${path}.realSecondsPerDay`,
    issues,
  );
  const ticksPerDay = readPositiveInteger(merged.ticksPerDay, `${path}.ticksPerDay`, issues);
  if (ticksPerDay !== null && ticksPerDay !== 1440) {
    issues.push(issue(`${path}.ticksPerDay`, 'day length is fixed at 1440 game minutes'));
  }
  const defaultSpeed = readPositiveInteger(merged.defaultSpeed, `${path}.defaultSpeed`, issues);
  const sleepPlaybackRate = readPositiveInteger(
    merged.sleepPlaybackRate,
    `${path}.sleepPlaybackRate`,
    issues,
  );
  if (!Array.isArray(merged.speeds) || merged.speeds.length === 0) {
    issues.push(issue(`${path}.speeds`, 'expected non-empty array'));
  }
  const speeds = Array.isArray(merged.speeds)
    ? merged.speeds.map((speed, index) =>
        readPositiveInteger(speed, `${path}.speeds[${index}]`, issues),
      )
    : [];
  if (speeds.every((speed) => speed !== null) && defaultSpeed !== null) {
    const unique = new Set(speeds);
    if (unique.size !== speeds.length) {
      issues.push(issue(`${path}.speeds`, 'speeds must be unique'));
    }
    if (!speeds.includes(1) || !speeds.includes(defaultSpeed)) {
      issues.push(issue(`${path}.speeds`, 'speeds must include 1 and defaultSpeed'));
    }
  }

  const workStartMinute = readClock(merged.workStart, `${path}.workStart`, issues);
  const workEndMinute = readClock(merged.workEnd, `${path}.workEnd`, issues);
  const sleepStartMinute = readClock(merged.sleepStart, `${path}.sleepStart`, issues);
  const sleepEndMinute = readClock(merged.sleepEnd, `${path}.sleepEnd`, issues);
  const daylightStartMinute = readClock(merged.daylightStart, `${path}.daylightStart`, issues);
  const daylightEndMinute = readClock(merged.daylightEnd, `${path}.daylightEnd`, issues);
  if (
    workStartMinute !== null &&
    workEndMinute !== null &&
    sleepStartMinute !== null &&
    sleepEndMinute !== null
  ) {
    if (workStartMinute === workEndMinute) {
      issues.push(issue(`${path}.workEnd`, 'work window cannot be empty'));
    }
    if (sleepStartMinute === sleepEndMinute) {
      issues.push(issue(`${path}.sleepEnd`, 'sleep window cannot be empty'));
    }
    if (workEndMinute !== sleepStartMinute && workStartMinute !== sleepEndMinute) {
      // Rest is derived as the complement of work and sleep. Overlap is rejected below.
    }
    const sample = [0, 1, 479, 480, 1019, 1020, 1379, 1380, 1439];
    for (const minute of sample) {
      const inWork =
        workStartMinute < workEndMinute
          ? minute >= workStartMinute && minute < workEndMinute
          : minute >= workStartMinute || minute < workEndMinute;
      const inSleep =
        sleepStartMinute < sleepEndMinute
          ? minute >= sleepStartMinute && minute < sleepEndMinute
          : minute >= sleepStartMinute || minute < sleepEndMinute;
      if (inWork && inSleep) {
        issues.push(issue(`${path}.sleepStart`, 'work and sleep windows overlap'));
        break;
      }
    }
  }

  const gameMinutesPerCell = readPositiveInteger(
    merged.gameMinutesPerCell,
    `${path}.gameMinutesPerCell`,
    issues,
  );
  if (typeof merged.roadSpeedMultiplier !== 'number' || !(merged.roadSpeedMultiplier > 0)) {
    issues.push(issue(`${path}.roadSpeedMultiplier`, 'expected positive number'));
  }

  const storage = requireRecord(merged.storage, `${path}.storage`, issues);
  if (storage) {
    rejectUnknown(storage, ['sharedCapacityVolume', 'slotCount'], `${path}.storage`, issues);
  }
  const sharedCapacityVolume = storage
    ? readPositiveInteger(
        storage.sharedCapacityVolume,
        `${path}.storage.sharedCapacityVolume`,
        issues,
      )
    : null;
  const slotCount = storage
    ? readPositiveInteger(storage.slotCount, `${path}.storage.slotCount`, issues)
    : null;

  const food = requireRecord(merged.food, `${path}.food`, issues);
  if (food) {
    rejectUnknown(food, ['mealQuantity', 'satietyGameMinutes'], `${path}.food`, issues);
  }
  const mealQuantity = food
    ? readNonNegativeInteger(food.mealQuantity, `${path}.food.mealQuantity`, issues)
    : null;
  const satietyRecord = food
    ? requireRecord(food.satietyGameMinutes, `${path}.food.satietyGameMinutes`, issues)
    : null;
  const satietyGameMinutes: Record<string, number> = {};
  if (satietyRecord) {
    for (const [resourceId, minutes] of Object.entries(satietyRecord)) {
      const parsed = readPositiveInteger(
        minutes,
        `${path}.food.satietyGameMinutes.${resourceId}`,
        issues,
      );
      if (parsed !== null) {
        satietyGameMinutes[resourceId] = parsed;
      }
    }
  }

  const fieldTillGameMinutes = readNonNegativeInteger(
    merged.fieldTillGameMinutes,
    `${path}.fieldTillGameMinutes`,
    issues,
  );
  const fieldSowGameMinutes = readNonNegativeInteger(
    merged.fieldSowGameMinutes,
    `${path}.fieldSowGameMinutes`,
    issues,
  );

  const cropsRecord = requireRecord(merged.crops, `${path}.crops`, issues);
  const crops: Record<string, { growthGameMinutes: number; yieldQuantity: number }> = {};
  if (cropsRecord) {
    for (const [cropId, raw] of Object.entries(cropsRecord)) {
      const crop = requireRecord(raw, `${path}.crops.${cropId}`, issues);
      if (!crop) continue;
      rejectUnknown(
        crop,
        ['growthGameMinutes', 'yieldQuantity'],
        `${path}.crops.${cropId}`,
        issues,
      );
      const growthGameMinutes = readPositiveInteger(
        crop.growthGameMinutes,
        `${path}.crops.${cropId}.growthGameMinutes`,
        issues,
      );
      const yieldQuantity = readPositiveInteger(
        crop.yieldQuantity,
        `${path}.crops.${cropId}.yieldQuantity`,
        issues,
      );
      if (growthGameMinutes !== null && yieldQuantity !== null) {
        crops[cropId] = { growthGameMinutes, yieldQuantity };
      }
    }
  }

  const treesRecord = requireRecord(merged.trees, `${path}.trees`, issues);
  const trees: Record<
    string,
    {
      growthGameMinutes: number;
      woodQuantity: number;
      fruitQuantity: number;
      fruitRegenGameMinutes: number;
    }
  > = {};
  if (treesRecord) {
    for (const [speciesId, raw] of Object.entries(treesRecord)) {
      const tree = requireRecord(raw, `${path}.trees.${speciesId}`, issues);
      if (!tree) continue;
      rejectUnknown(
        tree,
        ['growthGameMinutes', 'woodQuantity', 'fruitQuantity', 'fruitRegenGameMinutes'],
        `${path}.trees.${speciesId}`,
        issues,
      );
      const growthGameMinutes = readPositiveInteger(
        tree.growthGameMinutes,
        `${path}.trees.${speciesId}.growthGameMinutes`,
        issues,
      );
      const woodQuantity = readNonNegativeInteger(
        tree.woodQuantity,
        `${path}.trees.${speciesId}.woodQuantity`,
        issues,
      );
      const fruitQuantity = readNonNegativeInteger(
        tree.fruitQuantity,
        `${path}.trees.${speciesId}.fruitQuantity`,
        issues,
      );
      const fruitRegenGameMinutes = readNonNegativeInteger(
        tree.fruitRegenGameMinutes,
        `${path}.trees.${speciesId}.fruitRegenGameMinutes`,
        issues,
      );
      if (
        growthGameMinutes !== null &&
        woodQuantity !== null &&
        fruitQuantity !== null &&
        fruitRegenGameMinutes !== null
      ) {
        if (fruitQuantity === 0 && fruitRegenGameMinutes !== 0) {
          issues.push(
            issue(
              `${path}.trees.${speciesId}.fruitRegenGameMinutes`,
              'fruitless species must use 0 regeneration',
            ),
          );
        }
        if (fruitQuantity > 0 && fruitRegenGameMinutes <= 0) {
          issues.push(
            issue(
              `${path}.trees.${speciesId}.fruitRegenGameMinutes`,
              'fruit species need a positive regeneration time',
            ),
          );
        }
        trees[speciesId] = {
          growthGameMinutes,
          woodQuantity,
          fruitQuantity,
          fruitRegenGameMinutes,
        };
      }
    }
  }

  const life = requireRecord(merged.life, `${path}.life`, issues);
  if (life) {
    rejectUnknown(
      life,
      ['earlyReturnPermille', 'wanderRadius', 'wanderWaitMinutes', 'foodResearchMinutes'],
      `${path}.life`,
      issues,
    );
  }
  const earlyReturnPermille = life
    ? readNonNegativeInteger(life.earlyReturnPermille, `${path}.life.earlyReturnPermille`, issues)
    : null;
  if (earlyReturnPermille !== null && earlyReturnPermille > 1000) {
    issues.push(issue(`${path}.life.earlyReturnPermille`, 'expected integer 0..1000'));
  }
  const wanderRadius = life
    ? readNonNegativeInteger(life.wanderRadius, `${path}.life.wanderRadius`, issues)
    : null;
  const wanderWaitMinutes = life
    ? readNonNegativeInteger(life.wanderWaitMinutes, `${path}.life.wanderWaitMinutes`, issues)
    : null;
  const foodResearchMinutes = life
    ? readNonNegativeInteger(life.foodResearchMinutes, `${path}.life.foodResearchMinutes`, issues)
    : null;

  const population = requireRecord(merged.population, `${path}.population`, issues);
  if (population) {
    rejectUnknown(
      population,
      [
        'birthChancePerDay',
        'agingDeathChancePerDay',
        'adultAtMinute',
        'elderlyAtMinute',
        'maxBirthsPerJudgment',
      ],
      `${path}.population`,
      issues,
    );
  }
  const birthChancePerDay = population
    ? readChance(population.birthChancePerDay, `${path}.population.birthChancePerDay`, issues)
    : null;
  const agingDeathChancePerDay = population
    ? readChance(
        population.agingDeathChancePerDay,
        `${path}.population.agingDeathChancePerDay`,
        issues,
      )
    : null;
  const adultAtMinute = population
    ? readNonNegativeInteger(population.adultAtMinute, `${path}.population.adultAtMinute`, issues)
    : null;
  const elderlyAtMinute = population
    ? readNonNegativeInteger(
        population.elderlyAtMinute,
        `${path}.population.elderlyAtMinute`,
        issues,
      )
    : null;
  const maxBirthsPerJudgment = population
    ? readPositiveInteger(
        population.maxBirthsPerJudgment,
        `${path}.population.maxBirthsPerJudgment`,
        issues,
      )
    : null;
  if (adultAtMinute !== null && elderlyAtMinute !== null && elderlyAtMinute < adultAtMinute) {
    issues.push(issue(`${path}.population.elderlyAtMinute`, 'must be at or after adulthood'));
  }

  const happinessRecord = requireRecord(merged.happiness, `${path}.happiness`, issues);
  let happiness: HappinessSettings | null = null;
  if (happinessRecord) {
    rejectUnknown(
      happinessRecord,
      [
        'weights',
        'population',
        'emptyVillageScore',
        'starvingAfterDays',
        'birthMultipliers',
        'healthDeltas',
        'mealHealth',
        'defaultHealth',
      ],
      `${path}.happiness`,
      issues,
    );
    const weights = requireRecord(happinessRecord.weights, `${path}.happiness.weights`, issues);
    if (weights) {
      rejectUnknown(
        weights,
        ['housing', 'population', 'satiety'],
        `${path}.happiness.weights`,
        issues,
      );
    }
    const mix = requireRecord(happinessRecord.population, `${path}.happiness.population`, issues);
    if (mix) {
      rejectUnknown(
        mix,
        ['targetProductiveShare', 'smallVillageMax', 'smallVillageFloor'],
        `${path}.happiness.population`,
        issues,
      );
    }
    const mealHealth = requireRecord(
      happinessRecord.mealHealth,
      `${path}.happiness.mealHealth`,
      issues,
    );
    if (mealHealth) {
      rejectUnknown(
        mealHealth,
        ['satiated', 'hungry', 'starving'],
        `${path}.happiness.mealHealth`,
        issues,
      );
    }
    const housingWeight = weights
      ? readChance(weights.housing, `${path}.happiness.weights.housing`, issues)
      : null;
    const populationWeight = weights
      ? readChance(weights.population, `${path}.happiness.weights.population`, issues)
      : null;
    const satietyWeight = weights
      ? readChance(weights.satiety, `${path}.happiness.weights.satiety`, issues)
      : null;
    if (
      housingWeight !== null &&
      populationWeight !== null &&
      satietyWeight !== null &&
      Math.abs(housingWeight + populationWeight + satietyWeight - 1) > 1e-9
    ) {
      issues.push(issue(`${path}.happiness.weights`, 'weights must sum to 1'));
    }
    const targetProductiveShare = mix
      ? readChance(
          mix.targetProductiveShare,
          `${path}.happiness.population.targetProductiveShare`,
          issues,
        )
      : null;
    const smallVillageMax = mix
      ? readNonNegativeInteger(
          mix.smallVillageMax,
          `${path}.happiness.population.smallVillageMax`,
          issues,
        )
      : null;
    const smallVillageFloor = mix
      ? readScore(mix.smallVillageFloor, `${path}.happiness.population.smallVillageFloor`, issues)
      : null;
    const emptyVillageScore = readScore(
      happinessRecord.emptyVillageScore,
      `${path}.happiness.emptyVillageScore`,
      issues,
    );
    const starvingAfterDays = readFiniteNumber(
      happinessRecord.starvingAfterDays,
      `${path}.happiness.starvingAfterDays`,
      issues,
    );
    if (starvingAfterDays !== null && starvingAfterDays <= 0) {
      issues.push(issue(`${path}.happiness.starvingAfterDays`, 'expected number > 0'));
    }
    const birthMultipliers = readBands(
      happinessRecord.birthMultipliers,
      `${path}.happiness.birthMultipliers`,
      issues,
    );
    const healthDeltas = readBands(
      happinessRecord.healthDeltas,
      `${path}.happiness.healthDeltas`,
      issues,
    );
    const mealSatiated = mealHealth
      ? readFiniteNumber(mealHealth.satiated, `${path}.happiness.mealHealth.satiated`, issues)
      : null;
    const mealHungry = mealHealth
      ? readFiniteNumber(mealHealth.hungry, `${path}.happiness.mealHealth.hungry`, issues)
      : null;
    const mealStarving = mealHealth
      ? readFiniteNumber(mealHealth.starving, `${path}.happiness.mealHealth.starving`, issues)
      : null;
    const defaultHealth = readScore(
      happinessRecord.defaultHealth,
      `${path}.happiness.defaultHealth`,
      issues,
    );
    if (
      housingWeight !== null &&
      populationWeight !== null &&
      satietyWeight !== null &&
      targetProductiveShare !== null &&
      targetProductiveShare > 0 &&
      smallVillageMax !== null &&
      smallVillageFloor !== null &&
      emptyVillageScore !== null &&
      starvingAfterDays !== null &&
      starvingAfterDays > 0 &&
      birthMultipliers !== null &&
      healthDeltas !== null &&
      mealSatiated !== null &&
      mealHungry !== null &&
      mealStarving !== null &&
      defaultHealth !== null
    ) {
      happiness = {
        weights: {
          housing: housingWeight,
          population: populationWeight,
          satiety: satietyWeight,
        },
        population: {
          targetProductiveShare,
          smallVillageMax,
          smallVillageFloor,
        },
        emptyVillageScore,
        starvingAfterDays,
        birthMultipliers,
        healthDeltas,
        mealHealth: {
          satiated: mealSatiated,
          hungry: mealHungry,
          starving: mealStarving,
        },
        defaultHealth,
      };
    }
  }

  const facilitiesRecord = requireRecord(merged.facilities, `${path}.facilities`, issues);
  const facilities: Record<string, FacilityBalance> = {};
  if (facilitiesRecord) {
    for (const [kind, raw] of Object.entries(facilitiesRecord)) {
      const facility = requireRecord(raw, `${path}.facilities.${kind}`, issues);
      if (!facility) continue;
      rejectUnknown(
        facility,
        ['outputResourceId', 'outputCapacity', 'displayReferenceQuantity'],
        `${path}.facilities.${kind}`,
        issues,
      );
      const next: FacilityBalance = {};
      if (facility.outputResourceId !== undefined) {
        if (
          typeof facility.outputResourceId !== 'string' ||
          facility.outputResourceId.trim() === ''
        ) {
          issues.push(issue(`${path}.facilities.${kind}.outputResourceId`, 'expected resource id'));
        } else {
          next.outputResourceId = facility.outputResourceId;
        }
      }
      if (facility.outputCapacity !== undefined) {
        const capacity = readPositiveInteger(
          facility.outputCapacity,
          `${path}.facilities.${kind}.outputCapacity`,
          issues,
        );
        if (capacity !== null) {
          next.outputCapacity = capacity;
        }
      }
      if (facility.displayReferenceQuantity !== undefined) {
        const refs = requireRecord(
          facility.displayReferenceQuantity,
          `${path}.facilities.${kind}.displayReferenceQuantity`,
          issues,
        );
        if (refs) {
          const display: Record<string, number> = {};
          for (const [resourceId, quantity] of Object.entries(refs)) {
            const parsed = readPositiveInteger(
              quantity,
              `${path}.facilities.${kind}.displayReferenceQuantity.${resourceId}`,
              issues,
            );
            if (parsed !== null) {
              display[resourceId] = parsed;
            }
          }
          next.displayReferenceQuantity = display;
        }
      }
      if (next.outputCapacity !== undefined && next.outputResourceId === undefined) {
        issues.push(
          issue(
            `${path}.facilities.${kind}.outputResourceId`,
            'outputCapacity needs a resource id',
          ),
        );
      }
      facilities[kind] = next;
    }
  }

  if (
    realSecondsPerDay !== null &&
    ticksPerDay === 1440 &&
    defaultSpeed !== null &&
    sleepPlaybackRate !== null &&
    speeds.every((speed) => speed !== null) &&
    workStartMinute !== null &&
    workEndMinute !== null &&
    sleepStartMinute !== null &&
    sleepEndMinute !== null &&
    daylightStartMinute !== null &&
    daylightEndMinute !== null &&
    gameMinutesPerCell !== null &&
    typeof merged.roadSpeedMultiplier === 'number' &&
    merged.roadSpeedMultiplier > 0 &&
    sharedCapacityVolume !== null &&
    slotCount !== null &&
    mealQuantity !== null &&
    fieldTillGameMinutes !== null &&
    fieldSowGameMinutes !== null &&
    earlyReturnPermille !== null &&
    wanderRadius !== null &&
    wanderWaitMinutes !== null &&
    foodResearchMinutes !== null &&
    birthChancePerDay !== null &&
    agingDeathChancePerDay !== null &&
    adultAtMinute !== null &&
    elderlyAtMinute !== null &&
    maxBirthsPerJudgment !== null &&
    happiness !== null
  ) {
    try {
      unitsPerTick(realSecondsPerDay, ticksPerDay);
    } catch (error) {
      issues.push(
        issue(
          `${path}.realSecondsPerDay`,
          error instanceof Error ? error.message : 'tick length cannot be represented exactly',
        ),
      );
    }
    for (const [kind, facility] of Object.entries(facilities)) {
      if (facility.outputCapacity !== undefined && facility.outputCapacity < 1)
        issues.push(
          issue(path + '.facilities.' + kind + '.outputCapacity', 'capacity below one haul'),
        );
    }
    if (issues.length > 0) {
      return null;
    }
    return {
      schemaVersion: 1,
      stageId: '',
      realSecondsPerDay,
      ticksPerDay,
      defaultSpeed,
      speeds: speeds as number[],
      sleepPlaybackRate,
      workStartMinute,
      workEndMinute,
      sleepStartMinute,
      sleepEndMinute,
      daylightStartMinute,
      daylightEndMinute,
      gameMinutesPerCell,
      roadSpeedMultiplier: merged.roadSpeedMultiplier,
      storage: { sharedCapacityVolume, slotCount },
      food: { mealQuantity, satietyGameMinutes },
      fieldTillGameMinutes,
      fieldSowGameMinutes,
      crops,
      trees,
      life: {
        earlyReturnPermille,
        wanderRadius,
        wanderWaitMinutes,
        foodResearchMinutes,
      },
      facilities,
      population: {
        birthChancePerDay,
        agingDeathChancePerDay,
        adultAtMinute,
        elderlyAtMinute,
        maxBirthsPerJudgment,
      },
      happiness,
    };
  }

  return null;
}

export function loadTownBalanceDocument(): unknown {
  return productDocument;
}

export function resolveTownBalance(
  document: unknown,
  stageId: string,
  override?: unknown,
): ResolvedTownBalance {
  const issues: TownBalanceIssue[] = [];
  const parsed = parseDocument(document, issues);
  if (parsed === null) {
    throw new TownBalanceError(issues);
  }
  if (stageId.trim() === '') {
    issues.push(issue('stageId', 'stage id is required'));
  }
  const stageOverlay = parsed.stages[stageId];
  if (stageOverlay !== undefined && !isRecord(stageOverlay)) {
    issues.push(issue(`town-balance.stages.${stageId}`, 'expected object'));
  }
  let merged = mergeRecords(parsed.defaults, isRecord(stageOverlay) ? stageOverlay : undefined);
  if (override !== undefined) {
    const overlay = requireRecord(override, 'override', issues);
    if (overlay) {
      merged = mergeRecords(merged, overlay);
    }
  }
  const resolved = resolveMerged(merged, 'resolved', issues);
  if (resolved === null || issues.length > 0) {
    throw new TownBalanceError(
      issues.length > 0 ? issues : [issue('resolved', 'invalid settings')],
    );
  }
  return { ...resolved, stageId };
}

export function productTownBalance(stageId: string, override?: unknown): ResolvedTownBalance {
  return resolveTownBalance(loadTownBalanceDocument(), stageId, override);
}

export function applyTownBalance(
  stage: StageDefinition,
  balance: ResolvedTownBalance,
): StageDefinition {
  return {
    ...stage,
    realSecondsPerDay: balance.realSecondsPerDay,
    ticksPerDay: balance.ticksPerDay,
    speeds: [...balance.speeds],
    defaultSpeed: balance.defaultSpeed,
    displayReferences: Object.fromEntries(
      Object.entries(balance.facilities).map(([kind, facility]) => [
        kind,
        { ...facility.displayReferenceQuantity },
      ]),
    ),
    sleepPlaybackRate: balance.sleepPlaybackRate,
    workStartMinute: balance.workStartMinute,
    workEndMinute: balance.workEndMinute,
    sleepStartMinute: balance.sleepStartMinute,
    sleepEndMinute: balance.sleepEndMinute,
    daylight: { start: balance.daylightStartMinute, end: balance.daylightEndMinute },
    gameMinutesPerCell: balance.gameMinutesPerCell,
    roadSpeedMultiplier: balance.roadSpeedMultiplier,
    storageCatalog: stage.storageCatalog.map((storage) =>
      storage.facilityKind === 'storage'
        ? {
            ...storage,
            slotCount: Math.max(storage.slotCount, balance.storage.slotCount),
            sharedCapacityVolume:
              storage.sharedCapacityVolume ?? balance.storage.sharedCapacityVolume,
          }
        : storage,
    ),
    foodCatalog: stage.foodCatalog.map((food) => ({
      ...food,
      satietyGameMinutes:
        balance.food.satietyGameMinutes[food.resourceId] ?? food.satietyGameMinutes,
    })),
    mealQuantity: stage.mealQuantity === 0 ? 0 : balance.food.mealQuantity,
    fieldTillGameMinutes: balance.fieldTillGameMinutes,
    fieldSowGameMinutes: balance.fieldSowGameMinutes,
    cropCatalog: stage.cropCatalog.map((crop) => {
      const next = balance.crops[crop.cropId];
      return next === undefined
        ? crop
        : { ...crop, growthGameMinutes: next.growthGameMinutes, yieldQuantity: next.yieldQuantity };
    }),
    treeCatalog: stage.treeCatalog.map((tree) => {
      const next = balance.trees[tree.speciesId];
      return next === undefined
        ? tree
        : {
            ...tree,
            growthGameMinutes: next.growthGameMinutes,
            woodQuantity: next.woodQuantity,
            fruitQuantity: next.fruitQuantity,
            fruitRegenGameMinutes: next.fruitRegenGameMinutes,
          };
    }),
    lifeEarlyReturnPermille: balance.life.earlyReturnPermille,
    lifeWanderRadius: balance.life.wanderRadius,
    lifeWanderWaitMinutes: balance.life.wanderWaitMinutes,
    lifeFoodResearchMinutes: balance.life.foodResearchMinutes,
    birthChancePerDay: balance.population.birthChancePerDay,
    agingDeathChancePerDay: balance.population.agingDeathChancePerDay,
    adultAtMinute: balance.population.adultAtMinute,
    elderlyAtMinute: balance.population.elderlyAtMinute,
    maxBirthsPerJudgment: balance.population.maxBirthsPerJudgment,
    happiness: balance.happiness,
    productionCatalog: stage.productionCatalog.map((recipe) => {
      const facility = balance.facilities[recipe.facilityKind];
      if (facility?.outputCapacity === undefined) {
        return recipe;
      }
      if (
        facility.outputResourceId !== undefined &&
        recipe.outputs[0]?.resourceId !== facility.outputResourceId
      ) {
        throw new TownBalanceError([
          issue(
            `facilities.${recipe.facilityKind}.outputResourceId`,
            'does not match the production recipe',
          ),
        ]);
      }
      if (facility.outputCapacity < (recipe.outputs[0]?.quantity ?? 1)) {
        throw new TownBalanceError([
          issue(
            `facilities.${recipe.facilityKind}.outputCapacity`,
            'capacity is smaller than one production output',
          ),
        ]);
      }
      return { ...recipe, outputCapacity: facility.outputCapacity };
    }),
    facilityCatalog: stage.facilityCatalog.map((facility) => {
      const recipe = stage.productionCatalog.find((item) => item.facilityKind === facility.kind);
      const configured = balance.facilities[facility.kind];
      const outputCapacity = configured?.outputCapacity ?? recipe?.outputCapacity;
      const outputResourceId = configured?.outputResourceId ?? recipe?.outputs[0]?.resourceId;
      if (facility.outputStore && outputCapacity !== undefined) {
        if (facility.outputStore.capacity !== outputCapacity) {
          throw new TownBalanceError([
            issue(
              `facilities.${facility.kind}.outputCapacity`,
              'conflicts with facilityCatalog.outputStore.capacity',
            ),
          ]);
        }
      }
      if (
        configured?.outputCapacity !== undefined &&
        recipe &&
        facility.outputStore &&
        recipe.outputCapacity !== facility.outputStore.capacity
      ) {
        throw new TownBalanceError([
          issue(
            'facilities.' + facility.kind + '.outputCapacity',
            'recipe and outputStore disagree',
          ),
        ]);
      }
      if (outputCapacity !== undefined && outputResourceId !== undefined && recipe) {
        return {
          ...facility,
          outputStore: { resourceId: outputResourceId, capacity: outputCapacity },
        };
      }
      return facility;
    }),
  };
}

export function restoreTownPlay(saved: GameState, fallback: ResolvedTownBalance): GameState {
  const storageCatalog = saved.stage.storageCatalog.map((storage) =>
    storage.facilityKind === 'storage' && storage.sharedCapacityVolume === undefined
      ? { ...storage, sharedCapacityVolume: fallback.storage.sharedCapacityVolume }
      : storage,
  );
  const storage = saved.economy.storage.map((facility) => {
    const kind = saved.construction.facilities.find(
      (item) => item.id === facility.facilityId,
    )?.kind;
    const definition = storageCatalog.find((item) => item.facilityKind === kind);
    if (facility.capacityVolume !== undefined || definition?.sharedCapacityVolume === undefined) {
      return facility;
    }
    return { ...facility, capacityVolume: definition.sharedCapacityVolume };
  });
  return ensureHealth({
    ...saved,
    stage: {
      ...saved.stage,
      storageCatalog,
      sleepPlaybackRate: saved.stage.sleepPlaybackRate ?? fallback.sleepPlaybackRate,
    },
    economy: {
      ...saved.economy,
      storage,
    },
  });
}

export function facilityDisplayCapacity(
  balance: ResolvedTownBalance,
  kind: string,
  resourceId: string,
  role: 'input' | 'output',
): number | null {
  const facility = balance.facilities[kind];
  if (role === 'output' && facility?.outputCapacity !== undefined) {
    return facility.outputCapacity;
  }
  return facility?.displayReferenceQuantity?.[resourceId] ?? null;
}
