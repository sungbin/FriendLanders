export type GrowthClock = {
  progress: number;
  remainingGameMinutes: number;
  mature: boolean;
};

/**
 * Elapsed and duration are game minutes.
 * The function does not read a clock, a plot, or a tree.
 */
export function growthClock(elapsedGameMinutes: number, durationGameMinutes: number): GrowthClock {
  if (elapsedGameMinutes >= durationGameMinutes) {
    return { progress: 1, remainingGameMinutes: 0, mature: true };
  }

  return {
    progress: Math.max(0, Math.min(1, elapsedGameMinutes / durationGameMinutes)),
    remainingGameMinutes: Math.max(0, durationGameMinutes - elapsedGameMinutes),
    mature: false,
  };
}
