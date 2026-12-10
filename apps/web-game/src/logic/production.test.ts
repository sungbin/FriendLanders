import { describe, expect, it } from 'vitest';
import { calculateProduction } from './production';

describe('calculateProduction', () => {
  it('calculates total production', () => {
    expect(calculateProduction(4, 5)).toBe(20);
  });

  it('returns zero when there are no workers', () => {
    expect(calculateProduction(0, 5)).toBe(0);
  });

  it('returns zero when production rate is zero', () => {
    expect(calculateProduction(4, 0)).toBe(0);
  });

  it('rejects negative worker counts', () => {
    expect(() => calculateProduction(-1, 5)).toThrow(RangeError);
  });

  it('rejects negative production rates', () => {
    expect(() => calculateProduction(4, -5)).toThrow(RangeError);
  });
});
