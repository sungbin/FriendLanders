import { describe, expect, it } from 'vitest';
import { createPlay, advance } from 'game-core';
import {
  BUILDER_ID,
  LUMBER_ID,
  prepareShowcaseWork,
  showcaseWorkStage,
  steerShowcaseWork,
  workOutfits,
  resetShowcaseWork,
} from '../dev/showcase-work';
import { residentWork } from './resident-work';

describe('work clothes during staffing and actual tree gathering', () => {
  it('keeps the visit gate and selects tools only during work', () => {
    let state = prepareShowcaseWork(createPlay(showcaseWorkStage(), { playId: 'wardrobe' }));
    const seen = new Set<string>();
    expect(residentWork(state, workOutfits()).outfits.size).toBe(0);
    try {
      for (let step = 0; step < 400; step++) {
        state = steerShowcaseWork(state);
        const look = residentWork(state, workOutfits());
        for (const [id, job] of look.outfits)
          expect(job).toBe(id === BUILDER_ID ? 'builder' : 'lumberjack');
        const active = state.logistics.activities.some(
          (t) => t.residentId === LUMBER_ID && t.phase === 'gathering',
        );
        expect(look.activities.get(LUMBER_ID)?.heldProp === 'axe').toBe(active);
        for (const a of look.activities.values()) if (a.heldProp) seen.add(a.heldProp);
        if (seen.has('hammer') && seen.has('axe')) break;
        const result = advance(state, 400);
        if (!result.ok) throw Error(result.reason);
        state = result.state;
      }
      expect([...seen].sort()).toEqual(['axe', 'hammer']);
      expect(residentWork(state).outfits.get(BUILDER_ID)).toBe('builder');
      expect(residentWork(state).outfits.get(LUMBER_ID)).toBe('lumberjack');
    } finally {
      resetShowcaseWork();
    }
  });
});
