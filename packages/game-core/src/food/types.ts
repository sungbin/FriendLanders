import type { GridCoord } from '../world/types';

/** One edible resource. Satiety minutes are a provisional balance value, not a product rule. */
export type FoodDefinition = {
  resourceId: string;
  satietyGameMinutes: number;
};

export type FoodSourceKind = 'storage' | 'output' | 'tree';

/** A walk to one facility and one resource. Not a labor assignment or a carry. */
export type MealTask = {
  residentId: string;
  facilityId: string;
  source: FoodSourceKind;
  resourceId: string;
  slotId: string | null;
  approach: GridCoord;
};

/**
 * Hunger and the last real intake are separate clocks.
 * `supplyMark` delays repeated searches until supply grows or the configured retry interval elapses.
 * That skip is provisional, not a product rule.
 */
export type ResidentFoodState = {
  residentId: string;
  hungryAt: number;
  lastMealAt: number;
  supplyMark: number | null;
  lastSearchAt?: number;
};

/** A former resident. Carried goods stay on their logistics records. */
export type DeceasedResident = {
  residentId: string;
  cell: GridCoord;
  cause: 'starvation' | 'aging';
};

export type InitialFoodState = {
  residentId: string;
  hungryAt: number;
  lastMealAt: number;
};

export type InitialOutputStock = {
  facilityId: string;
  resourceId: string;
  quantity: number;
};

export type FoodState = {
  residents: readonly ResidentFoodState[];
  tasks: readonly MealTask[];
  deceased: readonly DeceasedResident[];
};

export function emptyFoodState(): FoodState {
  return { residents: [], tasks: [], deceased: [] };
}
