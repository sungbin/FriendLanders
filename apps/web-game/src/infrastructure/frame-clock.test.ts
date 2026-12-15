import { describe, expect, it } from 'vitest';

import { nextClockSample } from './frame-clock';

describe('nextClockSample (SR-01-001, SIM-V06)', () => {
  it('keeps a visible gap even when it is longer than one second', () => {
    const started = nextClockSample(null, 0, true);
    const stalled = nextClockSample(started.baselineMs, 5_000, true);

    expect(stalled.deltaMs).toBe(5_000);
    expect(stalled.baselineMs).toBe(5_000);
  });

  it('drops hidden time by resetting the baseline', () => {
    const hidden = nextClockSample(1_000, 50_000, false);
    const returned = nextClockSample(hidden.baselineMs, 50_100, true);
    const next = nextClockSample(returned.baselineMs, 50_200, true);

    expect(hidden).toEqual({ baselineMs: null, deltaMs: null });
    expect(returned.deltaMs).toBeNull();
    expect(next.deltaMs).toBe(100);
  });

  it('does not apply a non-finite or negative sample', () => {
    expect(nextClockSample(1_000, Number.NaN, true)).toEqual({ baselineMs: 1_000, deltaMs: null });
    expect(nextClockSample(1_000, Number.POSITIVE_INFINITY, true)).toEqual({
      baselineMs: 1_000,
      deltaMs: null,
    });

    const backwards = nextClockSample(1_000, 900, true);

    expect(backwards.deltaMs).toBeNull();
    expect(backwards.baselineMs).toBe(900);
  });
});
