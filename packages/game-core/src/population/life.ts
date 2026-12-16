import { absoluteGameMinute } from '../food/sources';
import type { GameState, StageDefinition } from '../time/types';
import type { Resident, ResidentSex } from '../resident/types';

export type LifeStage = 'child' | 'adult' | 'elderly';

/** Stable unit interval from a stage seed and a judgment key. */
export function populationRoll(seed: number, key: string): number {
  let hash = seed | 0;

  for (let index = 0; index < key.length; index += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 0x5bd1e995);
  }

  return (hash >>> 0) / 4_294_967_296;
}

export function validatePopulationSettings(stage: StageDefinition): void {
  if (!Number.isSafeInteger(stage.adultAtMinute) || stage.adultAtMinute < 0) {
    throw new RangeError('Adult age must be a non-negative safe integer.');
  }

  if (!Number.isSafeInteger(stage.elderlyAtMinute) || stage.elderlyAtMinute < stage.adultAtMinute) {
    throw new RangeError('Elderly age must be a safe integer at or after adulthood.');
  }

  if (!Number.isSafeInteger(stage.populationSeed)) {
    throw new RangeError('Population seed must be a safe integer.');
  }

  if (!isChance(stage.birthChancePerDay) || !isChance(stage.agingDeathChancePerDay)) {
    throw new RangeError('Population chances must be finite numbers from 0 through 1.');
  }

  if (!Number.isSafeInteger(stage.maxBirthsPerJudgment) || stage.maxBirthsPerJudgment < 1) {
    throw new RangeError('Birth cap must be a positive safe integer.');
  }
}

export function residentAge(state: GameState, resident: Resident): number {
  return nowMinute(state) - resident.bornAtMinute;
}

export function lifeStage(state: GameState, resident: Resident): LifeStage {
  const age = residentAge(state, resident);

  if (age < state.stage.adultAtMinute) {
    return 'child';
  }

  if (age < state.stage.elderlyAtMinute) {
    return 'adult';
  }

  return 'elderly';
}

export function canWork(state: GameState, residentId: string): boolean {
  const resident = state.residents.find((item) => item.id === residentId);
  return resident !== undefined && lifeStage(state, resident) !== 'child';
}

export function isHero(state: GameState, residentId: string): boolean {
  return state.acquiredHeroes.some((hero) => hero.id === residentId);
}

export function adultSexCounts(state: GameState): { males: number; females: number } {
  let males = 0;
  let females = 0;

  for (const resident of state.residents) {
    if (isHero(state, resident.id) || lifeStage(state, resident) !== 'adult') {
      continue;
    }

    if (resident.sex === 'male') {
      males += 1;
    } else {
      females += 1;
    }
  }

  return { males, females };
}

/** Chance after the adult sex ratio. Zero when either adult sex is absent. */
export function birthProbability(state: GameState): number {
  const { males, females } = adultSexCounts(state);

  if (males === 0 || females === 0) {
    return 0;
  }

  return (state.stage.birthChancePerDay * Math.min(males, females)) / Math.max(males, females);
}

export function earliestAdultFemale(state: GameState): Resident | undefined {
  return state.residents
    .filter(
      (resident) =>
        resident.sex === 'female' &&
        !isHero(state, resident.id) &&
        lifeStage(state, resident) === 'adult',
    )
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))[0];
}

export function childSex(seed: number, day: number, index: number): ResidentSex {
  return populationRoll(seed, `sex|${day}|${index}`) < 0.5 ? 'male' : 'female';
}

function nowMinute(state: GameState): number {
  return absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
}

function isChance(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}
