/** Serializable behavior fields. Functions and render objects stay out of GameState. */

export type WorkSessionPhase = 'commuting' | 'on-duty' | 'clocking-out';

export type WorkSession = {
  residentId: string;
  facilityId: string;
  phase: WorkSessionPhase;
};

/**
 * One active unit. `remainingUnits` uses the same bigint time units as the clock.
 * `appliedTransitions` records internal state changes that must not run twice.
 * Saving those fields is not implemented here.
 */
export type ActiveWorkUnit = {
  id: string;
  kind: string;
  phase: string;
  residentId: string;
  jobId: string;
  targetId: string;
  reservationIds: readonly string[];
  unitAmount: number;
  remainingUnits: bigint;
  remainingFraction: number;
  commitState: 'pending' | 'committed' | 'aborted';
  appliedTransitions: readonly string[];
};

export type BehaviorState = {
  /** Residents whose labor steps the legacy modules must skip. */
  workUnitResidentIds: readonly string[];
  sessions: readonly WorkSession[];
  activeUnits: readonly ActiveWorkUnit[];
  /** Failure fingerprints that Decision must not immediately select again. */
  blockedKeys: readonly string[];
};
