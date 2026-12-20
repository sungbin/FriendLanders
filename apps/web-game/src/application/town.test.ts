import { expect, it } from 'vitest';
import { residentWork } from '../presentation/resident-work';
import { MVP_STAGE } from 'game-core';
import { GameSession } from './game-session';
import { prepareShowcaseMorning, showcaseMorningStage } from '../dev/showcase-morning';
import { townStage, objects, key, removeBatch, prioritize } from './town';
function setup() {
  const s = GameSession.newPlay('test9', townStage(showcaseMorningStage(), true));
  s.replaceState(prepareShowcaseMorning(s.readState()));
  return s;
}
it('keeps default stage playable', () => {
  const s = GameSession.newPlay('default', townStage(MVP_STAGE, false));
  s.stepOneGameMinute(0);
  expect(s.queryWorld().width).toBeGreaterThan(0);
});
it('stores town goods apart and keeps the old food stock as wheat', () => {
  const stage = townStage(MVP_STAGE, false);
  expect(stage.resourceCatalog.map((resource) => resource.id)).toEqual([
    'wood',
    'stone',
    'plank',
    'wheat',
    'carrot',
    'apple',
    'fish',
  ]);
  expect(stage.cropCatalog.map((crop) => [crop.cropId, crop.resourceId])).toEqual([
    ['grain', 'wheat'],
    ['carrot', 'carrot'],
  ]);
  expect(stage.treeCatalog.find((tree) => tree.speciesId === 'fruit')?.fruitResourceId).toBe(
    'apple',
  );
  expect(stage.storageCatalog[0]?.slotCount).toBe(7);
  const play = GameSession.newPlay('goods', stage);
  expect(play.queryResources()).toEqual([
    { id: 'wood', quantity: 24 },
    { id: 'stone', quantity: 16 },
    { id: 'plank', quantity: 0 },
    { id: 'wheat', quantity: 8 },
    { id: 'carrot', quantity: 0 },
    { id: 'apple', quantity: 0 },
    { id: 'fish', quantity: 0 },
  ]);
});
it('applies mixed demolition once and rejects stale or stocked selections atomically', () => {
  const session = setup(),
    s = session.readState();
  const items = objects(s).filter((o) => ['farm', 'quarry', 'plot', 'road'].includes(o.kind));
  const batch = new Set(items.map(key));
  expect(removeBatch(s, new Set([...batch, 'facility:storage-1']))).toBeNull();
  expect(removeBatch(s, new Set([...batch, 'facility:missing']))).toBeNull();
  const next = removeBatch(s, batch)!;
  const plots = items.filter((item) => item.kind === 'plot');
  expect(objects(next)).toHaveLength(objects(s).length - plots.length);
  expect(next.constructionProgress.demolitions).toHaveLength(items.length - plots.length);
  session.replaceState(next);
  session.stepOneGameMinute(0);
  expect(session.queryAgriculturePlots()).toHaveLength(0);
});
it('preserves plots and rejects construction over fields', () => {
  const game = setup();
  expect(game.placeRoad({ x: 3, y: 3 }).ok).toBe(false);
  const next = removeBatch(game.readState(), new Set(['plot:plot-1']))!;
  game.replaceState(next);
  expect(game.registerAgriculturePlot(3, 3).ok).toBe(true);
  expect(new Set(game.queryAgriculturePlots().map((x) => x.plotId)).size).toBe(2);
});
it('removes a planting reservation and stops the walker', () => {
  const game = setup();
  expect(game.plantForestry(8, 8, 'pine').ok).toBe(true);
  const site = game.queryPlantReservations()[0]!;
  const id = 'plant:' + site.taskId;
  const resident = game.readState().residents[0]!;
  const s = game.readState();
  game.replaceState({
    ...s,
    forestry: {
      ...s.forestry,
      tasks: s.forestry.tasks.map((task) =>
        task.id === site.taskId ? { ...task, residentId: resident.id } : task,
      ),
    },
    residents: s.residents.map((person) =>
      person.id === resident.id ? { ...person, path: [{ x: 8, y: 8 }] } : person,
    ),
  });
  expect(objects(game.readState()).some((item) => key(item) === id)).toBe(true);
  const next = removeBatch(game.readState(), new Set([id]))!;
  game.replaceState(next);
  expect(game.queryPlantReservations()).toHaveLength(0);
  expect(game.readState().residents.find((person) => person.id === resident.id)?.path).toEqual([]);
  expect(game.plantForestry(8, 8, 'pine').ok).toBe(true);
});

it('raises a queued order without changing IDs', () => {
  const game = setup();
  for (const x of [2, 4, 6])
    game.placeFacility({ kind: 'simple-facility', anchor: { x, y: 9 }, rotation: 0 });
  const ids = game.queryConstructionOrders().map((o) => o.orderId);
  game.replaceState(prioritize(game.readState(), ids[2]!));
  expect(game.queryConstructionOrders().map((o) => o.orderId)).toEqual([ids[2], ids[0], ids[1]]);
});

it('queues a road strip and lays each tile only after hammer work', () => {
  const game = setup();
  const before = game.queryWorld().roads.length;
  for (const x of [5, 6, 7]) expect(game.placeRoad({ x, y: 4 }).ok).toBe(true);
  expect(game.queryConstructionOrders()).toHaveLength(3);
  for (let i = 0; i < 10; i++) game.stepOneGameMinute(i);
  expect(game.queryWorld().roads).toHaveLength(before);
  expect(game.setWorkerTarget('workshop-1', 1).ok).toBe(true);
  const seen = new Set();
  for (let i = 10; i < 520; i++) {
    game.stepOneGameMinute(i);
    for (const w of game.readState().constructionProgress.work) {
      if (
        [...residentWork(game.readState()).activities.values()].some(
          (a) => a.animation === 'hammer' && a.heldProp === 'hammer',
        )
      )
        seen.add(w.orderId);
    }
    if (game.queryWorld().orders.length === 0) break;
  }
  expect(seen.size).toBe(3);
  expect(game.queryWorld().roads).toHaveLength(before + 3);
});

it('hides indoor sleepers while leaving outdoor sleepers visible', () => {
  const g = setup(),
    s = g.readState();
  const [a, b] = s.residents;
  const record = { waitUntil: null, choiceDay: null, earlyHome: false, sleepCell: null };
  g.replaceState({
    ...s,
    life: {
      residents: [
        { ...record, residentId: a!.id, kind: 'indoor-sleep' },
        { ...record, residentId: b!.id, kind: 'outdoor-sleep' },
      ],
    },
  });
  expect(
    g
      .queryResidents()
      .slice(0, 2)
      .map((r) => r.pose),
  ).toEqual(['hidden', 'outdoor-sleep']);
});

it.each([
  ['farm-1', 'farmer'],
  ['workshop-1', 'builder'],
] as const)('visits %s before dressing and working', (site, role) => {
  const g = setup();
  expect(g.setWorkerTarget(site, 1).ok).toBe(true);
  const id = g.queryLabor(site)!.assignedIds[0]!;
  expect(residentWork(g.readState()).outfits.has(id)).toBe(false);
  if (role === 'farmer') expect(g.sowAgriculture('plot-1').ok).toBe(true);
  else expect(g.placeRoad({ x: 6, y: 4 }).ok).toBe(true);
  let hidden = false,
    exit = false,
    worked = false;
  for (let i = 0; i < 530; i++) {
    g.stepOneGameMinute(i);
    const state = g.readState(),
      r = g.queryResidents().find((x) => x.id === id)!;
    const outfit = residentWork(state).outfits.get(id);
    if (r.pose === 'hidden') {
      hidden = true;
      expect(outfit).toBeUndefined();
    }
    if (
      outfit === role &&
      r.pose === 'walk' &&
      !state.workplaceVisits?.find((v) => v.id === id)?.ready
    ) {
      expect(hidden).toBe(true);
      exit = true;
    }
    if (
      state.agriculture.tasks.some((t) => t.residentId !== null) ||
      state.constructionProgress.work.length
    ) {
      expect(exit).toBe(true);
      expect(outfit).toBe(role);
      worked = true;
      break;
    }
  }
  expect(worked).toBe(true);
  expect(g.setWorkerTarget(site, 0).ok).toBe(true);
  expect(g.readState().workplaceVisits?.some((v) => v.id === id)).toBe(false);
});

it.each(['male', 'female'] as const)(
  'visits all four production sites before starting work (%s)',
  (sex) => {
    const { g, posts } = shiftSetup(sex);
    expect(g.plantForestry(14, 3, 'pine').ok).toBe(true);
    const hidden = new Set(),
      changed = new Set(),
      started = new Set();
    for (let i = 0; i < 540; i++) {
      const st = g.readState(),
        look = residentWork(st);
      for (const [site, role] of posts) {
        const id = g.queryLabor(site)!.assignedIds[0]!;
        const view = g.queryResidents().find((r) => r.id === id)!;
        const task = [
          ...st.production.tasks,
          ...st.forestry.tasks,
          ...st.logistics.activities,
        ].find((a) => a.residentId === id);
        if (view.pose === 'hidden') hidden.add(id);
        if (look.outfits.has(id)) {
          expect(hidden.has(id)).toBe(true);
          expect(look.outfits.get(id)).toBe(role);
          if (view.pose === 'walk' && !task) changed.add(id);
        }
        if (task) {
          expect(changed.has(id)).toBe(true);
          expect(st.workplaceVisits?.some((v) => v.id === id && v.ready)).toBe(true);
          started.add(site);
        }
      }
      if (started.size === 4 && st.forestry.trees.length) break;
      g.stepOneGameMinute(i);
    }
    expect(started.size).toBe(4);
    expect(g.queryForestryTrees().length).toBeGreaterThan(0);
  },
);

function shiftSetup(sex: 'male' | 'female') {
  const base = townStage(showcaseMorningStage(), true);
  const g = GameSession.newPlay('shift', {
    ...base,
    initialLaborEligibility: base.initialLaborEligibility.map((e) => ({
      ...e,
      eligible: e.eligible && base.residents.find((r) => r.id === e.residentId)?.sex === sex,
    })),
    initialFood: base.initialFood.map((f) => ({ ...f, hungryAt: 1920 })),
  });
  g.replaceState(prepareShowcaseMorning(g.readState()));
  const posts = new Map([
    ['quarry-1', 'quarry-worker'],
    ['forestry-office-1', 'forester'],
    ['camp-1', 'lumberjack'],
    ['mill-1', 'sawmill'],
  ]);
  for (const site of posts.keys()) expect(g.setWorkerTarget(site, 1).ok).toBe(true);

  return { g, posts };
}

it.each(['male', 'female'] as const)(
  'returns both uniforms through the previous workplace (%s)',
  (sex) => {
    const { g } = shiftSetup(sex);
    const id = g.queryLabor('camp-1')!.assignedIds[0]!;
    let minute = 0;
    function until(condition: () => boolean) {
      while (!condition() && minute < 2 * g.readState().stage.ticksPerDay)
        g.stepOneGameMinute(++minute);
      expect(condition()).toBe(true);
    }
    const outfit = () => residentWork(g.readState()).outfits.get(id);
    const visit = () => g.readState().workplaceVisits?.find((v) => v.id === id);
    const hidden = () => g.queryResidents().find((r) => r.id === id)?.pose === 'hidden';
    until(() => !!visit()?.ready);
    for (const [site, role] of [
      ['camp-1', 'lumberjack'],
      ['farm-1', 'farmer'],
    ] as const) {
      expect(g.setWorkerTarget(site, 0).ok).toBe(true);
      if (site === 'camp-1') expect(g.setWorkerTarget('farm-1', 1).ok).toBe(true);
      expect(outfit()).toBe(role);
      until(hidden);
      expect(visit()?.facilityId).toBe(site);
      until(() => !hidden());
      expect(outfit()).toBeUndefined();
      until(() => !g.readState().uniformReturns?.some((x) => x.id === id));
      if (site === 'camp-1') {
        until(hidden);
        expect(visit()?.facilityId).toBe('farm-1');
        until(() => !!visit()?.ready);
        expect(outfit()).toBe('farmer');
      }
    }
  },
);
