import { it, expect } from 'vitest';
import {
  consumeStored,
  advance,
  createPlay,
  setWorkerTarget,
  storedQuantity,
  checkLogisticsInvariants,
  setLaborEligibility,
  type GameState,
} from 'game-core';
import { townStage } from '../apps/web-game/src/application/town';
import {
  showcaseMorningStage,
  prepareShowcaseMorning,
} from '../apps/web-game/src/dev/showcase-morning';
function setup() {
  const stage = townStage(showcaseMorningStage(), true);
  return {
    ...stage,
    initialFood: stage.initialFood.map((f) => ({ ...f, hungryAt: 10000 })),
    initialLaborEligibility: stage.initialLaborEligibility.map((e, i) => ({
      ...e,
      eligible: i < 2,
    })),
  };
}
const stock = (s: GameState) =>
  s.production.outputBuffer.find((b) => b.facilityId === 'fishery-1')?.quantity ?? 0;
function balance(s: GameState) {
  const sum = (items: readonly { resourceId: string; quantity: number }[]) =>
    items.reduce((n, a) => n + (a.resourceId === 'fish' ? a.quantity : 0), 0);
  return (
    sum(s.logistics.sources) +
    sum(s.logistics.carries) +
    sum(s.production.outputBuffer) +
    sum(s.economy.recoveries) +
    storedQuantity(s, 'fish')
  );
}
function step(s: GameState) {
  const r = advance(s, 100);
  if (!r.ok) throw Error(r.reason);
  expect(balance(r.state)).toBe(balance(s));
  expect(checkLogisticsInvariants(r.state)).toEqual([]);
  return r.state;
}
it('dispatches an eligible porter for a full workplace', () => {
  const spec = setup();
  const hire = setWorkerTarget(
    prepareShowcaseMorning(createPlay(spec, { playId: 'limited' })),
    'fishery-1',
    2,
  );
  if (!hire.ok) throw Error(hire.reason);
  let state = hire.state;
  for (let i = 0; i < 550 && stock(state) < 6; i++) state = step(state);
  expect(stock(state)).toBe(6);
  for (let i = 0; i < 15; i++) state = step(state);
  expect(stock(state)).toBe(6);
  expect(storedQuantity(state, 'fish')).toBe(0);
  const porter = spec.residents[2]!.id;
  const ready = setLaborEligibility(state, porter, true);
  if (!ready.ok) throw Error(ready.reason);
  state = ready.state;
  let sawTransfer = false,
    pickedUp = false;
  for (let i = 0; i < 500 && !pickedUp; i++) {
    state = step(state);
    if (
      state.logistics.recoveryHauls.some(
        (h) => h.transfer?.facilityId === 'fishery-1' && h.residentId === porter,
      )
    )
      sawTransfer = true;
    if (state.logistics.carries.some((c) => c.residentId === porter && c.resourceId === 'fish'))
      pickedUp = true;
  }
  expect(sawTransfer).toBe(true);
  expect(pickedUp).toBe(true);
  expect(checkLogisticsInvariants(state)).toEqual([]);
}, 30000);
it('rejects a workplace delivery without the configured output resource', () => {
  const stage = setup();
  expect(() =>
    createPlay(
      {
        ...stage,
        facilityCatalog: stage.facilityCatalog.map((f) =>
          f.kind === 'fishing-hut' ? { ...f, outputStore: undefined } : f,
        ),
      },
      { playId: 'invalid' },
    ),
  ).toThrow(/output storage/);
});

it('fishers deliver overflow directly with no porter, pause at both limits and restart', () => {
  const spec = setup();
  const stage = {
    ...spec,
    storageCatalog: spec.storageCatalog.map((s) => ({ ...s, sharedCapacityVolume: 13 })),
  };
  const hire = setWorkerTarget(
    prepareShowcaseMorning(createPlay(stage, { playId: 'overflow' })),
    'fishery-1',
    2,
  );
  if (!hire.ok) throw Error(hire.reason);
  let state = hire.state;
  let direct = false;
  for (let i = 0; i < 1200 && !storedQuantity(state, 'fish'); i++) {
    state = step(state);
    expect(stock(state)).toBeLessThanOrEqual(6);
    if (
      state.logistics.activities.some(
        (a) =>
          a.laborFacilityId === 'fishery-1' &&
          a.storageId === 'storage-1' &&
          a.phase === 'to-storage',
      )
    )
      direct = true;
  }
  expect(direct).toBe(true);
  expect(stock(state)).toBe(6);
  expect(storedQuantity(state, 'fish')).toBe(1);
  const left = state.logistics.sources
    .filter((s) => s.resourceId === 'fish')
    .map((s) => s.quantity);
  for (let i = 0; i < 25; i++) state = step(state);
  expect(
    state.logistics.sources.filter((s) => s.resourceId === 'fish').map((s) => s.quantity),
  ).toEqual(left);
  const slot = state.economy.storage[0]!.slots.find((s) => s.resourceId === 'fish')!;
  const eaten = consumeStored(state, {
    facilityId: 'storage-1',
    slotId: slot.id,
    resourceId: 'fish',
    quantity: 1,
  });
  if (!eaten.ok) throw Error(eaten.reason);
  state = eaten.state;
  for (let i = 0; i < 1500 && !storedQuantity(state, 'fish'); i++) state = step(state);
  expect(storedQuantity(state, 'fish')).toBe(1);
  expect(stock(state)).toBe(6);
}, 30000);

it('reuses the same rules for a second gathering profession and terrain', () => {
  const s = setup();
  const rename = (k: string) => (k === 'fishing-hut' ? 'salt-works' : k);
  const spec = {
    ...s,
    world: {
      ...s.world,
      terrain: s.world.terrain.map((c) => (c.kind === 'water' ? { ...c, kind: 'brine' } : c)),
    },
    facilityCatalog: s.facilityCatalog.map((f) =>
      f.kind === 'fishing-hut'
        ? {
            ...f,
            kind: 'salt-works',
            adjacentTerrain: 'brine',
            outputStore: { resourceId: 'stone', capacity: 1 },
          }
        : f,
    ),
    initialFacilities: s.initialFacilities.map((f) => ({ ...f, kind: rename(f.kind) })),
    constructionCatalog: s.constructionCatalog.map((d) => ({
      ...d,
      facilityKind: rename(d.facilityKind),
    })),
    laborCatalog: s.laborCatalog.map((d) =>
      d.facilityKind === 'fishing-hut'
        ? { ...d, facilityKind: 'salt-works', professionId: 'salt-worker' }
        : d,
    ),
    gatheringCatalog: s.gatheringCatalog.map((d) =>
      d.facilityKind === 'fishing-hut'
        ? {
            ...d,
            facilityKind: 'salt-works',
            naturalKind: 'crystal',
            resourceId: 'stone',
            connectedTerrain: 'brine',
          }
        : d,
    ),
    initialSources: s.initialSources.map((a) =>
      a.kind === 'shoal' ? { ...a, kind: 'crystal', resourceId: 'stone' } : a,
    ),
  };
  const hired = setWorkerTarget(
    prepareShowcaseMorning(createPlay(spec, { playId: 'other' })),
    'fishery-1',
    2,
  );
  if (!hired.ok) throw Error(hired.reason);
  let state = hired.state;
  for (let i = 0; i < 900 && !storedQuantity(state, 'stone'); i++) state = step(state);
  expect(stock(state)).toBe(1);
  expect(storedQuantity(state, 'stone')).toBeGreaterThan(0);
}, 30000);
