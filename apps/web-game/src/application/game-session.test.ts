import { MVP_STAGE } from 'game-core';
import { describe, expect, it } from 'vitest';

import { agricultureScenarioStage } from '../dev/agriculture-scenario';
import { GameSession } from './game-session';

describe('GameSession clock control (SR-01-001, SR-01-002, SR-01-003, SIM-V02, SIM-V06)', () => {
  it('advances only after a visible baseline and keeps long visible gaps', () => {
    const session = GameSession.newPlay('play-1');

    session.onFrame(0, true);
    expect(session.query().label).toBe('Day 1 00:00');

    session.onFrame(1_000, true);
    expect(session.query().label).toBe('Day 1 01:36');
    expect(session.playback()).toMatchObject({ automatic: true, speed: 4, selected: 1 });

    session.onFrame(6_000, true);
    expect(session.query().label).toBe('Day 1 08:24');
    expect(session.playback()).toMatchObject({ automatic: false, speed: 1 });
  });

  it('stops a 4x frame on 08:00 instead of running past the checkpoint', () => {
    const session = GameSession.newPlay('stop-0800', {
      ...MVP_STAGE,
      initialMinuteOfDay: 7 * 60 + 58,
    });
    session.onFrame(0, true);
    expect(session.setSpeed(0, 4).ok).toBe(false);

    const open = GameSession.newPlay('open-0800', {
      ...MVP_STAGE,
      initialMinuteOfDay: 7 * 60 + 58,
    });
    open.onFrame(0, true);
    expect(open.setSpeed(0, 4).ok).toBe(false);
    open.onFrame(1_000, true);

    const reached = session.onFrame(1_000, true, { day: 1, minuteOfDay: 8 * 60 });

    expect(reached).toBe(true);
    expect(session.readState().time.day).toBe(1);
    expect(session.readState().time.minuteOfDay).toBe(8 * 60);
    expect(open.readState().time.minuteOfDay).toBeGreaterThan(8 * 60);
  });

  it('does not catch up hidden time or change a user pause when the tab is hidden', () => {
    const running = GameSession.newPlay('play-1');
    running.onFrame(0, true);
    running.onFrame(1_000, true);
    running.onFrame(40_000, false);
    running.onFrame(40_100, true);
    running.onFrame(41_100, true);

    expect(running.query().paused).toBe(false);
    expect(running.query().label).toBe('Day 1 03:12');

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

    expect(session.query().label).toBe('Day 1 01:36');
    expect(session.query().paused).toBe(true);

    session.onFrame(5_000, true);
    expect(session.query().label).toBe('Day 1 01:36');

    session.resume(9_000);
    session.onFrame(10_000, true);
    expect(session.query().label).toBe('Day 1 03:12');

    const sped = GameSession.newPlay('play-1');
    sped.onFrame(0, true);
    const changed = sped.setSpeed(1_000, 2);

    expect(changed.ok).toBe(false);
    expect(sped.query().speed).toBe(1);
    expect(sped.query().label).toBe('Day 1 01:36');

    sped.onFrame(2_000, true);
    expect(sped.query().label).toBe('Day 1 03:12');
  });

  it('keeps the chosen speed through the night and restores it at 08:00', () => {
    const session = GameSession.newPlay('night-speed', {
      ...MVP_STAGE,
      initialMinuteOfDay: 22 * 60 + 50,
    });
    session.onFrame(0, true);
    expect(session.setSpeed(0, 2).ok).toBe(true);

    session.onFrame(300, true);
    expect(session.readState().time.minuteOfDay).toBeGreaterThanOrEqual(23 * 60);
    expect(session.query().speed).toBe(2);
    expect(session.setSpeed(300, 1).ok).toBe(false);

    const morning = GameSession.newPlay('morning-speed', {
      ...MVP_STAGE,
      initialMinuteOfDay: 7 * 60 + 50,
    });
    morning.onFrame(0, true);
    morning.replaceState({
      ...morning.readState(),
      time: { ...morning.readState().time, speed: 2 },
    });
    morning.onFrame(0, true);
    morning.onFrame(10_000, true);

    expect(morning.readState().time.minuteOfDay).toBeGreaterThanOrEqual(8 * 60);
    expect(morning.query().speed).toBe(2);
    expect(morning.setSpeed(10_000, 1).ok).toBe(true);
  });

  it('rejects an unsupported speed after flushing elapsed time at the old speed', () => {
    const session = GameSession.newPlay('play-1');
    session.onFrame(0, true);
    const rejected = session.setSpeed(1_000, 3);

    expect(rejected).toMatchObject({ ok: false, reason: 'unsupported-speed' });
    expect(session.query().speed).toBe(1);
    expect(session.query().label).toBe('Day 1 01:36');
  });

  it('places a facility while paused without advancing time', () => {
    const session = GameSession.newPlay('play-1');
    session.onFrame(0, true);
    session.pause(0);

    const request = { kind: 'simple-facility', anchor: { x: 6, y: 6 }, rotation: 0 as const };
    const preview = session.previewFacility(request);
    const placed = session.placeFacility(request);

    expect(preview.ok).toBe(true);
    expect(placed.ok).toBe(preview.ok);
    expect(session.query().paused).toBe(true);
    expect(session.query().label).toBe('Day 1 00:00');

    session.onFrame(5_000, true);
    expect(session.query().label).toBe('Day 1 00:00');

    const blockedPreview = session.previewFacility(request);
    const blocked = session.placeFacility(request);

    expect(blocked.ok).toBe(blockedPreview.ok);

    if (!blocked.ok && !blockedPreview.ok) {
      expect(blocked.reason).toBe(blockedPreview.reason);
    }

    expect(session.queryWorld().orders).toHaveLength(1);
    expect(session.queryWorld().facilities.map((facility) => facility.id)).toEqual([
      'workshop-1',
      'storage-1',
    ]);
  });

  it('does not advance time when a road placement is accepted or rejected', () => {
    const session = GameSession.newPlay('play-1');
    session.onFrame(0, true);
    const cell = { x: 6, y: 6 };
    const preview = session.previewRoad(cell);
    const placed = session.placeRoad(cell);

    expect(preview.ok).toBe(true);
    expect(placed.ok).toBe(preview.ok);
    expect(session.query().label).toBe('Day 1 00:00');

    const rejectedPreview = session.previewRoad(cell);
    const rejected = session.placeRoad(cell);

    expect(rejected.ok).toBe(false);
    expect(rejected.ok).toBe(rejectedPreview.ok);

    if (!rejected.ok && !rejectedPreview.ok) {
      expect(rejected.reason).toBe(rejectedPreview.reason);
    }

    session.onFrame(1_000, true);
    expect(session.query().label).toBe('Day 1 01:36');
  });

  it('sets a destination without advancing time and keeps moving only while the clock runs', () => {
    const session = GameSession.newPlay('play-1');
    session.onFrame(0, true);
    session.pause(0);
    const destination = session.setDestination('resident-1', { x: 6, y: 4 });

    expect(destination.ok).toBe(true);
    expect(session.query().label).toBe('Day 1 00:00');
    expect(session.queryResidents()[0]).toMatchObject({
      id: 'resident-1',
      status: 'moving',
      x: 4,
      y: 4,
    });

    session.onFrame(5_000, true);
    expect(session.queryResidents()[0]).toMatchObject({ x: 4, y: 4, status: 'moving' });

    session.resume(5_000);
    session.onFrame(5_156.25, true);
    expect(session.queryResidents()[0]).toMatchObject({ x: 5, y: 4, status: 'moving' });
    session.onFrame(5_312.5, true);
    expect(session.queryResidents()[0]).toMatchObject({ x: 6, y: 4, status: 'idle' });
  });

  it('ignores a non-finite frame time', () => {
    const session = GameSession.newPlay('play-1');
    session.onFrame(0, true);
    session.onFrame(1_000, true);
    session.onFrame(Number.NaN, true);

    expect(session.query().label).toBe('Day 1 01:36');

    session.onFrame(2_000, true);
    expect(session.query().label).toBe('Day 1 03:12');
  });

  it('reads resource totals without changing them', () => {
    const session = GameSession.newPlay('play-1');
    const before = session.queryResources();

    expect(before).toEqual([
      { id: 'wood', quantity: 24 },
      { id: 'stone', quantity: 16 },
      { id: 'food', quantity: 8 },
    ]);
    session.onFrame(0, true);
    session.onFrame(5_000, true);
    expect(session.queryResources()).toEqual(before);
  });

  it('shows a harvest load in the carry query until it is stored', () => {
    const stage = agricultureScenarioStage();
    const session = GameSession.newPlay('carry', {
      ...stage,
      residents: [{ id: 'resident-1', x: 4, y: 6 }],
      initialFood: [{ residentId: 'resident-1', hungryAt: 8 * 60, lastMealAt: 8 * 60 }],
    });
    let time = 0;
    session.onFrame(time, true);
    time = 1;
    session.pause(time);
    expect(session.registerAgriculturePlot(4, 5)).toMatchObject({ ok: true });
    expect(session.canSowAgriculture('plot-1')).toBe(true);
    expect(session.canHarvestAgriculture('plot-1')).toBe(false);
    expect(session.sowAgriculture('plot-1')).toMatchObject({ ok: true });
    expect(session.canSowAgriculture('plot-1')).toBe(false);
    expect(session.queryCarries()).toEqual([]);

    session.resume(time);

    for (let step = 0; step < 8 && !session.canHarvestAgriculture('plot-1'); step += 1) {
      time += 1_000;
      session.onFrame(time, true);
    }

    expect(session.canHarvestAgriculture('plot-1')).toBe(true);
    time += 1;
    session.pause(time);
    expect(session.harvestAgriculture('plot-1')).toMatchObject({ ok: true });
    expect(session.canHarvestAgriculture('plot-1')).toBe(false);
    session.resume(time);

    for (let step = 0; step < 120 && session.queryCarries().length === 0; step += 1) {
      time += 500;
      session.onFrame(time, true);
    }

    expect(session.queryCarries()).toEqual([
      { residentId: 'resident-1', resourceId: 'food', quantity: 1 },
    ]);
    expect(session.queryResources().find((resource) => resource.id === 'food')?.quantity).toBe(1);
    const plot = session.queryAgriculturePlots()[0];
    expect(plot?.yieldQuantity).toBe(0);
    expect(plot?.phase).toBe('empty');
  });
});

describe('village summary', () => {
  it('counts living residents and splits workable people from children', () => {
    const session = GameSession.newPlay('play-village');
    const summary = session.queryVillage();

    expect(summary.population).toBe(session.queryResidents().length);
    expect(summary.adults + summary.children + summary.elderly).toBe(summary.population);
    expect(summary.assigned + summary.unassigned).toBe(summary.workable);
    expect(summary.hungry).toBe(
      session.queryFoodResidents().filter((resident) => resident.status !== 'satiated').length,
    );
    expect(summary.producing).toBeGreaterThanOrEqual(0);
    expect(summary.shortOrders).toBe(
      session.queryConstructionOrders().filter((order) => order.status === 'short').length,
    );
    expect(summary.storageFull).toBeGreaterThanOrEqual(0);
  });
});
