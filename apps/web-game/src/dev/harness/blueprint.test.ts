import { advance, createPlay, pause, queryWorld, resume, storedQuantity } from 'game-core';
import { it, expect } from 'vitest';
import { compileMap, compileWorld } from './blueprint';
import { riverPlan } from './seeds/world-001';
import { resolveScenario } from './gate';
import { createRunner } from './runner';
import { tenStage, prepareTen } from '../showcase-ten';
import { showcaseVillageStage } from '../showcase-village';
it('rejects invalid map symbols and road placement', () => {
  const { map } = riverPlan.world;
  if (!('rows' in map)) throw Error('Expected text map');
  expect(() => compileMap({ ...map, rows: ['..', '.'] })).toThrow('rectangular');
  expect(() => compileMap({ ...map, rows: ['.?'] })).toThrow('1,0');
  const seed = compileWorld({
    ...riverPlan,
    world: { ...riverPlan.world, opening: [{ kind: 'road', cell: { x: 7, y: 8 } }] },
  });
  expect(() => seed.setup!(createPlay(seed.createStage(), { playId: 'bad' }))).toThrow(
    'opening[0] road',
  );
});
it('runs the river crossing and deposit', () => {
  const boot = resolveScenario('?scenario=SEED-WORLD-001', true);
  if (boot.kind !== 'run') throw Error(boot.kind);
  const { seed } = boot;
  const runner = createRunner(seed);
  let state = seed.setup!(pause(createPlay(seed.createStage(), { playId: seed.id })).state);
  const view = queryWorld(state);
  expect(view.cells).toHaveLength(192);
  expect(view.roads).toHaveLength(3);
  expect(view.facilities).toHaveLength(2);
  runner.noteState(state);
  state = resume(state).state;
  for (let i = 0; i < seed.timeoutGameMinutes && runner.view().status === 'RUNNING'; i++) {
    const step = advance(state, (1000 * state.stage.realSecondsPerDay) / state.stage.ticksPerDay);
    if (!step.ok) throw Error(step.reason);
    state = step.state;
    const { x, y } = state.residents[0]!.cell;
    expect(view.cells[y * view.width + x]?.walkable).toBe(true);
    runner.noteState(state);
  }
  const result = runner.view();
  expect(result.status).toBe('PASS');
  expect(result.results).toHaveLength(12);
  expect(storedQuantity(state, 'wood')).toBeGreaterThan(0);
  expect(result.context.targetReservationId).toBeTruthy();
  expect(state.economy.inboundReservations.map((r) => r.haulTaskId)).not.toContain(
    result.context.targetHaulId,
  );
  expect(result.results.every((check) => check.status === 'PASS')).toBe(true);
});
it('matches village 10 opening', () => {
  const stage = tenStage();
  const seed = compileWorld({
    ...riverPlan,
    world: {
      stage,
      map: stage.world,
      opening: [
        ...['workshop-1', 'mill-1', 'camp-1', 'farm-1', 'quarry-1', 'forestry-office-1'].map(
          (facilityId) => ({ kind: 'workers' as const, facilityId, count: 1 }),
        ),
        { kind: 'road', cell: { x: 6, y: 5 } },
        {
          kind: 'build',
          request: { kind: 'simple-facility', anchor: { x: 7, y: 9 }, rotation: 0 },
        },
        ...[3, 4].map((x) => ({
          kind: 'plot' as const,
          request: { plotId: 'grain-' + x, x, y: 3 },
          cropId: 'grain',
        })),
        ...[14, 15].map((x) => ({
          kind: 'pot' as const,
          id: 'pot-' + x,
          x,
          y: 1,
          speciesId: 'pine',
        })),
      ],
    },
  });
  const initial = createPlay(seed.createStage(), { playId: 'comparison' });
  expect(seed.setup!(initial)).toEqual(prepareTen(initial));
});
it('checks tree species', () => {
  const stage = showcaseVillageStage();
  function plant(speciesId: string) {
    const seed = compileWorld({
      ...riverPlan,
      world: {
        stage,
        map: stage.world,
        opening: [{ kind: 'tree', request: { x: 16, y: 12, speciesId } }],
      },
    });
    return seed.setup!(createPlay(seed.createStage(), { playId: 'forest' }));
  }
  expect(plant('pine').forestry.tasks).toMatchObject([
    { purpose: 'plant', speciesId: 'pine', x: 16, y: 12 },
  ]);
  expect(() => plant('missing')).toThrow('unknown-species');
});
