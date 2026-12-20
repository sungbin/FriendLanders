import { it, expect } from 'vitest';
import {
  advance,
  requestOutputTransfer,
  releaseInboundStorageReservation,
  advanceWithProductionTrace,
  createPlay,
  inboundCapacity,
  placeRoad,
  reserveInboundStorage,
  type GameState,
} from 'game-core';
import { cycle } from '../apps/web-game/src/dev/harness/seeds/fg07-production';
import { chooseStorage } from '../packages/game-core/src/logistics/storage-target';

function productionStage() {
  const stage = cycle.createStage();
  return {
    ...stage,
    initialFacilities: stage.initialFacilities.map((f) => ({ ...f, rotation: 0 as const })),
  };
}
function step(s: GameState, ms = 50) {
  const r = advance(s, ms);
  if (!r.ok) throw Error(r.reason);
  return r.state;
}
function working() {
  let s = cycle.setup(createPlay(productionStage(), { playId: 'hold' }));
  for (let i = 0; i < 240; i++) {
    if (s.production.work.length) return s;
    s = step(s);
  }
  throw Error('work never started');
}
const request = {
  haulTaskId: 'competing',
  facilityId: 'mill-1',
  slotId: 'mill-1:output',
  resourceId: 'plank',
  quantity: 1,
};
it('protects the full local output of an active cycle from another haul', () => {
  const s = working();
  const r = reserveInboundStorage(s, request);
  expect(r.ok).toBe(false);
  expect(inboundCapacity(s, 'mill-1', 'mill-1:output')?.availableIncomingVolume).toBe(0);
  const done = step(s);
  expect(cycle.sample(done)).toMatchObject({ work: 0, wood: 2, buffer: 1, plank: 1 });
});
function city() {
  const stage = productionStage();
  let s = createPlay(
    {
      ...stage,
      initialStorage: [],
      roadSpeedMultiplier: 2,
      initialFacilities: [
        { id: 'near', kind: 'storage', anchor: { x: 3, y: 7 }, rotation: 0 },
        { id: 'far', kind: 'storage', anchor: { x: 7, y: 4 }, rotation: 0 },
      ],
    },
    { playId: 'distance' },
  );
  for (const x of [4, 5, 6, 7]) {
    const r = placeRoad(s, { x, y: 3 });
    if (!r.ok) throw Error(r.reason);
    s = r.state;
  }
  return s;
}
it('chooses three walkable steps over four faster road steps', () => {
  const s = city();
  expect(chooseStorage(s, s.residents[0]!, 'plank', new Set())?.facilityId).toBe('near');
});
it('records the transient output and delivery in one advance without changing play', () => {
  const stage = productionStage();
  const start = cycle.setup(
    createPlay(
      { ...stage, initialStorage: [{ ...stage.initialStorage[0]!, quantity: 1 }] },
      { playId: 'trace' },
    ),
  );
  const initial = requestOutputTransfer(start, 'mill-1');
  const { result, events } = advanceWithProductionTrace(initial, 12000);
  expect(result).toEqual(advance(initial, 12000));
  expect(result.ok).toBe(true);
  expect(events.map((e) => e.kind)).toEqual(['start', 'commit', 'reserved', 'pickup', 'deposit']);
  expect(events.map((e) => e.buffer)).toEqual([0, 1, 1, 0, 0]);
  expect(new Set(events.slice(2).map((e) => e.haulTaskId)).size).toBe(1);
  expect(cycle.sample(result.state)).toMatchObject({ storedPlank: 1, wood: 0, buffer: 0 });
  expect(advanceWithProductionTrace(result.state, 0).events).toEqual([]);
});
it('rejects unreachable stores and ranks detours by reachable steps', () => {
  const stage = productionStage();
  const test = (wall: number) => {
    const terrain = stage.world.terrain.map((t, i) =>
      i % 10 === 4 && Math.floor(i / 10) < wall ? { ...t, walkable: false, buildable: false } : t,
    );
    const s = createPlay(
      {
        ...stage,
        world: { ...stage.world, terrain },
        initialStorage: [],
        initialFacilities: [
          { id: 'near', kind: 'storage', anchor: { x: 5, y: 4 }, rotation: 0 },
          { id: 'direct', kind: 'storage', anchor: { x: 3, y: 7 }, rotation: 0 },
        ],
      },
      { playId: 'detour' },
    );
    return chooseStorage(s, s.residents[0]!, 'plank', new Set())?.facilityId;
  };
  expect(test(0)).toBe('near');
  expect(test(5)).toBe('direct');
  expect(test(8)).toBe('direct');
});
it('selects the closest eligible output store or warehouse from the pickup point', () => {
  const stage = productionStage();
  for (const close of [true, false]) {
    const s = createPlay(
      {
        ...stage,
        initialStorage: [],
        initialFacilities: [
          { id: 'mill-1', kind: 'mill', anchor: { x: close ? 4 : 7, y: 4 }, rotation: 0 },
          { id: 'storage-1', kind: 'storage', anchor: { x: 5, y: 4 }, rotation: 0 },
        ],
      },
      { playId: 'eligible' },
    );
    expect(chooseStorage(s, s.residents[0]!, 'plank', new Set())?.facilityId).toBe(
      close ? 'mill-1' : 'storage-1',
    );
    expect(chooseStorage(s, s.residents[0]!, 'wood', new Set())?.facilityId).toBe('storage-1');
  }
});
it('holds the whole two-unit batch and releases the hold on completion', () => {
  const stage = productionStage();
  const recipe = {
    ...stage.productionCatalog[0]!,
    outputCapacity: 3,
    outputs: [{ resourceId: 'plank', quantity: 2 }],
  };
  let s = cycle.setup(createPlay({ ...stage, productionCatalog: [recipe] }, { playId: 'batch' }));
  for (let i = 0; i < 240 && !s.production.work.length; i++) s = step(s);
  expect(s.production.work.length).toBe(1);
  const capacity = (state: GameState) => inboundCapacity(state, 'mill-1', 'mill-1:output');
  expect(capacity(s)).toMatchObject({ reservedIncomingVolume: 2, availableIncomingVolume: 1 });
  expect(reserveInboundStorage(s, { ...request, quantity: 2 }).ok).toBe(false);
  expect(reserveInboundStorage(s, request).ok).toBe(true);
  expect(capacity(step(s))).toMatchObject({
    storedVolume: 2,
    reservedIncomingVolume: 0,
    availableIncomingVolume: 1,
  });
});

it('resumes after an unassigned inbound hold is released', () => {
  const stage = productionStage();
  const initial = cycle.setup(
    createPlay(
      { ...stage, initialStorage: [{ ...stage.initialStorage[0]!, quantity: 1 }] },
      { playId: 'external' },
    ),
  );
  const held = reserveInboundStorage(initial, request);
  if (!held.ok) throw Error(held.reason);
  expect(chooseStorage(held.state, held.state.residents[0]!, 'plank', new Set())?.facilityId).toBe(
    'storage-1',
  );
  const released = releaseInboundStorageReservation(
    held.state,
    held.state.economy.inboundReservations[0]!.reservationId,
  );
  if (!released.ok) throw Error(released.reason);
  expect(inboundCapacity(released.state, 'mill-1', 'mill-1:output')?.availableIncomingVolume).toBe(
    1,
  );
  expect(cycle.sample(step(released.state, 12000))).toMatchObject({
    wood: 0,
    buffer: 1,
    storedPlank: 0,
  });
});
