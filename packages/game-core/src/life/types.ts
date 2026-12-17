import type { GridCoord } from '../world/types';

/** What the resident is doing besides a labor or meal task. */
export type LifeKind = 'none' | 'wander' | 'return' | 'indoor-sleep' | 'outdoor-sleep';

export type ResidentLife = {
  residentId: string;
  kind: LifeKind;
  /** Absolute game minute when a wander wait ends. Null while walking. */
  waitUntil: number | null;
  /** Calendar day of the early-return roll. */
  choiceDay: number | null;
  earlyHome: boolean;
  /** Approach cell captured when indoor sleep starts. */
  sleepCell: GridCoord | null;
};

export type LifeState = {
  residents: readonly ResidentLife[];
};

export type LifeActivity =
  'indoor-sleep' | 'outdoor-sleep' | 'returning' | 'wandering' | 'working' | 'eating' | 'idle';

/** What the renderer should do. A missing sleep clip stays provisional. */
export type LifePose = 'hidden' | 'walk' | 'idle' | 'outdoor-sleep';
