import { advance, createPlay, MVP_STAGE, setWorkerTarget, totalQuantity } from 'game-core';
import { describe, expect, it } from 'vitest';

import { storageReservationScenarioStage } from './storage-reservation-scenario';

describe('dev storage reservation scenario', () => {
  it('stays off the MVP city and lets one resident reserve the only slot', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.stageId).not.toBe('dev-storage-reservation');
    expect(mvp.logistics.sources).toEqual([]);

    const stage = storageReservationScenarioStage();
    expect(stage.stageId).not.toBe(MVP_STAGE.stageId);
    const state = createPlay(stage, { playId: 'dev' });
    expect(totalQuantity(state, 'wood')).toBe(0);
    expect(state.logistics.sources[0]?.quantity).toBe(4);
    expect(state.economy.storage[0]?.slots[0]?.capacityVolume).toBe(1);

    const raised = setWorkerTarget(state, 'gather-1', 2);
    expect(raised.ok).toBe(true);
    if (!raised.ok) {
      return;
    }

    const started = advance(raised.state, 20_001);
    expect(started.ok).toBe(true);
    if (!started.ok) {
      return;
    }

    expect(started.state.logistics.activities).toHaveLength(2);
    expect(started.state.logistics.carries).toEqual([]);
    expect(started.state.economy.inboundReservations).toHaveLength(1);
    expect(started.state.economy.inboundWaits).toHaveLength(1);
    expect(started.state.logistics.sources[0]?.quantity).toBe(4);
  });
});
