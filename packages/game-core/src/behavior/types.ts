import type { GameState } from '../time/types';

/** A job offer. Reading one must not change inventory, reservations, or outputs. */
export type WorkCandidate = {
  kind: string;
  jobId: string;
  targetId: string;
  priority: number;
  reachable: boolean;
};

export type WorkProvider = {
  id: string;
  candidates: (state: GameState, residentId: string) => readonly WorkCandidate[];
};

export type LifeChoice =
  'invalid' | 'sleep-hold' | 'night-return' | 'meal' | 'clock-out' | 'commute' | 'work' | 'wander';

export type LifeDecision = {
  choice: LifeChoice;
  candidate: WorkCandidate | null;
};
