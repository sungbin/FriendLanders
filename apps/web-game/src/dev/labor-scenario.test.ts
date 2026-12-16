import {
  assignHero,
  createPlay,
  MVP_STAGE,
  setDestination,
  setWorkerTarget,
  unassignHero,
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
    expect(raised.state.acquiredHeroes).toEqual([{ id: 'hero-1', cityId: 'mvp-city' }]);
    const crowded = assignHero(raised.state, 'labor-1', 'hero-1');
    expect(crowded.ok).toBe(false);
    expect(crowded.state).toBe(raised.state);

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

    const withHero = assignHero(lowered.state, 'labor-1', 'hero-1');
    expect(withHero.ok).toBe(true);
    if (!withHero.ok) {
      return;
    }
    const mixed = withHero.state.labor.facilities.find(
      (facility) => facility.facilityId === 'labor-1',
    );
    expect(mixed?.generalAssignedIds).toEqual(['resident-1']);
    expect(mixed?.assignedHeroIds).toEqual(['hero-1']);

    const cleared = unassignHero(withHero.state, 'labor-1', 'hero-1');
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) {
      return;
    }
    expect(
      cleared.state.labor.facilities.find((facility) => facility.facilityId === 'labor-1')
        ?.generalAssignedIds,
    ).toEqual(['resident-1']);

    const moved = setDestination(cleared.state, 'resident-1', { x: 10, y: 8 });
    expect(moved.ok).toBe(true);
    if (!moved.ok) {
      return;
    }

    expect(moved.state.labor).toBe(cleared.state.labor);
    expect(moved.state.residents.find((resident) => resident.id === 'resident-1')?.cell).toEqual({
      x: 10,
      y: 6,
    });
  });
});
