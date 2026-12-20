/** Default daylight matches `environmentPhase` when a stage omits the window. */
export const DEFAULT_DAYLIGHT = Object.freeze({ start: 360, end: 1140 });

/** Keep the sun above the horizon so shadows never vanish or light from below. */
export const MIN_SUN_ELEVATION = (12 * Math.PI) / 180;
export const NOON_SUN_ELEVATION = (62 * Math.PI) / 180;

const DEFAULT_TICKS_PER_DAY = 1_440;
const SUN_HEIGHT = 20;

export type SunDaylight = Readonly<{ start: number; end: number }>;

export type SunDirection = Readonly<{ x: number; y: number; z: number }>;

/**
 * Light travel direction for Babylon's `DirectionalLight`.
 * Grid +x is east, +z is north, +y is up. Sunrise light goes west and down.
 */
export function sunDirection(
  minuteOfDay: number,
  ticksPerDay: number,
  daylight: SunDaylight = DEFAULT_DAYLIGHT,
): SunDirection {
  const dayTicks =
    Number.isFinite(ticksPerDay) && ticksPerDay > 0 ? ticksPerDay : DEFAULT_TICKS_PER_DAY;
  const minute = wrapMinute(minuteOfDay, dayTicks);
  const window = resolveDaylight(daylight, dayTicks);
  const { azimuth, elevation } = solarPose(minute, dayTicks, window);
  const horizontal = Math.cos(elevation);
  const sunX = horizontal * Math.sin(azimuth);
  const sunY = Math.sin(elevation);
  const sunZ = horizontal * Math.cos(azimuth);
  const length = Math.hypot(sunX, sunY, sunZ) || 1;

  return {
    x: -sunX / length,
    y: -sunY / length,
    z: -sunZ / length,
  };
}

/** Place the directional light above the camera target for shadow extents. */
export function sunPositionAbove(target: Readonly<{ x: number; y: number; z: number }>): {
  x: number;
  y: number;
  z: number;
} {
  return { x: target.x, y: target.y + SUN_HEIGHT, z: target.z };
}

function wrapMinute(minuteOfDay: number, ticksPerDay: number): number {
  if (!Number.isFinite(minuteOfDay)) {
    return 0;
  }

  const wrapped = minuteOfDay % ticksPerDay;
  return wrapped < 0 ? wrapped + ticksPerDay : wrapped;
}

function resolveDaylight(
  daylight: SunDaylight,
  ticksPerDay: number,
): { start: number; end: number } {
  const start = daylight.start;
  const end = daylight.end;

  if (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= 0 &&
    end <= ticksPerDay &&
    start < end
  ) {
    return { start, end };
  }

  return { start: DEFAULT_DAYLIGHT.start, end: DEFAULT_DAYLIGHT.end };
}

function solarPose(
  minute: number,
  ticksPerDay: number,
  daylight: { start: number; end: number },
): { azimuth: number; elevation: number } {
  const dayLength = daylight.end - daylight.start;

  if (minute >= daylight.start && minute < daylight.end) {
    const t = (minute - daylight.start) / dayLength;
    return {
      azimuth: Math.PI / 2 + t * Math.PI,
      elevation:
        MIN_SUN_ELEVATION + (NOON_SUN_ELEVATION - MIN_SUN_ELEVATION) * Math.sin(Math.PI * t),
    };
  }

  const nightLength = ticksPerDay - dayLength;
  const nightElapsed =
    minute >= daylight.end ? minute - daylight.end : minute + ticksPerDay - daylight.end;
  const t = nightLength > 0 ? nightElapsed / nightLength : 0;

  return {
    azimuth: (3 * Math.PI) / 2 + t * Math.PI,
    elevation: MIN_SUN_ELEVATION,
  };
}
