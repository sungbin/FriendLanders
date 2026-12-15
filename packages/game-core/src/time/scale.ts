/**
 * Thirds of a nanosecond. One game minute is 125/3 ms, so this scale keeps a tick as an integer.
 * Integer milliseconds therefore convert without being truncated per frame.
 */
export const UNITS_PER_MILLISECOND = 3_000_000n;

export function unitsPerTick(realSecondsPerDay: number, ticksPerDay: number): bigint {
  if (!Number.isInteger(realSecondsPerDay) || realSecondsPerDay <= 0) {
    throw new RangeError('realSecondsPerDay must be a positive integer.');
  }

  if (!Number.isInteger(ticksPerDay) || ticksPerDay <= 0) {
    throw new RangeError('ticksPerDay must be a positive integer.');
  }

  const unitsPerDay = BigInt(realSecondsPerDay) * 1000n * UNITS_PER_MILLISECOND;
  const ticks = BigInt(ticksPerDay);

  if (unitsPerDay % ticks !== 0n) {
    throw new RangeError('Tick length cannot be represented exactly.');
  }

  return unitsPerDay / ticks;
}

export function gameMillisecondsToUnits(
  gameMs: number,
): { units: bigint; fraction: number } | null {
  if (!Number.isFinite(gameMs) || gameMs < 0) {
    return null;
  }

  const wholeMs = Math.floor(gameMs);

  if (!Number.isSafeInteger(wholeMs)) {
    return null;
  }

  const fractionalScaled = (gameMs - wholeMs) * Number(UNITS_PER_MILLISECOND);

  if (!Number.isFinite(fractionalScaled) || fractionalScaled < 0) {
    return null;
  }

  const fractionalWhole = Math.floor(fractionalScaled);

  return {
    units: BigInt(wholeMs) * UNITS_PER_MILLISECOND + BigInt(fractionalWhole),
    fraction: fractionalScaled - fractionalWhole,
  };
}

export function addUnits(
  units: bigint,
  fraction: number,
  addedUnits: bigint,
  addedFraction: number,
): { units: bigint; fraction: number } {
  let nextUnits = units + addedUnits;
  let nextFraction = fraction + addedFraction;

  if (nextFraction >= 1) {
    const whole = Math.floor(nextFraction);
    nextUnits += BigInt(whole);
    nextFraction -= whole;
  }

  if (nextFraction < 0) {
    nextFraction = 0;
  }

  return { units: nextUnits, fraction: nextFraction };
}
