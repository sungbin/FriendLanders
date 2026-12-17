/** How many authored stack tiers are visible. Stage 4 is not the same as a full store. */
export type StockStage = 0 | 1 | 2 | 3 | 4;

/**
 * 0 hides the stack. A positive quantity with no usable capacity shows the first tier.
 * Overflow keeps the real quantity; only the model is clamped to four tiers.
 */
export function stockStage(quantity: number, capacity: number | null): StockStage {
  if (!(quantity > 0)) {
    return 0;
  }

  if (capacity === null || !(capacity > 0)) {
    return 1;
  }

  const used = Math.min(quantity, capacity);
  const stage = Math.ceil((4 * used) / capacity);

  if (stage <= 1) {
    return 1;
  }

  if (stage >= 4) {
    return 4;
  }

  return stage as StockStage;
}

/** tier-01 is visible from stage 1. A later tier is visible only at that stage or higher. */
export function tierVisible(tier: 1 | 2 | 3 | 4, stage: StockStage): boolean {
  return stage > 0 && tier <= stage;
}
