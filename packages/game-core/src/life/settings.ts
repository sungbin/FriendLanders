import type { StageDefinition } from '../time/types';

/** Provisional defaults. Not a product balance. */
export const LIFE_DEFAULTS = {
  earlyReturnPermille: 400,
  wanderRadius: 4,
  wanderWaitMinutes: 12,
  foodResearchMinutes: 30,
} as const;

export type LifeSettings = {
  seed: number;
  earlyReturnPermille: number;
  wanderRadius: number;
  wanderWaitMinutes: number;
  foodResearchMinutes: number;
};

export function lifeSettings(stage: StageDefinition): LifeSettings {
  return {
    seed: stage.lifeSeed ?? stage.populationSeed,
    earlyReturnPermille: clampPermille(
      stage.lifeEarlyReturnPermille ?? LIFE_DEFAULTS.earlyReturnPermille,
    ),
    wanderRadius: nonNegative(stage.lifeWanderRadius, LIFE_DEFAULTS.wanderRadius),
    wanderWaitMinutes: nonNegative(stage.lifeWanderWaitMinutes, LIFE_DEFAULTS.wanderWaitMinutes),
    foodResearchMinutes: nonNegative(
      stage.lifeFoodResearchMinutes,
      LIFE_DEFAULTS.foodResearchMinutes,
    ),
  };
}

/** Same seed, resident, day, and salt always return the same value. */
export function lifeRoll(seed: number, residentId: string, day: number, salt: number): number {
  let hash = (seed ^ day ^ salt) | 0;

  for (let index = 0; index < residentId.length; index += 1) {
    hash = Math.imul(hash ^ residentId.charCodeAt(index), 0x5bd1e995);
  }

  return hash >>> 0;
}

function clampPermille(value: number): number {
  if (!Number.isSafeInteger(value)) {
    return LIFE_DEFAULTS.earlyReturnPermille;
  }

  return Math.min(1000, Math.max(0, value));
}

function nonNegative(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isSafeInteger(value) || value < 0) {
    return fallback;
  }

  return value;
}
