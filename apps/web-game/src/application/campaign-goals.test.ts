import {
  canBuildFacility,
  cancelTargets,
  createPlay,
  queryCampaign,
  setSpeed,
  settleCampaign,
  toggleFire,
  type GameState,
} from 'game-core';
import { describe, expect, it } from 'vitest';

import { settleLife } from '../../../../packages/game-core/src/life/advance';
import { campaignStage } from './campaign';
import { GameSession } from './game-session';

function findSite(state: GameState, kind: string): { x: number; y: number } {
  const { width, height } = state.world;
  const origin = state.construction.facilities.find((item) => item.kind === 'builders-workshop')
    ?.anchor ?? { x: 0, y: 0 };
  const cells: { x: number; y: number; dist: number }[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (canBuildFacility(state, { kind, anchor: { x, y }, rotation: 0 }).ok) {
        cells.push({ x, y, dist: Math.abs(x - origin.x) + Math.abs(y - origin.y) });
      }
    }
  }
  cells.sort((a, b) => a.dist - b.dist);
  const site = cells[0];
  if (site === undefined) throw new Error(`No site for ${kind}`);
  return { x: site.x, y: site.y };
}

function morningStage(stageId: string) {
  return { ...campaignStage(stageId), initialMinuteOfDay: 8 * 60 };
}

function finishFacility(session: GameSession, kind: string, site?: { x: number; y: number }): void {
  const anchor = site ?? findSite(session.readState(), kind);
  expect(session.placeFacility({ kind, anchor, rotation: 0 }).ok).toBe(true);
  expect(session.setWorkerTarget('workshop-1', 1).ok).toBe(true);
  for (
    let i = 0;
    i < 8_000 && !session.queryWorld().facilities.some((facility) => facility.kind === kind);
    i += 1
  ) {
    session.stepOneGameMinute(i);
  }
  expect(session.queryWorld().facilities.some((facility) => facility.kind === kind)).toBe(true);
}

function withFish(state: GameState, quantity: number): GameState {
  const storage = state.economy.storage[0];
  if (storage === undefined) throw new Error('storage');
  return {
    ...state,
    economy: {
      ...state.economy,
      storage: state.economy.storage.map((item, index) =>
        index === 0
          ? {
              ...item,
              slots: [
                ...item.slots,
                {
                  id: `${item.facilityId}:fish`,
                  resourceId: 'fish',
                  quantity,
                  capacityVolume: 40,
                },
              ],
            }
          : item,
      ),
    },
  };
}

describe('campaign goals on island plays', () => {
  it('attaches stage 1 required goals and temporary stage 2 and 3 goals', () => {
    const first = campaignStage('island-1');
    const second = campaignStage('island-2');
    const third = campaignStage('island-3');
    expect(first.campaign?.required.map((goal) => goal.id)).toEqual([
      'island-1-hut',
      'island-1-fire',
      'island-1-grill',
      'island-1-fed',
    ]);
    expect(second.campaign?.required[0]?.facilityKind).toBe('farm');
    expect(third.campaign?.required[0]?.facilityKind).toBe('quarry');
    expect(queryCampaign(createPlay(first, { playId: 'g1' })).requiredTotal).toBe(4);
    expect(queryCampaign(createPlay(second, { playId: 'g2' })).status).toBe('playing');
  });

  it('ignores reservation and cancel, then keeps the first hut after demolition', () => {
    const session = GameSession.newPlay('hut-path', morningStage('island-1'));
    const site = { x: 16, y: 4 };
    expect(session.placeFacility({ kind: 'fishing-hut', anchor: site, rotation: 0 }).ok).toBe(true);
    expect(
      session.queryCampaign().required.find((goal) => goal.id === 'island-1-hut')?.current,
    ).toBe(0);
    const order = session.readState().construction.orders[0];
    expect(order).toBeDefined();
    const cancelled = cancelTargets(session.readState(), [
      { type: 'order', id: order!.id, x: order!.anchor.x, y: order!.anchor.y },
    ]);
    expect(cancelled).not.toBeNull();
    session.replaceState(cancelled!);
    expect(
      session.queryCampaign().required.find((goal) => goal.id === 'island-1-hut')?.current,
    ).toBe(0);

    finishFacility(session, 'fishing-hut');
    expect(session.queryCampaign().required.find((goal) => goal.id === 'island-1-hut')?.done).toBe(
      true,
    );
    const hut = session
      .readState()
      .construction.facilities.find((item) => item.kind === 'fishing-hut');
    const demolished = cancelTargets(session.readState(), [
      { type: 'facility', id: hut!.id, x: hut!.anchor.x, y: hut!.anchor.y },
    ]);
    expect(demolished).not.toBeNull();
    session.replaceState(settleCampaign(demolished!));
    for (
      let i = 0;
      i < 400 &&
      session.readState().construction.facilities.some((item) => item.kind === 'fishing-hut');
      i += 1
    ) {
      session.stepOneGameMinute(i);
    }
    expect(
      session.queryCampaign().required.find((goal) => goal.id === 'island-1-hut')?.current,
    ).toBe(1);
  });

  it('counts only successful campfire cooks and reaches 10 without optional goals', () => {
    const session = GameSession.newPlay('grill-session', morningStage('island-1'));
    finishFacility(session, 'campfire', { x: 13, y: 12 });
    let state = session.readState();
    const fire = session
      .readState()
      .construction.facilities.find((item) => item.kind === 'campfire');
    expect(fire).toBeDefined();

    state = withFish(
      {
        ...session.readState(),
        time: { ...session.readState().time, minuteOfDay: 19 * 60 },
        residents: session.readState().residents.map((resident, index) => ({
          ...resident,
          status: 'idle' as const,
          path: [],
          nextCell: null,
          cell: { x: fire!.anchor.x + (index === 0 ? -1 : 1), y: fire!.anchor.y },
        })),
      },
      12,
    );
    state = toggleFire(toggleFire(state, fire!.id, 'on'), fire!.id, 'grill');
    const failedCook = settleLife({
      ...state,
      economy: {
        ...state.economy,
        storage: state.economy.storage.map((item) => ({
          ...item,
          slots: item.slots.filter((slot) => slot.resourceId !== 'fish'),
        })),
      },
    });
    expect(
      queryCampaign(failedCook).required.find((goal) => goal.id === 'island-1-grill')?.current,
    ).toBe(0);

    for (let day = 1; day <= 10; day += 1) {
      state = {
        ...state,
        time: { ...state.time, day, minuteOfDay: 19 * 60 },
        campfires: state.campfires?.map((item) => ({ ...item, mealDay: undefined, litDay: day })),
      };
      state = settleLife(state);
      expect(
        queryCampaign(state).required.find((goal) => goal.id === 'island-1-grill')?.current,
      ).toBe(day);
      const again = settleLife(state);
      expect(
        queryCampaign(again).required.find((goal) => goal.id === 'island-1-grill')?.current,
      ).toBe(day);
      state = again;
    }
    expect(
      queryCampaign(settleCampaign(state)).required.find((goal) => goal.id === 'island-1-grill')
        ?.done,
    ).toBe(true);
  });

  it('does not double-count a 4x advance after the first clear or fail', () => {
    let state = createPlay(campaignStage('island-2'), { playId: 'speed-clear' });
    state = {
      ...state,
      construction: {
        ...state.construction,
        facilities: [
          ...state.construction.facilities,
          {
            id: 'farm-1',
            kind: 'farm',
            anchor: { x: 16, y: 16 },
            rotation: 0,
            cells: [
              { x: 16, y: 16 },
              { x: 17, y: 16 },
              { x: 16, y: 17 },
              { x: 17, y: 17 },
            ],
          },
        ],
      },
    };
    state = settleCampaign(state);
    expect(queryCampaign(state).status).toBe('cleared');
    const paced = setSpeed(state, 4);
    if (!paced.ok) throw new Error(paced.reason);
    const advanced = GameSession.newPlay('speed-session', campaignStage('island-2'));
    advanced.replaceState(paced.state);
    advanced.setSpeed(0, 4);
    for (let i = 0; i < 20; i += 1) advanced.stepOneGameMinute(i * 20);
    expect(advanced.queryCampaign().status).toBe('cleared');
  });

  it('resets only the current attempt and can build the temporary farm and quarry', () => {
    const first = GameSession.newPlay('retry-a', morningStage('island-1'));
    finishFacility(first, 'campfire', { x: 13, y: 12 });
    expect(first.queryCampaign().required.find((goal) => goal.id === 'island-1-fire')?.done).toBe(
      true,
    );
    const retry = GameSession.newPlay('retry-b', campaignStage('island-1'));
    expect(
      retry.queryCampaign().required.find((goal) => goal.id === 'island-1-fire')?.current,
    ).toBe(0);
    expect(retry.queryCampaign().status).toBe('playing');

    const fields = createPlay(campaignStage('island-2'), { playId: 'farm-site' });
    const rocks = createPlay(campaignStage('island-3'), { playId: 'quarry-site' });
    expect(findSite(fields, 'farm').x).toBeGreaterThanOrEqual(0);
    expect(findSite(rocks, 'quarry').x).toBeGreaterThanOrEqual(0);

    const farm = GameSession.newPlay('farm-clear', morningStage('island-2'));
    finishFacility(farm, 'farm');
    expect(farm.queryCampaign().status).toBe('cleared');
    expect(farm.queryCampaign().nextStageId).toBe('island-3');

    const quarry = GameSession.newPlay('quarry-clear', morningStage('island-3'));
    finishFacility(quarry, 'quarry');
    expect(quarry.queryCampaign().status).toBe('cleared');
    expect(quarry.queryCampaign().nextStageId).toBeNull();
  });
});
