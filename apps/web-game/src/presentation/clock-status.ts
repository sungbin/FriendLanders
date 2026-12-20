import type { GameSession } from '../application/game-session';
export function clockStatus(rate: ReturnType<GameSession['playback']>): string {
  const phase = rate.environment === 'day' ? '낮' : '밤';
  const mode = rate.automatic
    ? '수면 자동 ×' + rate.speed + ' → 기상 ×' + rate.selected
    : '×' + rate.speed;
  return [phase, ...(rate.paused ? ['일시정지'] : []), mode].join(' · ');
}
