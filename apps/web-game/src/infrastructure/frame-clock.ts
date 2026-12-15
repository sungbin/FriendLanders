export type ClockSample = {
  baselineMs: number | null;
  deltaMs: number | null;
};

export function nextClockSample(
  baselineMs: number | null,
  nowMs: number,
  visible: boolean,
): ClockSample {
  if (!visible) {
    return { baselineMs: null, deltaMs: null };
  }

  if (!Number.isFinite(nowMs)) {
    return { baselineMs, deltaMs: null };
  }

  if (baselineMs === null) {
    return { baselineMs: nowMs, deltaMs: null };
  }

  const deltaMs = nowMs - baselineMs;

  if (!Number.isFinite(deltaMs) || deltaMs < 0) {
    return { baselineMs: nowMs, deltaMs: null };
  }

  return { baselineMs: nowMs, deltaMs };
}
