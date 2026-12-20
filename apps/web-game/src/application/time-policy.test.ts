import { clockStatus } from '../presentation/clock-status';
import { expect, it } from 'vitest';
import { advancePlayback, MVP_STAGE, environmentPhase, dayPhase } from 'game-core';
import { GameSession } from './game-session';
function play(minute: number, speed = 1) {
  const s = GameSession.newPlay('policy', { ...MVP_STAGE, initialMinuteOfDay: minute });
  s.onFrame(0, true);
  if (speed !== 1) expect(s.setSpeed(0, speed).ok).toBe(true);
  return s;
}
it('restores selected speed after sleep across midnight', () => {
  const s = play(1370, 2);
  s.onFrame(1000, true);
  expect(s.query().label).toBe('Day 2 00:16');
  expect(s.playback()).toMatchObject({ selected: 2, speed: 4, automatic: true });
  s.onFrame(6000, true);
  expect(s.playback()).toMatchObject({ selected: 2, speed: 2, automatic: false });
  expect(s.query().label).toBe('Day 2 08:08');
});
it('allows pause and locks speed during auto sleep', () => {
  const s = play(0);
  s.pause(0);
  s.onFrame(2000, true);
  expect(s.query().label).toBe('Day 1 00:00');
  expect(s.setSpeed(2000, 2).ok).toBe(false);
  expect(s.playback()).toMatchObject({ paused: true, selected: 1, automatic: true });
  s.resume(2000);
  s.onFrame(3000, true);
  expect(s.query().label).toBe('Day 1 01:36');
});
it('separates environmental night from work and sleep', () => {
  expect(environmentPhase(MVP_STAGE, 360)).toBe('day');
  expect(dayPhase(MVP_STAGE, 360)).toBe('sleep');
  expect(environmentPhase(MVP_STAGE, 1139)).toBe('day');
  expect(environmentPhase(MVP_STAGE, 1140)).toBe('night');
  expect(dayPhase(MVP_STAGE, 1140)).toBe('rest');
  const s = play(1140, 2);
  expect(s.playback()).toMatchObject({ environment: 'night', automatic: false, speed: 2 });
});
it('offers only product rates in MVP', () => {
  expect(MVP_STAGE.speeds).toEqual([1, 2, 4]);
  const s = play(600);
  for (const rate of [1, 2, 3, 4, 8])
    expect(s.setSpeed(0, rate).ok).toBe(rate === 1 || rate === 2 || rate === 4);
});
it('keeps visible elapsed time through more than eight sleep transitions', () => {
  const a = play(0),
    b = play(0);
  a.onFrame(221000, true);
  for (let i = 1; i <= 221; i++) b.onFrame(i * 1000, true);
  expect(a.query().label).toBe(b.query().label);
  expect(a.query().label).toBe('Day 6 08:09');
  expect(a.readState().time.day).toBeGreaterThan(5);
  expect(a.playback()).toEqual(b.playback());
});

it('emits configured shift events and a single midnight', () => {
  const session = GameSession.newPlay('shift', {
    ...MVP_STAGE,
    initialMinuteOfDay: 450,
    workStartMinute: 540,
    workEndMinute: 960,
  });
  const result = advancePlayback(session.readState(), 39000);
  expect(result.ok).toBe(true);
  expect(result.boundaries.map((b) => [b.kind, b.minuteOfDay])).toEqual([
    ['work-start', 540],
    ['work-end', 960],
    ['23:00', 1380],
    ['00:00', 0],
  ]);
});
it('shows the selected rate and the automatic rate together', () => {
  const s = play(1370, 2);
  s.onFrame(500, true);
  expect(clockStatus(s.playback())).toBe('밤 · 수면 자동 ×4 → 기상 ×2');
  s.pause(500);
  expect(clockStatus(s.playback())).toContain('일시정지');
  s.resume(500);
  s.onFrame(6000, true);
  expect(clockStatus(s.playback())).toBe('낮 · ×2');
});
