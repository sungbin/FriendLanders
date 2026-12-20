import { DEFAULT_DAYLIGHT, type SunDaylight } from './sun-light';

// Fade relative to each stage's sunrise and sunset, including across midnight.
export function lightCycle(
  minute: number,
  daylight: SunDaylight = DEFAULT_DAYLIGHT,
  period = 1440,
) {
  const wrap = (t: number) => ((t % period) + period) % period;
  const length = wrap(daylight.end - daylight.start);
  if (!length) return { dawn: 0, dusk: 0, night: 0 };
  const t = wrap(minute - daylight.start);
  const day = t < length;
  const elapsed = day ? t : t - length;
  const span = day ? length : period - length;
  const smooth = (x: number) => {
    const v = Math.max(0, Math.min(1, x));
    return v * v * (3 - 2 * v);
  };
  const rise = 1 - smooth(elapsed / Math.min(span / 2, day ? 120 : 105));
  const fall = 1 - smooth((span - elapsed) / Math.min(span / 2, day ? 165 : 100));
  return { dawn: day ? rise : fall, dusk: day ? fall : rise, night: day ? 0 : 1 - rise - fall };
}
