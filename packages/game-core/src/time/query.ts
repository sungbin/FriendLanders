import type { GameState, TimeView } from './types';

export function formatClock(day: number, minuteOfDay: number): string {
  const hour = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;

  return `Day ${day} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function queryTime(state: GameState): TimeView {
  const hour = Math.floor(state.time.minuteOfDay / 60);
  const minute = state.time.minuteOfDay % 60;

  return {
    day: state.time.day,
    minuteOfDay: state.time.minuteOfDay,
    hour,
    minute,
    label: formatClock(state.time.day, state.time.minuteOfDay),
    paused: state.time.paused,
    speed: state.time.speed,
    speeds: state.stage.speeds,
  };
}
