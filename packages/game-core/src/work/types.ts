import type { WorkCandidate } from '../behavior/types';
import type { ActiveWorkUnit } from '../behavior/state';
import type { GameState } from '../time/types';

export type WorkOutcome = 'running' | 'completed' | 'blocked' | 'replan' | 'aborted';

export type WorkStep = {
  state: GameState;
  unit: ActiveWorkUnit;
  outcome: WorkOutcome;
};

/**
 * `advance` spends remaining work and may apply one internal transition.
 * `commit` is the final record after `completed`. It is not the acquire or deposit step.
 */
export type WorkHandler = {
  kind: string;
  canStart: (state: GameState, residentId: string, candidate: WorkCandidate) => boolean;
  reserve: (
    state: GameState,
    residentId: string,
    candidate: WorkCandidate,
  ) => { state: GameState; unit: ActiveWorkUnit } | null;
  advance: (
    state: GameState,
    unit: ActiveWorkUnit,
    elapsedUnits: bigint,
    elapsedFraction: number,
  ) => WorkStep;
  commit: (state: GameState, unit: ActiveWorkUnit) => GameState;
  abort: (state: GameState, unit: ActiveWorkUnit) => GameState;
};
