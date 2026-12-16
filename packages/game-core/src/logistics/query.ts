import type { GameState } from '../time/types';
import type { Carry, GatherActivity, GatherSource } from './types';

/** Quantity still sitting at natural sources. Omitted from city holdings. */
export function remainingSourceQuantity(state: GameState, resourceId: string): number {
  let total = 0;

  for (const source of state.logistics.sources) {
    if (source.resourceId === resourceId) {
      total += source.quantity;
    }
  }

  return total;
}

/** Quantity residents are carrying. Counted once in totalQuantity. */
export function carriedQuantity(state: GameState, resourceId: string): number {
  let total = 0;

  for (const carry of state.logistics.carries) {
    if (carry.resourceId === resourceId) {
      total += carry.quantity;
    }
  }

  return total;
}

export function queryGatherSources(state: GameState): readonly GatherSource[] {
  return state.logistics.sources.map((source) => ({ ...source }));
}

export function queryCarries(state: GameState): readonly Carry[] {
  return state.logistics.carries.map((carry) => ({ ...carry }));
}

export function queryGatherActivities(state: GameState): readonly GatherActivity[] {
  return state.logistics.activities.map((activity) => ({
    ...activity,
    approach: { ...activity.approach },
  }));
}
