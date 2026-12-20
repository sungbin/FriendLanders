import { it, expect } from 'vitest';
import { advance, createPlay, storedQuantity, checkLogisticsInvariants } from 'game-core';
import { bindProfessions } from '../apps/web-game/src/application/professions';
import { cycle } from '../apps/web-game/src/dev/harness/seeds/fg07-production';
import { millRecipe } from '../packages/game-content/src/professions';
const base = cycle.createStage();
const spec = {
  ...base,
  productionCatalog: [],
  facilityCatalog: base.facilityCatalog.map((f) =>
    f.kind === 'mill' ? { ...f, kind: 'second' } : f,
  ),
  initialFacilities: base.initialFacilities.map((f) =>
    f.kind === 'mill' ? { ...f, kind: 'second' } : f,
  ),
  laborCatalog: [{ facilityKind: 'second', maxWorkers: 1 }],
};
const def = {
  id: 'second-worker',
  facilityKind: 'second',
  action: 'process' as const,
  recipe: { ...millRecipe, jobId: 'second-job', outputCapacity: 1 },
};
it('delivers an alternate recipe without changing another session', () => {
  const original = createPlay(base, { playId: 'original' });
  let state = cycle.setup(createPlay(bindProfessions(spec, [def]), { playId: 'second' }));
  expect(state.stage.laborCatalog[0]?.professionId).toBe(def.id);
  for (let n = 0; n < 650 && !storedQuantity(state, 'plank'); n++) {
    const result = advance(state, 50);
    if (!result.ok) throw Error(result.reason);
    state = result.state;
  }
  expect(storedQuantity(state, 'plank')).toBeGreaterThan(0);
  expect(checkLogisticsInvariants(state)).toEqual([]);
  expect(original.stage.productionCatalog[0]?.jobId).toBe('saw');
  expect(spec.productionCatalog).toEqual([]);
});
it('rejects ambiguous jobs and unknown resources before play', () => {
  expect(() => bindProfessions(spec, [def, def])).toThrow(/duplicate/);
  expect(() =>
    bindProfessions(spec, [
      { ...def, recipe: { ...def.recipe, inputs: [{ resourceId: 'missing', quantity: 1 }] } },
    ]),
  ).toThrow(/missing/);
});
