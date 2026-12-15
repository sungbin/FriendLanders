import { unitsPerTick } from '../time/scale';
import type { GameState, StageDefinition } from '../time/types';

/**
 * Step cost uses the cell being entered.
 * This is a provisional implementation policy, not an approved movement rule.
 * A road on the cell being left does not shorten that step.
 */
export function assertExactStepDurations(stage: StageDefinition): void {
  baseStepUnits(stage);
  roadStepUnits(stage);
}

export function baseStepUnits(stage: StageDefinition): bigint {
  if (!Number.isInteger(stage.gameMinutesPerCell) || stage.gameMinutesPerCell <= 0) {
    throw new RangeError('gameMinutesPerCell must be a positive integer.');
  }

  return (
    BigInt(stage.gameMinutesPerCell) * unitsPerTick(stage.realSecondsPerDay, stage.ticksPerDay)
  );
}

export function roadStepUnits(stage: StageDefinition): bigint {
  const base = baseStepUnits(stage);
  const ratio = multiplierRatio(stage.roadSpeedMultiplier);
  const scaled = base * ratio.denominator;

  if (ratio.numerator <= 0n || scaled % ratio.numerator !== 0n) {
    throw new RangeError('Road step time cannot be represented exactly.');
  }

  const units = scaled / ratio.numerator;

  if (units <= 0n) {
    throw new RangeError('Road step time cannot be represented exactly.');
  }

  return units;
}

export function stepDurationUnits(state: GameState, x: number, y: number): bigint {
  const onRoad = state.construction.roads.some((road) => road.x === x && road.y === y);
  return onRoad ? roadStepUnits(state.stage) : baseStepUnits(state.stage);
}

function multiplierRatio(multiplier: number): { numerator: bigint; denominator: bigint } {
  if (!Number.isFinite(multiplier) || multiplier <= 0) {
    throw new RangeError('Road speed multiplier must be a positive finite number.');
  }

  if (Number.isInteger(multiplier)) {
    if (!Number.isSafeInteger(multiplier)) {
      throw new RangeError('Road step time cannot be represented exactly.');
    }

    return { numerator: BigInt(multiplier), denominator: 1n };
  }

  let scaled = multiplier;
  let denominator = 1n;

  for (let shift = 0; shift < 53 && !Number.isInteger(scaled); shift += 1) {
    scaled *= 2;
    denominator *= 2n;
  }

  if (!Number.isInteger(scaled) || !Number.isSafeInteger(scaled)) {
    throw new RangeError('Road step time cannot be represented exactly.');
  }

  return reduce(BigInt(scaled), denominator);
}

function reduce(
  numerator: bigint,
  denominator: bigint,
): { numerator: bigint; denominator: bigint } {
  const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left;
  let b = right < 0n ? -right : right;

  while (b !== 0n) {
    const next = a % b;
    a = b;
    b = next;
  }

  return a === 0n ? 1n : a;
}
