import { describe, expect, it } from 'vitest';

import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CampaignDefinition, GameState, StageDefinition } from '../time/types';
import { endResident } from '../food/progress';
import { queryCampaign, recordGrillFish, settleCampaign } from './progress';

const definition: CampaignDefinition = {
  title: '시험 섬',
  summary: '목표 판정',
  nextStageId: 'island-2',
  required: [
    {
      id: 'hut',
      kind: 'facility-complete',
      title: '오두막',
      facilityKind: 'simple-facility',
      count: 1,
    },
    { id: 'grill', kind: 'grill-fish', title: '굽기', count: 10 },
    { id: 'fed', kind: 'no-starvation', title: '아사 없음' },
  ],
  optional: [
    {
      id: 'extra',
      kind: 'facility-complete',
      title: '추가 시설',
      facilityKind: 'storage',
      count: 2,
    },
  ],
};

function stage(campaign: CampaignDefinition | undefined = definition): StageDefinition {
  return { ...MVP_STAGE, campaign };
}

function play(campaign: CampaignDefinition | undefined = definition): GameState {
  return createPlay(
    {
      ...stage(campaign),
      initialFacilities: [
        ...MVP_STAGE.initialFacilities,
        { id: 'house-1', kind: 'simple-facility', anchor: { x: 6, y: 8 }, rotation: 0 },
      ],
    },
    { playId: 'campaign-core' },
  );
}

describe('campaign progress', () => {
  it('does not auto-clear when required goals are empty', () => {
    const empty = play({ ...definition, required: [], optional: [] });
    const settled = settleCampaign(empty);
    expect(queryCampaign(settled).status).toBe('playing');
    expect(queryCampaign(createPlay(MVP_STAGE, { playId: 'mvp' })).active).toBe(false);
  });

  it('counts a completed facility after demolition and ignores reservations', () => {
    let state = play();
    expect(queryCampaign(state).required[0]?.current).toBe(1);
    state = {
      ...state,
      construction: {
        ...state.construction,
        facilities: state.construction.facilities.filter((item) => item.kind !== 'simple-facility'),
      },
    };
    state = settleCampaign(state);
    expect(queryCampaign(state).required[0]?.current).toBe(1);
    expect(queryCampaign(state).required[0]?.done).toBe(true);
  });

  it('keeps no-starvation holding until the other required goals finish', () => {
    const state = play();
    const fed = queryCampaign(state).required.find((goal) => goal.kind === 'no-starvation');
    expect(fed?.state).toBe('holding');
    expect(queryCampaign(state).status).toBe('playing');
  });

  it('lets starvation beat a same-tick tenth grill and ignores aging', () => {
    let grilled = play();
    for (let i = 0; i < 10; i += 1) grilled = recordGrillFish(grilled);
    const starved = settleCampaign(endResident(grilled, 'resident-1', 'starvation'));
    expect(queryCampaign(starved).status).toBe('failed');
    expect(queryCampaign(starved).failReason).toMatch(/굶주림/);

    const aged = settleCampaign(endResident(play(), 'resident-1', 'aging'));
    expect(queryCampaign(aged).status).toBe('playing');
    expect(queryCampaign(aged).required.find((goal) => goal.kind === 'no-starvation')?.state).toBe(
      'holding',
    );
  });

  it('clears only required goals and keeps the first result after later death', () => {
    let state = play();
    for (let i = 0; i < 9; i += 1) state = recordGrillFish(state);
    state = settleCampaign(state);
    expect(queryCampaign(state).status).toBe('playing');
    expect(queryCampaign(state).required.find((goal) => goal.kind === 'grill-fish')?.current).toBe(
      9,
    );

    state = settleCampaign(recordGrillFish(state));
    expect(queryCampaign(state).status).toBe('cleared');
    expect(queryCampaign(state).optional[0]?.done).toBe(false);

    const later = settleCampaign(endResident(state, 'resident-1', 'starvation'));
    expect(queryCampaign(later).status).toBe('cleared');
  });
});
