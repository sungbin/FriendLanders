import {
  cancelTargets,
  advance,
  createPlay,
  harvestCrop,
  pause,
  placeFacility,
  placePot,
  placeRoad,
  plantSeedling,
  realMillisecondsUntil,
  registerPlot,
  requestOutputTransfer,
  resume,
  setWorkerTarget,
  sowCrop,
  sowPot,
  storedQuantity,
  type CommandResult,
  type GameState,
} from 'game-core';
import { baseTownStage } from '../application/town';
import { showcaseMorningStage } from './showcase-morning';

export const TEN = 'village-ten';
export function tenStage() {
  const stage = baseTownStage(showcaseMorningStage(), true);
  return {
    ...stage,
    stageId: TEN,
    // Finish sowing before the farmer's meal so both plots are visible at noon.
    fieldTillGameMinutes: 15,
    fieldSowGameMinutes: 15,
    gameMinutesPerCell: 5,
    initialFood: stage.residents.map((r, i) => ({
      residentId: r.id,
      lastMealAt: 480,
      hungryAt: r.id === 'farmer-m' ? 660 : 650 + i * 17,
    })),
    initialStorage: [
      ...stage.initialStorage,
      { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'food', quantity: 38 },
    ],
    initialSources: stage.initialSources.map((s) =>
      s.kind === 'rock' ? { ...s, unitsPerStone: 2 } : s,
    ),
  };
}
function ok(r: CommandResult | ReturnType<typeof advance>) {
  if (!r.ok) throw Error('Village 10: ' + r.reason);
  return r.state;
}
export function prepareTen(s: GameState = createPlay(tenStage(), { playId: 'village-10' })) {
  for (const post of ['workshop-1', 'mill-1', 'camp-1', 'farm-1', 'quarry-1', 'forestry-office-1'])
    s = ok(setWorkerTarget(s, post, 1));
  s = ok(placeRoad(s, { x: 6, y: 5 }));
  s = ok(placeFacility(s, { kind: 'simple-facility', anchor: { x: 7, y: 9 }, rotation: 0 }));
  for (const x of [3, 4]) {
    const plotId = 'grain-' + x;
    s = ok(registerPlot(s, { plotId, x, y: 3 }));
    s = ok(sowCrop(s, { plotId, cropId: 'grain' }));
  }
  for (const x of [14, 15]) {
    const id = 'pot-' + x;
    s = placePot(s, { id, x, y: 1, phase: 'empty', speciesId: null, sownAt: null });
    s = ok(sowPot(s, id, 'pine'));
  }
  return s;
}
// Submit orders at fixed clock times, never synthesize a delivery or growth state.
function orders(s: GameState) {
  // The village requests six planks for its warehouse. Local stock otherwise stays at the mill.
  if (
    s.time.minuteOfDay === 600 &&
    s.labor.facilities.some((f) => f.facilityId === 'mill-1' && f.generalAssignedIds.length)
  )
    for (let i = 0; i < 6; i++) s = requestOutputTransfer(s, 'mill-1');
  for (const plot of s.agriculture.plots)
    if (plot.phase === 'mature' && !s.agriculture.tasks.some((t) => t.plotId === plot.id))
      s = ok(harvestCrop(s, plot.id));
  for (const pot of s.nursery?.pots ?? [])
    if (pot.phase === 'ready' && !s.nursery?.tasks.some((t) => t.potId === pot.id))
      s = ok(plantSeedling(s, pot.id, pot.x, 9));
  return s;
}
export function advanceTen(state: GameState, ms: number) {
  if (state.time.paused || ms <= 0) return state;
  let s = state;
  while (ms > 0) {
    const mark = [600, 720, 840, 960].find((m) => s.time.day === 1 && s.time.minuteOfDay < m);
    const gap = mark === undefined ? null : realMillisecondsUntil(s, 1, mark);
    const step = gap === null ? ms : Math.min(ms, gap);
    if (step <= 0) throw Error('Invalid time slice');
    s = ok(advance(s, step));
    ms -= step;
    if (mark !== undefined && s.time.minuteOfDay >= mark) s = orders(s);
  }
  return s;
}
export function nextTen(s: GameState) {
  const { day, minuteOfDay } = s.time;
  const next = [600, 720, 770, 840, 1020, 1260, 1380].find((m) => m > minuteOfDay);
  const ms = realMillisecondsUntil(s, next === undefined ? day + 1 : day, next ?? 0);
  return ok(pause(advanceTen(ok(resume(s)), ms ?? 0)));
}
export function tenStats(s: GameState) {
  const pots = s.nursery?.pots ?? [];
  return {
    wood: storedQuantity(s, 'wood'),
    food: storedQuantity(s, 'food'),
    stone: storedQuantity(s, 'stone'),
    plank: storedQuantity(s, 'plank'),
    roads: s.construction.roads.length,
    sites: s.construction.orders.length,
    grain: s.agriculture.plots.filter((p) => p.phase === 'mature').length,
    trees: s.forestry.trees.length,
    pots: pots.map((p) => p.phase),
    carried: s.nursery?.carries.length ?? 0,
    sleep: s.life.residents.filter((r) => r.kind === 'indoor-sleep' || r.kind === 'outdoor-sleep')
      .length,
    units: s.behavior?.activeUnits.map((u) => u.kind) ?? [],
  };
}
export function tenCase(which: string) {
  const stage = tenStage();
  if (which === 'night') {
    const night = {
      ...stage,
      initialMinuteOfDay: 1379,
      gameMinutesPerCell: 20,
      housingCatalog: [{ facilityKind: 'simple-facility', residentCapacity: 2 }],
      residents: stage.residents.map((r, i) => ({ ...r, x: i + 6, y: 10 })),
      initialFood: stage.residents.map((r) => ({
        residentId: r.id,
        hungryAt: 1920,
        lastMealAt: 1379,
      })),
    };
    return ok(pause(createPlay(night, { playId: 'ten-night' })));
  }
  if (which === 'full') {
    const full = {
      ...stage,
      initialStorage: ['wood', 'food', 'stone', 'plank'].map((resourceId, i) => ({
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-' + (i + 1),
        resourceId,
        quantity: 40,
      })),
      initialFood: stage.residents.map((r) => ({
        residentId: r.id,
        hungryAt: 1920,
        lastMealAt: 480,
      })),
    };
    let s = createPlay(full, { playId: 'ten-full' });
    for (const id of ['quarry-1', 'camp-1']) s = ok(setWorkerTarget(s, id, 1));
    return ok(pause(advanceTen(s, 5000)));
  }
  if (which === 'cancel') {
    let s = ok(setWorkerTarget(createPlay(stage, { playId: 'ten-cancel' }), 'workshop-1', 1));
    s = ok(placeFacility(s, { kind: 'simple-facility', anchor: { x: 7, y: 9 }, rotation: 0 }));
    for (let i = 0; i < 360 && !s.constructionProgress.carries.length; i++) s = advanceTen(s, 25);
    const order = s.construction.orders.find(
      (o) => o.id === s.constructionProgress.carries[0]?.orderId,
    );
    if (!order) throw Error('No material in transit');
    const cancelled = cancelTargets(s, [
      { id: order.id, type: 'order', x: order.anchor.x, y: order.anchor.y },
    ]);
    if (!cancelled) throw Error('Cancel failed');
    return ok(pause(cancelled));
  }
  return ok(pause(prepareTen()));
}
