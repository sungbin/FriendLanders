import { describe, it, expect } from 'vitest';
import { lightCycle } from './light-cycle';
describe('town light', () => {
  it('follows the stage clock and holds noon and midnight', () => {
    expect(lightCycle(720)).toEqual({ dawn: 0, dusk: 0, night: 0 });
    expect(lightCycle(1140).dusk).toBe(1);
    expect(lightCycle(0).night).toBe(1);
    expect(lightCycle(360).dawn).toBe(1);
    expect(lightCycle(1200, { start: 420, end: 1200 }).dusk).toBe(1);
    expect(lightCycle(90, { start: 1200, end: 90 }).dusk).toBe(1);
  });
  it('keeps blends continuous, normalized and periodic', () => {
    let largest = 0;
    for (let t = 0; t < 1440; t++) {
      const a = lightCycle(t),
        b = lightCycle(t + 1);
      for (const key of ['dawn', 'dusk', 'night'] as const)
        largest = Math.max(largest, Math.abs(a[key] - b[key]));
      if (a.dawn + a.dusk + a.night > 1.000001) throw Error('invalid blend');
    }
    expect(largest).toBeLessThan(0.016);
    expect(lightCycle(1440)).toEqual(lightCycle(0));
  });
});
