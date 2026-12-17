import { advance, createPlay, MVP_STAGE, setWorkerTarget, totalQuantity } from 'game-core';
import { describe, expect, it } from 'vitest';

import { gatherScenarioStage } from './gather-scenario';

describe('dev gather scenario', () => {
  it('stays off the MVP city and can raise the gather target', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.gatheringCatalog).toEqual([]);
    expect(mvp.logistics.sources).toEqual([]);
    expect(totalQuantity(mvp, 'wood')).toBe(24);

    const stage = gatherScenarioStage();
    expect(stage.stageId).not.toBe(MVP_STAGE.stageId);
    const state = createPlay(stage, { playId: 'dev' });
    expect(totalQuantity(state, 'wood')).toBe(0);
    expect(state.logistics.sources[0]?.quantity).toBe(3);

    const raised = setWorkerTarget(state, 'gather-1', 1);
    expect(raised.ok).toBe(true);
    if (!raised.ok) {
      return;
    }

    const started = advance(raised.state, 1);
    expect(started.ok).toBe(true);
    if (!started.ok) {
      return;
    }

    expect(started.state.logistics.activities[0]?.residentId).toBe('resident-1');
    expect(started.state.logistics.activities[0]?.laborFacilityId).toBe('gather-1');
    expect(totalQuantity(started.state, 'wood')).toBe(0);
  });
});
