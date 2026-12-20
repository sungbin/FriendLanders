import { it, expect } from 'vitest';
import { dayPhase, facilityPhase, residentPhase, advance } from 'game-core';
import { resolveScenario } from './harness/gate';
import { opening, replay, verify } from './eleven-plan';

it('holds input over two nights and releases exactly two batches on day three', () => {
  const { frames, checks } = replay('space', true);
  expect(checks.filter((c) => !c.pass)).toEqual([]);
  expect(frames.at(-1)).toMatchObject({
    day: 3,
    minute: 1095,
    commits: 2,
    stored: 4,
    carry: 0,
    reserved: 0,
  });
  expect(frames.filter((f) => f.events.some((e) => e.kind === 'commit')).map((f) => f.day)).toEqual(
    [3, 3],
  );
  frames.find((f) => f.day === 2 && f.minute === 0)!.input = 0;
  expect(verify('space', frames).find((c) => c.label.includes('두 밤'))?.pass).toBe(false);
}, 15000);
it('registers village 11 only for development', () => {
  expect(resolveScenario('?scenario=SCENE-011', true).kind).toBe('scene');
  expect(resolveScenario('?scenario=SCENE-011', false).kind).toBe('play');
});
it('uses the mill shift for both the facility and assigned resident, independently of stage hours', () => {
  const initial = opening('relief');
  for (const [minute, phase] of [
    [480, 'rest'],
    [539, 'rest'],
    [540, 'work'],
    [1019, 'work'],
    [1020, 'rest'],
  ] as const) {
    const s = advance(initial, ((minute - 465) * 1000) / 24 + 0.01).state;
    expect(s.time.minuteOfDay).toBe(minute);
    expect(facilityPhase(s, 'mill-1')).toBe(phase);
    expect(residentPhase(s, 'A')).toBe(phase);
    expect(residentPhase(s, 'B')).toBe(dayPhase(s.stage, minute));
    if (minute === 480) expect(residentPhase(s, 'B')).toBe('work');
  }
});
it('shows both door visits and sends only the fourth and fifth planks outside', () => {
  const { frames, checks } = replay('route');
  expect(checks.filter((c) => !c.pass)).toEqual([]);
  const phases = frames.map((f) => f.people[0]!.phase);
  expect(phases.filter((v, i) => v !== phases[i - 1])).toEqual([
    '대기',
    '출근 중',
    '환복 중',
    '근무',
    '퇴근 중',
    '대기',
  ]);
  const events = frames.flatMap((f) => f.events);
  expect(events.filter((e) => e.kind === 'commit').map((e) => e.buffer)).toEqual([1, 2, 3, 3, 3]);
  expect(events.filter((e) => e.kind === 'deposit').map((e) => e.destination)).toEqual([
    'mill-2',
    'storage-1',
  ]);
  expect(frames.at(-1)).toMatchObject({
    minute: 1095,
    local: 3,
    spare: 3,
    stored: 1,
    plankTotal: 7,
    woodTotal: 0,
  });
  const bad = frames.map((f) => (f.carry ? { ...f, plankTotal: f.plankTotal + 1 } : f));
  expect(verify('route', bad).at(-1)?.pass).toBe(false);
});
it('opens a single two-unit destination and completes each delivery before the next batch', () => {
  const { frames, checks } = replay('space');
  expect(checks.filter((c) => !c.pass)).toEqual([]);
  const release = frames.findIndex((f) => f.used === 1);
  expect(frames[release - 1]).toMatchObject({
    minute: 720,
    input: 1,
    free: 1,
    reserved: 0,
    commits: 0,
  });
  expect(frames[release]).toMatchObject({ free: 2, stored: 0 });
  expect(frames.flatMap((f) => f.events.map((e) => e.kind))).toEqual(
    Array(2)
      .fill(['reserved', 'reserved', 'start', 'commit', 'pickup', 'deposit', 'pickup', 'deposit'])
      .flat(),
  );
  expect(
    frames.filter((f) => f.events.some((e) => e.kind === 'deposit')).map((f) => f.reserved),
  ).toEqual([1, 0, 1, 0]);
});
it('keeps the exact two reservations and work while B commutes', () => {
  const { frames, checks } = replay('relief');
  expect(checks.filter((c) => !c.pass)).toEqual([]);
  const index = frames.findIndex((f) => f.action === '교체');
  const before = frames[index - 1]!;
  expect(before.worker).toBe('A');
  expect(before.progress).toBeGreaterThan(0);
  expect(frames[index]).toMatchObject({
    worker: 'B',
    input: 1,
    remaining: before.remaining,
    held: before.held,
  });
  expect(
    frames.filter((f) => f.events.some((e) => e.kind === 'pickup')).map((f) => f.people[1]?.load),
  ).toEqual(['plank', 'plank']);
  const bad = frames.map((f, i) => (i === index ? { ...f, held: ['wrong', 'ids'] } : f));
  expect(verify('relief', bad).some((c) => !c.pass)).toBe(true);
});
it('recovers the input before a builder actually removes the mill', () => {
  const { frames, checks } = replay('remove');
  expect(checks.filter((c) => !c.pass)).toEqual([]);
  const request = frames.findIndex((f) => f.action === '철거 요청');
  expect(frames[request]!.people[0]?.phase).toBe('대기');
  expect(frames[request]!.buildings.some((b) => b.id === 'mill-1')).toBe(true);
  expect(frames.slice(request).some((f) => f.demolition === 'C')).toBe(true);
  expect(frames.at(-1)).toMatchObject({ woodTotal: 1, commits: 0, reserved: 0, plankTotal: 0 });
  expect(frames.at(-1)!.buildings.map((b) => b.id)).toEqual(['mill-2', 'storage-1', 'builders']);
});

it('keeps the same noon shortage until closing when no stock is consumed', () => {
  const base = replay('space').frames;
  const { frames, checks } = replay('blocked');
  expect(checks.filter((c) => !c.pass)).toEqual([]);
  const index = base.findIndex((f) => f.used);
  expect(frames[index - 1]).toEqual(base[index - 1]);
  expect(frames.at(-1)).toMatchObject({
    minute: 1095,
    woodTotal: 2,
    input: 1,
    stored: 1,
    free: 1,
    reserved: 0,
    commits: 0,
  });
  expect(verify('blocked', base).some((c) => !c.pass)).toBe(true);
});
it('keeps the actual unfinished batch when B cannot take over', () => {
  const { frames, checks } = replay('vacant');
  expect(checks.filter((c) => !c.pass)).toEqual([]);
  const before = frames.find((f) => f.action === '교체 직전')!;
  expect(before.held).toHaveLength(2);
  expect(frames.at(-1)).toMatchObject({
    worker: undefined,
    minute: 1095,
    progress: 60,
    held: before.held,
    remaining: before.remaining,
    input: 1,
    commits: 0,
  });
  expect(verify('vacant', replay('relief').frames).some((c) => !c.pass)).toBe(true);
});
it('rejects a deposit under the wrong haul even when quantities still balance', () => {
  const { frames } = replay('route');
  const event = frames.flatMap((f) => f.events).find((e) => e.kind === 'deposit')!;
  event.haulTaskId = 'unrelated';
  expect(verify('route', frames).find((c) => c.label.includes('운반·입고'))?.pass).toBe(false);
});
it('traces the recovered log back to storage after cancellation', () => {
  const { frames } = replay('remove');
  const trip = frames.find(
    (f) => f.carry && f.people.some((p) => p.load === 'wood') && f.minute > 650,
  );
  expect(trip).toMatchObject({ wood: 0, woodTotal: 1, carry: 1, recovered: 0 });
  expect(frames.at(-1)).toMatchObject({ wood: 1, recovered: 0, carry: 0 });
});
