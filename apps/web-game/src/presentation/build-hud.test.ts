import { describe, expect, it } from 'vitest';

import { facingName } from './build-hud';

describe('facility facing label', () => {
  it('names the clockwise door direction from south', () => {
    expect(facingName(0)).toBe('south');
    expect(facingName(90)).toBe('west');
    expect(facingName(180)).toBe('north');
    expect(facingName(270)).toBe('east');
  });
});
