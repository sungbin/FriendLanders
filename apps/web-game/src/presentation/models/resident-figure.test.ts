import { describe, expect, it } from 'vitest';

import { residentFigure } from './resident-figure';

describe('residentFigure', () => {
  it('uses the child model before adulthood and the adult model of that sex afterwards', () => {
    expect(residentFigure('child', 'male')).toBe('child');
    expect(residentFigure('child', 'female')).toBe('child');
    expect(residentFigure('adult', 'male')).toBe('man');
    expect(residentFigure('adult', 'female')).toBe('woman');
    expect(residentFigure('elderly', 'male')).toBe('man');
    expect(residentFigure('elderly', 'female')).toBe('woman');
  });
});
