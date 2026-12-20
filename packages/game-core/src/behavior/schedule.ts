import { residentPhase } from '../labor/schedule';
import type { GameState } from '../time/types';

/** New labor units start only in the work phase. 17:00 and 23:00 close that gate. */
export function canStartNewUnit(state: GameState, residentId: string): boolean {
  return residentPhase(state, residentId) === 'work';
}

/**
 * I1 keeps the current unit through hunger, end of shift, and reassignment.
 * Death and a missing resident are not continuable.
 */
export function canContinueCurrentUnit(state: GameState, residentId: string): boolean {
  const resident = state.residents.find((item) => item.id === residentId);

  if (resident === undefined) {
    return false;
  }

  return !state.food.deceased.some((item) => item.residentId === residentId);
}
