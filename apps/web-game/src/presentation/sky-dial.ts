export const skyDial = `<svg class="sky-dial" viewBox="0 0 100 100" aria-hidden="true">
<defs><linearGradient id="fl-sky" x2="0" y2="1"><stop stop-color="var(--sky)"/><stop offset=".68" stop-color="var(--horizon)"/></linearGradient></defs>
<rect width="100" height="100" fill="url(#fl-sky)"/>
<path class="stars" fill="#fff9d9" d="M26 24l1.7 4L32 30l-4.3 1.4L26 36l-1.6-4.6L20 30l4.4-2zM75 34l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM40 11h3v3h-3zM58 39h3v3h-3zM67 19h3v3h-3z"/>
<g class="orb">
<g class="sun-disc" fill="#fff9bd">
<circle r="13"/><path stroke="#fff9bd" stroke-width="3" stroke-linecap="round" d="M0 -21v4M0 17v4M-21 0h4M17 0h4M-15 -15l3 3M12 12l3 3M-15 15l3-3M12 -12l3-3"/>
</g>
<path class="moon-disc" fill="#fff2c4" d="M7 -15A16 16 0 1 0 15 9Q-8 12 7 -15"/>
</g>
<path fill="var(--hill)" d="M0 49Q19 40 37 58Q55 66 71 52Q86 39 100 42V73H0Z"/>
<path fill="var(--water)" d="M0 62H100V100H0Z"/>
<path d="M36 67h25m-18 6h25m-38 6h22m-12 6h20" stroke="#fff4bb" stroke-width="3" stroke-linecap="round" opacity=".72"/>
<path fill="var(--shore)" d="M0 48Q18 53 31 69H0M100 55Q86 53 72 65H100M82 60V45l-5 9h3l-6 7zM93 59V32L84 48h5L81 59zM15 62V37l-7 13h4L5 62z"/>
</svg>`;

export function dialPosition(
  minute: number,
  daylight: { start: number; end: number } | undefined,
  day: boolean,
) {
  const { start, end } = daylight ?? { start: 360, end: 1140 };
  const from = day ? start : end,
    to = day ? end : start;
  const duration = (to - from + 1440) % 1440 || 1440;
  const fraction = ((minute - from + 1440) % 1440) / duration;
  const phase = !day ? 'night' : fraction < 0.15 ? 'dawn' : fraction > 0.82 ? 'dusk' : 'day';
  return { phase, x: 16 + 68 * fraction, y: 57 - 29 * Math.sin(Math.PI * fraction) };
}
