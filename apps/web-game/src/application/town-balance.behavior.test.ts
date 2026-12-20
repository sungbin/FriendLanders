import {
  advance,
  advancePlayback,
  automaticSleep,
  consumeStored,
  createPlay,
  dayPhase,
  environmentPhase,
  inboundCapacity,
  MVP_STAGE,
  placeRoad,
  playbackRate,
  plantTree,
  queryFoodResident,
  queryPlot,
  queryProductionSite,
  queryTrees,
  registerPlot,
  requestOutputTransfer,
  reserveInboundStorage,
  residentActivity,
  setDestination,
  setLaborEligibility,
  setSpeed,
  setWorkerTarget,
  sharedAvailableVolume,
  sowCrop,
  storageCapacityVolume,
  storeResource,
  storedQuantity,
} from 'game-core';
import type { GameState } from 'game-core';
import { describe, expect, it } from 'vitest';

import { townStage } from './town';
import { showcaseMorningStage } from '../dev/showcase-morning';

function town(override?: unknown, demo = false) {
  return townStage(MVP_STAGE, demo, override);
}

function play(override?: unknown, demo = false, playId = 'balance-behavior') {
  return createPlay(town(override, demo), { playId });
}

function village(override: unknown, minute: number, playId: string) {
  return createPlay(
    { ...townStage(showcaseMorningStage(), true, override), initialMinuteOfDay: minute },
    { playId },
  );
}

function tick(state: GameState, deltaMs: number) {
  const next = advance(state, deltaMs);
  if (!next.ok) throw new Error(next.reason);
  return next.state;
}

function until(state: GameState, reached: (current: GameState) => boolean, limit = 2000) {
  let current = state;
  for (let step = 0; step < limit; step += 1) {
    if (reached(current)) return current;
    current = tick(current, 50);
  }
  throw new Error('Transition not reached at minute ' + current.time.minuteOfDay);
}

function at(state: GameState, minuteOfDay: number, day = state.time.day): GameState {
  return {
    ...state,
    time: { ...state.time, day, minuteOfDay, accumulatorUnits: 0n, accumulatorFraction: 0 },
  };
}

function atAbsolute(state: GameState, absoluteMinute: number): GameState {
  const ticks = state.stage.ticksPerDay;
  return at(state, absoluteMinute % ticks, Math.floor(absoluteMinute / ticks) + 1);
}

function absoluteMinute(state: GameState) {
  return (state.time.day - 1) * state.stage.ticksPerDay + state.time.minuteOfDay;
}

function clearWarehouse(state: GameState) {
  let current = state;
  for (const slot of current.economy.storage[0]!.slots) {
    if (slot.resourceId !== null && slot.quantity > 0) {
      const cleared = consumeStored(current, {
        facilityId: 'storage-1',
        slotId: slot.id,
        resourceId: slot.resourceId,
        quantity: slot.quantity,
      });
      if (!cleared.ok) throw new Error(cleared.reason);
      current = cleared.state;
    }
  }
  return current;
}

function onlyEligible(state: GameState, ids: readonly string[]) {
  let current = state;
  for (const resident of current.residents) {
    const next = setLaborEligibility(current, resident.id, ids.includes(resident.id));
    if (!next.ok) throw new Error(next.reason);
    current = next.state;
  }
  return current;
}

function staff(state: GameState, facilityId: string, ids: readonly string[]) {
  let current = onlyEligible(state, ids);
  const staffed = setWorkerTarget(current, facilityId, 1);
  if (!staffed.ok) throw new Error(staffed.reason);
  return until(
    staffed.state,
    (next) => next.workplaceVisits?.some((visit) => visit.facilityId === facilityId && visit.ready) === true,
  );
}

function millPlay(override: unknown, minute: number, playId: string) {
  return staff(village(override, minute, playId), 'mill-1', ['miller-m', 'miller-f']);
}

function farmPlay(override: unknown, playId: string) {
  return staff(village(override, 8 * 60, playId), 'farm-1', ['farmer-m', 'farmer-f']);
}

function forestryPlay(override: unknown, playId: string) {
  return staff(village(override, 8 * 60, playId), 'forestry-office-1', ['lumber-m', 'lumber-f']);
}

function residentCell(state: GameState, id: string) {
  return state.residents.find((resident) => resident.id === id)!.cell;
}

function addWheat(state: GameState, quantity: number) {
  const stored = storeResource(state, {
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-2',
    resourceId: 'wheat',
    quantity,
  });
  if (!stored.ok) throw new Error(stored.reason);
  return stored.state;
}

describe('town balance behavior', () => {
  it('advances twice as many game minutes when the day is half as long', () => {
    const normal = play({ realSecondsPerDay: 60 }, false, 'full-day');
    const fast = play({ realSecondsPerDay: 30 }, false, 'half-day');
    const afterNormal = advance(normal, 1000);
    const afterFast = advance(fast, 1000);
    expect(afterNormal.ok && afterNormal.state.time.minuteOfDay).toBe(24);
    expect(afterFast.ok && afterFast.state.time.minuteOfDay).toBe(48);
  });

  it('uses injected work hours for commute, mill production, and the rest boundary', () => {
    const late = { workStart: '09:00', workEnd: '16:00', sleepStart: '23:00', sleepEnd: '09:00' };
    const stage = townStage(showcaseMorningStage(), true, late);
    expect(dayPhase(stage, 8 * 60 + 30)).toBe('sleep');
    expect(dayPhase(stage, 9 * 60)).toBe('work');
    expect(dayPhase(stage, 16 * 60)).toBe('rest');

    const sleeping = onlyEligible(village(late, 8 * 60 + 30, 'late-sleep'), ['miller-m', 'miller-f']);
    const staffedSleep = setWorkerTarget(sleeping, 'mill-1', 1);
    if (!staffedSleep.ok) throw new Error(staffedSleep.reason);
    const stillAsleep = tick(staffedSleep.state, 2000);
    expect(queryProductionSite(stillAsleep, 'mill-1')?.outputStored ?? 0).toBe(0);

    const working = millPlay(late, 9 * 60, 'late-shift');
    const produced = until(
      working,
      (state) => (queryProductionSite(state, 'mill-1')?.outputStored ?? 0) > 0,
    );
    expect(queryProductionSite(produced, 'mill-1')?.outputStored).toBeGreaterThan(0);
    expect(residentCell(produced, 'miller-m').x !== 14 || residentCell(produced, 'miller-f').x !== 14).toBe(
      true,
    );

    const resting = onlyEligible(village(late, 16 * 60, 'late-rest'), ['miller-m', 'miller-f']);
    const staffedRest = setWorkerTarget(resting, 'mill-1', 1);
    if (!staffedRest.ok) throw new Error(staffedRest.reason);
    const afterRest = tick(staffedRest.state, 4000);
    expect(queryProductionSite(afterRest, 'mill-1')?.outputStored ?? 0).toBe(0);
  });

  it('treats injected rest and sleep windows as the complement of work', () => {
    const stage = town({
      workStart: '09:00',
      workEnd: '16:00',
      sleepStart: '22:00',
      sleepEnd: '09:00',
    });
    expect(dayPhase(stage, 8 * 60 + 59)).toBe('sleep');
    expect(dayPhase(stage, 9 * 60)).toBe('work');
    expect(dayPhase(stage, 15 * 60 + 59)).toBe('work');
    expect(dayPhase(stage, 16 * 60)).toBe('rest');
    expect(dayPhase(stage, 21 * 60 + 59)).toBe('rest');
    expect(dayPhase(stage, 22 * 60)).toBe('sleep');
  });

  it('runs sleep at the configured automatic rate and restores the manual speed at wake', () => {
    let state = createPlay(
      { ...town({ sleepPlaybackRate: 2, sleepEnd: '08:00' }), initialMinuteOfDay: 23 * 60 },
      { playId: 'sleep-rate' },
    );
    const sped = setSpeed(state, 1);
    expect(sped.ok).toBe(true);
    if (!sped.ok) throw new Error(sped.reason);
    state = sped.state;
    expect(automaticSleep(state)).toBe(true);
    expect(playbackRate(state)).toBe(2);

    const expectedMinutes = (state.stage.ticksPerDay * 2) / state.stage.realSecondsPerDay;
    const slept = advancePlayback(state, 1000);
    expect(slept.ok).toBe(true);
    if (!slept.ok) throw new Error(slept.reason);
    expect(slept.state.time.minuteOfDay).toBe(23 * 60 + expectedMinutes);

    state = createPlay(
      { ...town({ sleepPlaybackRate: 2, sleepEnd: '08:00' }), initialMinuteOfDay: 7 * 60 + 50 },
      { playId: 'wake-rate' },
    );
    const manual = setSpeed(state, 1);
    if (!manual.ok) throw new Error(manual.reason);
    const woke = advancePlayback(manual.state, 20_000);
    expect(woke.ok).toBe(true);
    if (!woke.ok) throw new Error(woke.reason);
    expect(woke.state.time.minuteOfDay).toBeGreaterThanOrEqual(8 * 60);
    expect(automaticSleep(woke.state)).toBe(false);
    expect(playbackRate(woke.state)).toBe(1);
  });

  it('walks one open cell in the configured game minutes and halves that on a road', () => {
    const slow = createPlay(
      {
        ...town({ gameMinutesPerCell: 30, roadSpeedMultiplier: 2, life: { wanderRadius: 0 } }),
        initialMinuteOfDay: 10 * 60,
      },
      { playId: 'slow-walk' },
    );
    const started = setDestination(slow, 'resident-1', { x: 5, y: 4 });
    if (!started.ok) throw new Error(started.reason);
    const arrived = until(
      started.state,
      (state) => residentCell(state, 'resident-1').x === 5 && residentCell(state, 'resident-1').y === 4,
    );
    expect(absoluteMinute(arrived) - absoluteMinute(started.state)).toBe(30);

    let road = createPlay(
      {
        ...town({ gameMinutesPerCell: 30, roadSpeedMultiplier: 2, life: { wanderRadius: 0 } }),
        initialMinuteOfDay: 10 * 60,
      },
      { playId: 'road-walk' },
    );
    const placed = placeRoad(road, { x: 5, y: 4 });
    if (!placed.ok) throw new Error(placed.reason);
    road = placed.state;
    const roadStart = setDestination(road, 'resident-1', { x: 5, y: 4 });
    if (!roadStart.ok) throw new Error(roadStart.reason);
    const roadArrived = until(
      roadStart.state,
      (state) => residentCell(state, 'resident-1').x === 5 && residentCell(state, 'resident-1').y === 4,
    );
    expect(absoluteMinute(roadArrived) - absoluteMinute(roadStart.state)).toBe(15);
  });

  it('fills, reserves, withdraws, and marks a 301 warehouse full without touching another play', () => {
    const other = play();
    let state = clearWarehouse(play({ storage: { sharedCapacityVolume: 301 } }, false, 'cap-301'));
    const full = storeResource(state, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 301,
    });
    expect(full.ok).toBe(true);
    if (!full.ok) throw new Error(full.reason);
    state = full.state;
    expect(storedQuantity(state, 'wood')).toBe(301);
    expect(sharedAvailableVolume(state, 'storage-1')).toBe(0);
    expect(inboundCapacity(state, 'storage-1', 'storage-1:slot-2')?.availableIncomingVolume).toBe(0);
    expect(
      storeResource(state, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }).ok,
    ).toBe(false);

    const withdrawn = consumeStored(state, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    expect(withdrawn.ok).toBe(true);
    if (!withdrawn.ok) throw new Error(withdrawn.reason);
    const held = reserveInboundStorage(withdrawn.state, {
      haulTaskId: 'hold-1',
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 1,
    });
    expect(held.ok).toBe(true);
    if (!held.ok) throw new Error(held.reason);
    expect(sharedAvailableVolume(held.state, 'storage-1')).toBe(0);
    expect(storageCapacityVolume(other, 'storage-1')).toBe(
      other.stage.storageCatalog[0]?.sharedCapacityVolume,
    );
  });

  it('stops mill production when a capacity-3 buffer is full and resumes after a transfer', () => {
    let state = millPlay(
      { facilities: { 'test-mill': { outputResourceId: 'plank', outputCapacity: 3 } } },
      9 * 60,
      'mill-3',
    );
    expect(state.stage.productionCatalog[0]?.outputCapacity).toBe(3);
    const capacity = storageCapacityVolume(state, 'storage-1') ?? 0;
    const wood = storedQuantity(state, 'wood');
    const filled = storeResource(state, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: capacity - wood,
    });
    if (!filled.ok) throw new Error(filled.reason);
    state = until(
      filled.state,
      (current) => (queryProductionSite(current, 'mill-1')?.outputStored ?? 0) >= 3,
    );
    expect(queryProductionSite(state, 'mill-1')?.outputStored).toBe(3);
    const paused = tick(state, 2000);
    expect(queryProductionSite(paused, 'mill-1')?.outputStored).toBe(3);

    const freed = consumeStored(paused, {
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 4,
    });
    if (!freed.ok) throw new Error(freed.reason);
    const transferring = requestOutputTransfer(freed.state, 'mill-1');
    const cleared = until(
      transferring,
      (current) => (queryProductionSite(current, 'mill-1')?.outputStored ?? 0) < 3,
    );
    const resumed = until(
      cleared,
      (current) =>
        (queryProductionSite(current, 'mill-1')?.outputStored ?? 0) >
        (queryProductionSite(cleared, 'mill-1')?.outputStored ?? 0),
    );
    expect(queryProductionSite(resumed, 'mill-1')?.outputStored).toBeGreaterThan(
      queryProductionSite(cleared, 'mill-1')?.outputStored ?? 0,
    );
  });

  it('matures grain after the injected crop growth time', () => {
    let state = farmPlay({ crops: { grain: { growthGameMinutes: 60, yieldQuantity: 2 } } }, 'crop-60');
    const registered = registerPlot(state, { plotId: 'plot-1', x: 3, y: 3 });
    if (!registered.ok) throw new Error(registered.reason);
    const sown = sowCrop(registered.state, { plotId: 'plot-1', cropId: 'grain' });
    if (!sown.ok) throw new Error(sown.reason);
    state = until(sown.state, (current) => queryPlot(current, 'plot-1')?.phase === 'growing');
    const sownAt = queryPlot(state, 'plot-1')!.sownAt!;
    const early = tick(atAbsolute(state, sownAt + 59), 1);
    expect(queryPlot(early, 'plot-1')?.phase).toBe('growing');
    const mature = tick(atAbsolute(state, sownAt + 60), 1);
    expect(queryPlot(mature, 'plot-1')?.phase).toBe('mature');
    expect(queryPlot(mature, 'plot-1')?.expectedYield).toBe(2);
  });

  it('finishes till and sow sooner when those field times are shortened', () => {
    const prepare = (state: GameState) => {
      const registered = registerPlot(state, { plotId: 'plot-1', x: 3, y: 3 });
      if (!registered.ok) throw new Error(registered.reason);
      const sown = sowCrop(registered.state, { plotId: 'plot-1', cropId: 'grain' });
      if (!sown.ok) throw new Error(sown.reason);
      return sown.state;
    };
    const slowGrowing = until(
      prepare(farmPlay({ fieldTillGameMinutes: 60, fieldSowGameMinutes: 60 }, 'field-60')),
      (state) => queryPlot(state, 'plot-1')?.phase === 'growing',
    );
    const fastGrowing = until(
      prepare(farmPlay({ fieldTillGameMinutes: 10, fieldSowGameMinutes: 10 }, 'field-10')),
      (state) => queryPlot(state, 'plot-1')?.phase === 'growing',
    );
    expect(queryPlot(fastGrowing, 'plot-1')?.sownAt).toBeLessThan(queryPlot(slowGrowing, 'plot-1')!.sownAt!);
  });

  it('ripens a fruit tree and regenerates fruit on the injected timers', () => {
    const fruit = {
      trees: {
        fruit: {
          growthGameMinutes: 30,
          woodQuantity: 1,
          fruitQuantity: 1,
          fruitRegenGameMinutes: 40,
        },
      },
    };
    let state = forestryPlay(fruit, 'fruit-30');
    const planted = plantTree(state, { x: 5, y: 4, speciesId: 'fruit' });
    if (!planted.ok) throw new Error(planted.reason);
    state = until(planted.state, (current) => queryTrees(current)[0]?.phase === 'growing');
    const plantedAt = queryTrees(state)[0]!.plantedAt;
    const growing = tick(atAbsolute(state, plantedAt + 29), 1);
    expect(queryTrees(growing)[0]?.phase).toBe('growing');
    const mature = tick(atAbsolute(state, plantedAt + 30), 1);
    expect(queryTrees(mature)[0]?.phase).toBe('mature');
    expect(queryTrees(mature)[0]?.fruitReady).toBe(true);

    let foodState = village(
      {
        ...fruit,
        food: { satietyGameMinutes: { apple: 30 } },
      },
      8 * 60,
      'fruit-eat',
    );
    foodState = {
      ...foodState,
      food: {
        ...foodState.food,
        residents: foodState.food.residents.map((resident) => ({
          ...resident,
          hungryAt: 8 * 60,
          lastMealAt: 0,
        })),
      },
    };
    foodState = clearWarehouse(foodState);
    foodState = staff(foodState, 'forestry-office-1', ['lumber-m', 'lumber-f']);
    const fruitPlant = plantTree(foodState, { x: 5, y: 4, speciesId: 'fruit' });
    if (!fruitPlant.ok) throw new Error(fruitPlant.reason);
    foodState = until(
      fruitPlant.state,
      (current) =>
        queryTrees(current)[0]?.phase === 'mature' && queryTrees(current)[0]?.fruitReady === true,
    );
    foodState = until(foodState, (current) => queryTrees(current)[0]?.fruitReady === false);
    const readyAt = foodState.forestry.trees[0]!.fruitReadyAt!;
    expect(queryTrees(atAbsolute(foodState, readyAt - 1))[0]?.fruitReady).toBe(false);
    expect(queryTrees(atAbsolute(foodState, readyAt))[0]?.fruitReady).toBe(true);
  });

  it('keeps wheat satiety for the injected minutes after a meal', () => {
    let state = addWheat(
      village({ food: { satietyGameMinutes: { wheat: 30 } } }, 8 * 60, 'satiety-30'),
      8,
    );
    state = {
      ...state,
      food: {
        ...state.food,
        residents: state.food.residents.map((resident) => ({
          ...resident,
          hungryAt: 8 * 60,
          lastMealAt: 0,
        })),
      },
    };
    expect(state.stage.foodCatalog.find((food) => food.resourceId === 'wheat')?.satietyGameMinutes).toBe(
      30,
    );
    state = until(state, (current) =>
      current.food.residents.some((resident) => resident.lastMealAt >= 8 * 60),
    );
    const fed = state.food.residents.find((resident) => resident.lastMealAt >= 8 * 60)!;
    expect(fed.hungryAt - fed.lastMealAt).toBe(30);
    expect(queryFoodResident(state, fed.residentId)?.status).toBe('satiated');
  });

  it('does not start a meal when meal quantity is injected as zero', () => {
    let state = addWheat(village({ food: { mealQuantity: 0 } }, 8 * 60, 'meal-0'), 8);
    state = {
      ...state,
      food: {
        ...state.food,
        residents: state.food.residents.map((resident) => ({
          ...resident,
          hungryAt: 8 * 60,
          lastMealAt: 0,
        })),
      },
    };
    const later = tick(state, 8000);
    expect(later.food.residents.every((resident) => resident.lastMealAt === 0)).toBe(true);
    expect(storedQuantity(later, 'wheat')).toBe(storedQuantity(state, 'wheat'));
  });

  it('keeps wander radius 0 from starting a wander and lets radius 4 wander in rest', () => {
    const quiet = village(
      { life: { wanderRadius: 0, wanderWaitMinutes: 0, earlyReturnPermille: 0 } },
      18 * 60,
      'no-wander',
    );
    const roaming = village(
      { life: { wanderRadius: 4, wanderWaitMinutes: 0, earlyReturnPermille: 0 } },
      18 * 60,
      'wander',
    );
    const quietLater = tick(quiet, 4000);
    const roamingLater = until(roaming, (state) =>
      state.residents.some((resident) => residentActivity(state, resident) === 'wandering'),
    );
    expect(
      quietLater.residents.every((resident) => residentActivity(quietLater, resident) !== 'wandering'),
    ).toBe(true);
    expect(
      roamingLater.residents.some(
        (resident) => residentActivity(roamingLater, resident) === 'wandering',
      ),
    ).toBe(true);
  });

  it('sends residents home at rest start when early return is certain', () => {
    const stay = village(
      { life: { earlyReturnPermille: 0, wanderRadius: 4 } },
      17 * 60,
      'early-0',
    );
    const home = village(
      { life: { earlyReturnPermille: 1000, wanderRadius: 4 } },
      17 * 60,
      'early-1000',
    );
    const stayLater = tick(stay, 2000);
    const homeLater = until(home, (state) =>
      state.residents.some(
        (resident) =>
          resident.homeFacilityId !== null &&
          (residentActivity(state, resident) === 'returning' ||
            residentActivity(state, resident) === 'indoor-sleep'),
      ),
    );
    expect(
      stayLater.residents.every((resident) => residentActivity(stayLater, resident) !== 'returning'),
    ).toBe(true);
    expect(
      homeLater.residents.some(
        (resident) =>
          resident.homeFacilityId !== null &&
          (residentActivity(homeLater, resident) === 'returning' ||
            residentActivity(homeLater, resident) === 'indoor-sleep'),
      ),
    ).toBe(true);
  });

  it('ripens a pine on the injected tree growth time', () => {
    let state = forestryPlay(
      {
        trees: {
          pine: {
            growthGameMinutes: 20,
            woodQuantity: 3,
            fruitQuantity: 0,
            fruitRegenGameMinutes: 0,
          },
        },
      },
      'pine-20',
    );
    const planted = plantTree(state, { x: 5, y: 4, speciesId: 'pine' });
    if (!planted.ok) throw new Error(planted.reason);
    state = until(planted.state, (current) => queryTrees(current)[0]?.phase === 'growing');
    const plantedAt = queryTrees(state)[0]!.plantedAt;
    expect(queryTrees(state)[0]?.expectedWood).toBe(3);
    const growing = tick(atAbsolute(state, plantedAt + 19), 1);
    expect(queryTrees(growing)[0]?.phase).toBe('growing');
    const mature = tick(atAbsolute(state, plantedAt + 20), 1);
    expect(queryTrees(mature)[0]?.phase).toBe('mature');
  });

  it('uses injected daylight hours for the environment phase', () => {
    const stage = town({ daylightStart: '08:00', daylightEnd: '18:00' });
    expect(environmentPhase(stage, 7 * 60 + 59)).toBe('night');
    expect(environmentPhase(stage, 8 * 60)).toBe('day');
    expect(environmentPhase(stage, 17 * 60 + 59)).toBe('day');
    expect(environmentPhase(stage, 18 * 60)).toBe('night');
  });

  it('accepts only the injected speed list', () => {
    const state = play({ speeds: [1, 2, 4, 8], defaultSpeed: 1 });
    expect(setSpeed(state, 8).ok).toBe(true);
    expect(setSpeed(play(), 8).ok).toBe(false);
  });
});
