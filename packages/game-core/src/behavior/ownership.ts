import type { GameState } from '../time/types';

/** Transport and individually registered handlers own their residents exclusively. */
export function domainOwned(state: GameState, residentId: string): boolean {
  return !(state.behavior?.workUnitResidentIds ?? []).includes(residentId);
}

export function hasActiveUnit(state: GameState, id: string): boolean {
  return (
    state.behavior?.activeUnits.some((u) => u.residentId === id && u.commitState === 'pending') ??
    false
  );
}
