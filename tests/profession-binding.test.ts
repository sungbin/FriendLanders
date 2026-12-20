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

it('rejects mismatched work actions', () => {
  expect(() =>
    bindProfessions(base, [{ id: 'miner', facilityKind: 'mill', action: 'gather' }]),
  ).toThrow(/incompatible/);
});
it('preserves the production timeline with profession metadata', () => {
  const play = (s: typeof base) => cycle.setup(createPlay(s, { playId: 'trace' }));
  let old = play(base),
    current = play(
      bindProfessions(base, [{ id: 'worker', facilityKind: 'mill', action: 'process' }]),
    );
  for (let i = 0; i < 650; i++) {
    const a = advance(old, 50),
      b = advance(current, 50);
    if (!a.ok || !b.ok) throw Error('advance failed');
    old = a.state;
    current = b.state;
    if (i % 10 === 0 || storedQuantity(old, 'plank')) {
      for (const key of ['residents', 'logistics', 'production', 'time', 'labor'] as const)
        expect(current[key]).toEqual(old[key]);
    }
    if (storedQuantity(old, 'plank')) break;
  }
  expect(storedQuantity(current, 'plank')).toBeGreaterThan(0);
});
