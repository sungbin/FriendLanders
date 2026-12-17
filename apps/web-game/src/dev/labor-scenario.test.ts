import {
  createPlay,
  MVP_STAGE,
  queryFacilityLabor,
  setDestination,
  setWorkerTarget,
} from 'game-core';
import { describe, expect, it } from 'vitest';

import { laborScenarioStage } from './labor-scenario';

describe('dev labor scenario', () => {
  it('stays separate from the MVP city and can assign then move', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.laborCatalog).toEqual([]);
    expect(mvp.labor.facilities).toEqual([]);

    const stage = laborScenarioStage();
    expect(stage.stageId).not.toBe(MVP_STAGE.stageId);
    const state = createPlay(stage, { playId: 'dev' });
    const raised = setWorkerTarget(state, 'labor-1', 2);
    expect(raised.ok).toBe(true);
    if (!raised.ok) {
      return;
    }

    const labor = raised.state.labor.facilities.find(
      (facility) => facility.facilityId === 'labor-1',
    );
    expect(labor?.generalTarget).toBe(2);
    expect(labor?.generalAssignedIds).toEqual(['resident-1', 'resident-2']);
    expect(queryFacilityLabor(raised.state, 'labor-1')?.shortage).toBe(0);
    expect(queryFacilityLabor(raised.state, 'labor-1')?.availableGeneralCount).toBe(1);

    const short = setWorkerTarget(raised.state, 'labor-1', 4);
    expect(short.ok).toBe(true);
    if (!short.ok) {
      return;
    }
    expect(queryFacilityLabor(short.state, 'labor-1')).toMatchObject({
      generalTarget: 4,
      generalAssignedIds: ['resident-1', 'resident-2', 'resident-3'],
      shortage: 1,
      availableGeneralCount: 0,
    });

    const lowered = setWorkerTarget(raised.state, 'labor-1', 1);
    expect(lowered.ok).toBe(true);
    if (!lowered.ok) {
      return;
    }

    const reduced = lowered.state.labor.facilities.find(
      (facility) => facility.facilityId === 'labor-1',
    );
    expect(reduced?.generalTarget).toBe(1);
    expect(reduced?.generalAssignedIds).toEqual(['resident-1']);
    expect(queryFacilityLabor(lowered.state, 'labor-1')?.availableGeneralCount).toBe(2);

    const moved = setDestination(lowered.state, 'resident-1', { x: 10, y: 8 });
    expect(moved.ok).toBe(true);
    if (!moved.ok) {
      return;
    }

    expect(moved.state.labor).toBe(lowered.state.labor);
    expect(moved.state.residents.find((resident) => resident.id === 'resident-1')?.cell).toEqual({
      x: 10,
      y: 6,
    });
  });
});
