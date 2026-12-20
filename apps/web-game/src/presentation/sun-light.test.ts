import { describe, expect, it } from 'vitest';

import { DEFAULT_DAYLIGHT, sunDirection, sunLightPosition, type SunDirection } from './sun-light';

const TICKS = 1_440;

function azimuthOf(direction: SunDirection): number {
  return Math.atan2(-direction.x, -direction.z);
}

function elevationOf(direction: SunDirection): number {
  return Math.asin(Math.min(1, Math.max(-1, -direction.y)));
}

describe('sunDirection', () => {
  it('sends sunrise light west, noon light north, and sunset light east', () => {
    const sunrise = sunDirection(6 * 60, TICKS, DEFAULT_DAYLIGHT);
    const noon = sunDirection(12 * 60 + 30, TICKS, DEFAULT_DAYLIGHT);
    const sunset = sunDirection(19 * 60, TICKS, DEFAULT_DAYLIGHT);

    expect(sunrise.x).toBeLessThan(-0.7);
    expect(Math.abs(sunrise.z)).toBeLessThan(0.2);
    expect(noon.z).toBeGreaterThan(0.4);
    expect(Math.abs(noon.x)).toBeLessThan(0.2);
    expect(sunset.x).toBeGreaterThan(0.7);
    expect(Math.abs(sunset.z)).toBeLessThan(0.2);
    expect(elevationOf(noon)).toBeGreaterThan(elevationOf(sunrise));
    expect(elevationOf(noon)).toBeGreaterThan(elevationOf(sunset));
    expect(azimuthOf(sunrise)).toBeCloseTo(Math.PI / 2, 5);
    expect(azimuthOf(noon)).toBeCloseTo(Math.PI, 5);
    expect(Math.abs(azimuthOf(sunset))).toBeCloseTo(Math.PI / 2, 5);
  });

  it('returns the same direction for the same minute', () => {
    expect(sunDirection(9 * 60, TICKS, DEFAULT_DAYLIGHT)).toEqual(
      sunDirection(9 * 60, TICKS, DEFAULT_DAYLIGHT),
    );
  });

  it('keeps the direction when time is paused at the same minute', () => {
    const paused = sunDirection(15 * 60, TICKS, DEFAULT_DAYLIGHT);
    const stillPaused = sunDirection(15 * 60, TICKS, DEFAULT_DAYLIGHT);

    expect(stillPaused).toEqual(paused);
  });

  it('moves sunrise and sunset when daylight is 08:00–18:00', () => {
    const shifted = { start: 8 * 60, end: 18 * 60 };
    const sunrise = sunDirection(8 * 60, TICKS, shifted);
    const sunset = sunDirection(18 * 60, TICKS, shifted);
    const defaultSunrise = sunDirection(6 * 60, TICKS, DEFAULT_DAYLIGHT);
    const morningBeforeShift = sunDirection(6 * 60, TICKS, shifted);

    expect(sunrise.x).toBeLessThan(-0.7);
    expect(sunset.x).toBeGreaterThan(0.7);
    expect(azimuthOf(sunrise)).toBeCloseTo(azimuthOf(defaultSunrise), 5);
    expect(morningBeforeShift.x).not.toBeCloseTo(defaultSunrise.x, 2);
  });

  it('keeps midnight light pointing downward', () => {
    const midnight = sunDirection(0, TICKS, DEFAULT_DAYLIGHT);

    expect(midnight.y).toBeLessThan(0);
    expect(Math.hypot(midnight.x, midnight.y, midnight.z)).toBeCloseTo(1, 5);
  });

  it('places the midnight light on the sun side of the target', () => {
    const midnight = sunDirection(0, TICKS, DEFAULT_DAYLIGHT);
    const position = sunLightPosition({ x: 4, y: 0, z: 6 }, midnight);

    expect(position.y).toBeGreaterThan(0);
    expect(position.z).toBeGreaterThan(6);
    expect(position.x).toBeCloseTo(4 - midnight.x * 40, 5);
  });
});
