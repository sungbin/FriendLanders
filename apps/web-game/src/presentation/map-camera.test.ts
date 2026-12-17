import { describe, expect, it } from 'vitest';

import {
  betaFromDepression,
  DEFAULT_ALPHA,
  DEFAULT_BETA,
  DEFAULT_VIEW_HEIGHT,
  depressionFromBeta,
  magnificationFor,
  cameraPanStep,
  orbitDrag,
  nearestAngle,
  nextAxisAlpha,
  ORIGINAL_BETA,
  ORIGINAL_RADIUS,
  ORIGINAL_VIEW_HEIGHT,
  orthoBounds,
  overviewPose,
  radiusForViewHeight,
  verticalViewHeight,
  villagePose,
} from './map-camera';

describe('map camera framing', () => {
  it('opens on an axis-aligned view at the checked pitch and zoom', () => {
    expect(verticalViewHeight(ORIGINAL_RADIUS)).toBeCloseTo(ORIGINAL_VIEW_HEIGHT);
    expect(radiusForViewHeight(ORIGINAL_VIEW_HEIGHT)).toBeCloseTo(ORIGINAL_RADIUS);
    expect(betaFromDepression(30)).toBeCloseTo(ORIGINAL_BETA);

    const village = villagePose(10.543, 7.481);
    expect(village.projection).toBe('orthographic');
    expect(village.alpha).toBe(DEFAULT_ALPHA);
    expect(village.alpha).toBeCloseTo(-Math.PI / 2);
    expect(village.beta).toBe(DEFAULT_BETA);
    expect(depressionFromBeta(village.beta)).toBeCloseTo(41, 1);
    expect(village.viewHeight).toBe(DEFAULT_VIEW_HEIGHT);
    expect(radiusForViewHeight(village.viewHeight)).toBeCloseTo(17.391, 2);
    expect(magnificationFor(village.viewHeight)).toBeCloseTo(1.61, 2);
    expect(village.targetX).toBe(10.543);
    expect(overviewPose(8, 6).alpha).toBe(DEFAULT_ALPHA);
    expect(overviewPose(8, 6).viewHeight).toBeGreaterThan(village.viewHeight);
  });

  it('lands each quarter turn on a grid axis and returns after four presses', () => {
    let alpha = DEFAULT_ALPHA;

    alpha = nextAxisAlpha(alpha, -1);
    expect(alpha).toBeCloseTo(Math.PI);
    alpha = nextAxisAlpha(alpha, -1);
    expect(alpha).toBeCloseTo(Math.PI / 2);
    alpha = nextAxisAlpha(alpha, -1);
    expect(alpha).toBeCloseTo(0);
    alpha = nextAxisAlpha(alpha, -1);
    expect(alpha).toBe(DEFAULT_ALPHA);
    expect(nextAxisAlpha(DEFAULT_ALPHA, 1)).toBe(0);
  });

  it('sizes the orthographic width from the viewport aspect', () => {
    const wide = orthoBounds(16, 2);
    const tall = orthoBounds(16, 0.5);

    expect(wide.top).toBe(8);
    expect(wide.right).toBe(16);
    expect(wide.left).toBe(-wide.right);
    expect(tall.right / tall.top).toBeCloseTo(0.5);
    expect(wide.top).toBe(tall.top);
  });

  it('turns and tilts together when a right drag moves on both axes', () => {
    const lower = betaFromDepression(80);
    const upper = betaFromDepression(20);
    const up = orbitDrag(DEFAULT_ALPHA, DEFAULT_BETA, 0, -40, lower, upper);
    expect(up.alpha).toBe(DEFAULT_ALPHA);
    expect(up.beta).toBeLessThan(DEFAULT_BETA);

    const right = orbitDrag(DEFAULT_ALPHA, DEFAULT_BETA, 40, 0, lower, upper);
    expect(right.alpha).toBeGreaterThan(DEFAULT_ALPHA);
    expect(right.beta).toBe(DEFAULT_BETA);

    const diagonal = orbitDrag(DEFAULT_ALPHA, DEFAULT_BETA, 40, -40, lower, upper);
    expect(diagonal.alpha).toBeCloseTo(right.alpha);
    expect(diagonal.beta).toBeCloseTo(up.beta);
    expect(orbitDrag(0, lower, 0, -80, lower, upper).beta).toBe(lower);
    expect(orbitDrag(0, upper, 0, 80, lower, upper).beta).toBe(upper);
  });

  it('pans WASD with the screen and keeps one speed on a diagonal', () => {
    const second = cameraPanStep(-Math.PI / 2, 10, 1, {
      forward: true,
      back: false,
      left: false,
      right: false,
    });
    expect(second.x).toBeCloseTo(0);
    expect(second.z).toBeCloseTo(5);

    const right = cameraPanStep(-Math.PI / 2, 10, 1, {
      forward: false,
      back: false,
      left: false,
      right: true,
    });
    expect(right.x).toBeCloseTo(5);
    expect(right.z).toBeCloseTo(0);

    const diagonal = cameraPanStep(-Math.PI / 2, 10, 1, {
      forward: true,
      back: false,
      left: false,
      right: true,
    });
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(5);

    const turned = cameraPanStep(Math.PI, 10, 1, {
      forward: true,
      back: false,
      left: false,
      right: false,
    });
    expect(turned.x).toBeCloseTo(5);
    expect(turned.z).toBeCloseTo(0);
    expect(
      cameraPanStep(-Math.PI / 2, 10, 1, {
        forward: true,
        back: true,
        left: true,
        right: true,
      }),
    ).toEqual({ x: 0, z: 0 });
  });

  it('turns toward the equivalent heading without an extra full spin', () => {
    expect(nearestAngle(-Math.PI / 4, -Math.PI / 4 - Math.PI * 2)).toBeCloseTo(-Math.PI / 4);
    expect(nearestAngle(0, Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2);
  });
});
