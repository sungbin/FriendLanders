import { describe, expect, it } from 'vitest';

import { GameSession } from './game-session';

describe('GameSession clock control (SR-01-001, SR-01-002, SR-01-003, SIM-V02, SIM-V06)', () => {
  it('advances only after a visible baseline and keeps long visible gaps', () => {
    const session = GameSession.newPlay('play-1');

    session.onFrame(0, true);
    expect(session.query().label).toBe('Day 1 00:00');

    session.onFrame(1_000, true);
    expect(session.query().label).toBe('Day 1 00:24');

    session.onFrame(6_000, true);
    expect(session.query().label).toBe('Day 1 02:24');
  });

  it('does not catch up hidden time or change a user pause when the tab is hidden', () => {
    const running = GameSession.newPlay('play-1');
    running.onFrame(0, true);
    running.onFrame(1_000, true);
    running.onFrame(40_000, false);
    running.onFrame(40_100, true);
    running.onFrame(41_100, true);

    expect(running.query().paused).toBe(false);
    expect(running.query().label).toBe('Day 1 00:48');

    const paused = GameSession.newPlay('play-1');
    paused.onFrame(0, true);
    paused.pause(0);
    paused.onFrame(10_000, false);
    paused.onFrame(10_500, true);
    paused.onFrame(11_500, true);

    expect(paused.query().paused).toBe(true);
    expect(paused.query().label).toBe('Day 1 00:00');
  });

  it('applies time before pause and speed changes, then uses the new control', () => {
    const session = GameSession.newPlay('play-1');
    session.onFrame(0, true);
    session.pause(1_000);

    expect(session.query().label).toBe('Day 1 00:24');
    expect(session.query().paused).toBe(true);

    session.onFrame(5_000, true);
    expect(session.query().label).toBe('Day 1 00:24');

    session.resume(9_000);
    session.onFrame(10_000, true);
    expect(session.query().label).toBe('Day 1 00:48');

    const sped = GameSession.newPlay('play-1');
    sped.onFrame(0, true);
    const changed = sped.setSpeed(1_000, 2);

    expect(changed.ok).toBe(true);
    expect(sped.query().speed).toBe(2);
    expect(sped.query().label).toBe('Day 1 00:24');

    sped.onFrame(2_000, true);
    expect(sped.query().label).toBe('Day 1 01:12');
  });

  it('rejects an unsupported speed after flushing elapsed time at the old speed', () => {
    const session = GameSession.newPlay('play-1');
    session.onFrame(0, true);
    const rejected = session.setSpeed(1_000, 3);

    expect(rejected).toMatchObject({ ok: false, reason: 'unsupported-speed' });
    expect(session.query().speed).toBe(1);
    expect(session.query().label).toBe('Day 1 00:24');
  });

  it('ignores a non-finite frame time', () => {
    const session = GameSession.newPlay('play-1');
    session.onFrame(0, true);
    session.onFrame(1_000, true);
    session.onFrame(Number.NaN, true);

    expect(session.query().label).toBe('Day 1 00:24');

    session.onFrame(2_000, true);
    expect(session.query().label).toBe('Day 1 00:48');
  });
});
