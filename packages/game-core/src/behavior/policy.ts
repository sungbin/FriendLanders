import { decide } from './decision';
import { hasActiveUnit, domainOwned } from './ownership';
import type { GameState } from '../time/types';

/** Only gates a new claim. A live unit keeps its execution rights. */
export function newLaborAllowed(state: GameState, id: string) {
  return (
    domainOwned(state, id) &&
    !hasActiveUnit(state, id) &&
    decide(state, id, false).choice === 'work'
  );
}
