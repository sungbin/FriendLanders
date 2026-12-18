import { describe, expect, it } from 'vitest';

import { totalQuantity } from '../economy/query';
import { setWorkerTarget } from '../labor/commands';
import { setDestination } from '../resident/commands';
import { advance } from '../time/advance';
import { pause, setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { queryDeceased, queryFoodResident } from './sources';

function world(): WorldDefinition {
  const width = 12;
  const height = 8;

  return {
    width,
    height,
    cellSize: 1,
    terrain: Array.from({ length: width * height }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function stage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'food-fixture',
    world: world(),
    facilityCatalog: [
      { kind: 'pantry', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'pantry-1', kind: 'pantry', anchor: { x: 4, y: 2 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 0, y: 2 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 1 }],
    resourceCatalog: [
      { id: 'food', unitVolume: 1 },
      { id: 'ration', unitVolume: 1 },
      { id: 'stone', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 2,
        slotCapacityVolume: 40,
        allowedResourceIds: ['food', 'ration', 'stone'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'ration', quantity: 2 },
    ],
    initialOutputBuffer: [
      { facilityId: 'pantry-1', resourceId: 'food', quantity: 1 },
      { facilityId: 'pantry-1', resourceId: 'stone', quantity: 1 },
    ],
    foodCatalog: [
      { resourceId: 'food', satietyGameMinutes: 2 },
      { resourceId: 'ration', satietyGameMinutes: 50 },
    ],
    mealQuantity: 1,
    laborCatalog: [{ facilityKind: 'pantry', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function at(state: GameState, minuteOfDay: number, day = 1): GameState {
  return {
    ...state,
    time: { ...state.time, day, minuteOfDay, accumulatorUnits: 0n, accumulatorFraction: 0 },
  };
}

describe('resident food', () => {
  it('leaves the MVP city without food behavior', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    expect(mvp.stage.foodCatalog).toEqual([]);
    expect(mvp.food.residents).toEqual([]);
    expect(totalQuantity(mvp, 'wood')).toBe(24);
    expect(totalQuantity(mvp, 'stone')).toBe(16);
    expect(totalQuantity(mvp, 'food')).toBe(8);

    const later = advance(mvp, 20_000).state;
    expect(later.food.residents).toEqual([]);
    expect(later.food.deceased).toEqual([]);
    expect(totalQuantity(later, 'wood')).toBe(24);
    expect(totalQuantity(later, 'food')).toBe(8);
  });

  it('eats the nearer output food and leaves other goods in place', () => {
    const started = at(play(), 8 * 60);
    expect(queryFoodResident(started, 'resident-1')?.status).toBe('hungry');
    expect(totalQuantity(started, 'food')).toBe(1);

    const eaten = advance(started, 1).state;
    expect(totalQuantity(eaten, 'food')).toBe(0);
    expect(totalQuantity(eaten, 'stone')).toBe(1);
    expect(totalQuantity(eaten, 'ration')).toBe(2);
    expect(eaten.production.outputBuffer).toEqual([
      { facilityId: 'pantry-1', resourceId: 'stone', quantity: 1 },
    ]);
    const view = queryFoodResident(eaten, 'resident-1');
    expect(view?.status).toBe('satiated');
    expect(view?.lastMealAt).toBe(8 * 60);
    expect(view?.hungryAt).toBe(8 * 60 + 2);
  });

  it('prefers the nearer food over a farther meal with longer satiety', () => {
    const eaten = advance(at(play(), 8 * 60), 1).state;
    expect(eaten.economy.storage[0]?.slots[0]?.quantity).toBe(2);
    expect(queryFoodResident(eaten, 'resident-1')?.hungryAt).toBe(8 * 60 + 2);
  });

  it('does not change totals while walking and then reduces storage once', () => {
    const walking = at(
      play(
        stage({
          initialOutputBuffer: [],
          residents: [{ id: 'resident-1', x: 1, y: 1 }],
        }),
      ),
      8 * 60,
    );
    const step = advance(walking, 1).state;
    expect(step.food.tasks).toHaveLength(1);
    expect(totalQuantity(step, 'ration')).toBe(2);
    expect(queryFoodResident(step, 'resident-1')?.status).toBe('seeking');

    const arrived = advance(step, 2_500).state;
    expect(totalQuantity(arrived, 'ration')).toBe(1);
    expect(arrived.food.tasks).toEqual([]);
    expect(queryFoodResident(arrived, 'resident-1')?.hungryAt).toBe(
      (queryFoodResident(arrived, 'resident-1')?.lastMealAt ?? 0) + 50,
    );
  });

  it('releases a meal when the stock is taken and does not go negative', () => {
    const definition = stage({
      initialOutputBuffer: [],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 1 },
      ],
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 2 }],
      residents: [
        { id: 'resident-1', x: 0, y: 1 },
        { id: 'resident-2', x: 3, y: 2 },
      ],
    });
    const started = at(play(definition), 8 * 60);
    const first = advance(started, 1).state;
    expect(totalQuantity(first, 'food')).toBe(0);
    expect(queryFoodResident(first, 'resident-1')?.lastMealAt).toBe(8 * 60);

    const second = advance(first, 5_000).state;
    expect(totalQuantity(second, 'food')).toBe(0);
    expect(queryFoodResident(second, 'resident-2')?.status).toBe('no-supply');
    expect(queryFoodResident(second, 'resident-2')?.lastMealAt).toBe(0);
    expect(second.food.tasks).toEqual([]);
  });

  it('gives the last unit to the earlier resident id', () => {
    const started = at(
      play(
        stage({
          initialOutputBuffer: [],
          initialStorage: [
            {
              facilityId: 'storage-1',
              slotId: 'storage-1:slot-1',
              resourceId: 'food',
              quantity: 1,
            },
          ],
          foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 2 }],
          residents: [
            { id: 'resident-2', x: 1, y: 2 },
            { id: 'resident-1', x: 0, y: 1 },
          ],
        }),
      ),
      8 * 60,
    );
    const eaten = advance(started, 1).state;
    expect(queryFoodResident(eaten, 'resident-1')?.status).toBe('satiated');
    expect(queryFoodResident(eaten, 'resident-2')?.lastMealAt).toBe(0);
    expect(totalQuantity(eaten, 'food')).toBe(0);
  });

  it('does not search again while edible stock is unchanged', () => {
    const started = at(play(stage({ initialOutputBuffer: [], initialStorage: [] })), 8 * 60);
    const blocked = advance(started, 1).state;
    expect(queryFoodResident(blocked, 'resident-1')?.status).toBe('no-supply');
    const marked = blocked.food.residents[0]?.supplyMark;
    const again = advance(blocked, 1_250).state;
    expect(again.food.residents[0]?.supplyMark).toBe(marked);
    expect(again.food.tasks).toEqual([]);
  });

  it('does not start a meal for a resident who is already carrying goods', () => {
    const started = at(play(), 8 * 60);
    const carrying: GameState = {
      ...started,
      logistics: {
        ...started.logistics,
        carries: [{ residentId: 'resident-1', resourceId: 'stone', quantity: 1 }],
        activities: [
          {
            id: 'haul-carry',
            residentId: 'resident-1',
            laborFacilityId: 'pantry-1',
            phase: 'to-storage',
            sourceId: 'source-1',
            storageId: 'storage-1',
            slotId: 'storage-1:slot-1',
            approach: { x: 1, y: 1 },
            remainingUnits: 0n,
            remainingFraction: 0,
          },
        ],
      },
    };
    const later = advance(carrying, 2_500).state;
    expect(totalQuantity(later, 'food')).toBe(1);
    expect(later.logistics.carries).toEqual(carrying.logistics.carries);
    expect(later.food.tasks).toEqual([]);
  });

  it('keeps the labor assignment after eating', () => {
    const assigned = setWorkerTarget(at(play(), 8 * 60), 'pantry-1', 1);
    if (!assigned.ok) {
      throw new Error(assigned.reason);
    }

    const eaten = advance(assigned.state, 1).state;
    expect(eaten.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
    expect(queryFoodResident(eaten, 'resident-1')?.status).toBe('satiated');
  });

  it('stops a meal walk at 23:00 and does not eat overnight', () => {
    const started = at(
      play(
        stage({
          initialOutputBuffer: [],
          residents: [{ id: 'resident-1', x: 3, y: 2 }],
        }),
      ),
      22 * 60,
    );
    const night = advance(started, 2_500).state;
    expect(night.time.minuteOfDay).toBe(23 * 60);
    // FL-REQ-WORK-UNIT v0.2 I1. A meal already walking finishes. Another meal does not start.
    expect(night.food.tasks).toEqual([]);
    expect(totalQuantity(night, 'ration')).toBe(1);
    expect(night.residents[0]?.status).toBe('idle');

    const later = advance(night, 2_500).state;
    expect(later.time.minuteOfDay).toBe(0);
    expect(totalQuantity(later, 'ration')).toBe(1);
    expect(queryDeceased(later)).toEqual([]);
  });

  it('judges starvation only when an 08:00 boundary is reached', () => {
    const doomed = at(
      play(
        stage({
          initialOutputBuffer: [],
          initialStorage: [],
          initialDay: 4,
          initialMinuteOfDay: 7 * 60 + 59,
          initialFood: [{ residentId: 'resident-1', hungryAt: 0, lastMealAt: 0 }],
        }),
      ),
      7 * 60 + 59,
      4,
    );
    const before = advance(doomed, 1).state;
    expect(before.time.minuteOfDay).toBe(7 * 60 + 59);
    expect(before.residents).toHaveLength(1);
    expect(totalQuantity(before, 'food')).toBe(0);

    const morning = advance(before, 42).state;
    expect(morning.time.minuteOfDay).toBe(8 * 60);
    expect(morning.residents).toEqual([]);
    expect(queryDeceased(morning)).toEqual([{ residentId: 'resident-1', cause: 'starvation' }]);
    expect(queryFoodResident(morning, 'resident-1')).toBeNull();
  });

  it('AC-33 AC-34 stays hungry for less than three days and clears that count after eating', () => {
    const unmet = at(
      play(
        stage({
          initialOutputBuffer: [],
          initialStorage: [],
          initialDay: 4,
          initialMinuteOfDay: 7 * 60 + 59,
          initialFood: [{ residentId: 'resident-1', hungryAt: 0, lastMealAt: 8 * 60 }],
        }),
      ),
      7 * 60 + 59,
      4,
    );
    expect(advance(unmet, 1).state.residents).toHaveLength(1);
    expect(advance(unmet, 42).state.residents).toEqual([]);

    const served = at(
      play(
        stage({
          initialOutputBuffer: [],
          initialStorage: [
            {
              facilityId: 'storage-1',
              slotId: 'storage-1:slot-1',
              resourceId: 'food',
              quantity: 1,
            },
          ],
          residents: [{ id: 'resident-1', x: 0, y: 1 }],
          initialDay: 3,
          initialMinuteOfDay: 8 * 60,
          initialFood: [{ residentId: 'resident-1', hungryAt: 0, lastMealAt: 8 * 60 }],
        }),
      ),
      8 * 60,
      3,
    );
    const eaten = advance(served, 1).state;
    expect(queryFoodResident(eaten, 'resident-1')?.lastMealAt).toBeGreaterThan(8 * 60);
    const cleared = advance(at(eaten, 7 * 60 + 59, 4), 42).state;
    expect(cleared.time).toMatchObject({ day: 4, minuteOfDay: 8 * 60 });
    expect(cleared.residents).toHaveLength(1);
    expect(queryDeceased(cleared)).toEqual([]);
  });

  it('lets a recent meal survive the next 08:00 and then eat', () => {
    const recent = at(
      play(
        stage({
          initialDay: 1,
          initialMinuteOfDay: 7 * 60 + 59,
          initialFood: [{ residentId: 'resident-1', hungryAt: 0, lastMealAt: 8 * 60 }],
        }),
      ),
      7 * 60 + 59,
    );
    const morning = advance(recent, 42).state;
    expect(morning.residents.map((resident) => resident.id)).toEqual(['resident-1']);
    expect(totalQuantity(morning, 'food')).toBe(0);
    expect(queryFoodResident(morning, 'resident-1')?.lastMealAt).toBe(8 * 60);
  });

  it('feeds a resident under the same meal rule', () => {
    const started = at(
      play(
        stage({
          residents: [{ id: 'hero-1', x: 4, y: 1 }],
          initialLaborEligibility: [{ residentId: 'hero-1', eligible: true }],
        }),
      ),
      8 * 60,
    );
    expect(queryFoodResident(started, 'hero-1')?.status).toBe('hungry');
    const eaten = advance(started, 1).state;
    expect(totalQuantity(eaten, 'food')).toBe(0);
    expect(queryFoodResident(eaten, 'hero-1')).toMatchObject({
      status: 'satiated',
      lastMealAt: 8 * 60,
    });
  });

  it('keeps a dead resident carry in the total without delivering it', () => {
    const started = at(
      play(
        stage({
          initialOutputBuffer: [],
          initialStorage: [],
          initialDay: 4,
          initialMinuteOfDay: 7 * 60,
          initialFood: [{ residentId: 'resident-1', hungryAt: 0, lastMealAt: 0 }],
        }),
      ),
      7 * 60,
      4,
    );
    const carrying: GameState = {
      ...started,
      logistics: {
        ...started.logistics,
        carries: [{ residentId: 'resident-1', resourceId: 'stone', quantity: 1 }],
      },
    };
    const dead = advance(carrying, 2_500).state;
    expect(dead.residents).toEqual([]);
    expect(dead.logistics.carries).toEqual([]);
    expect(dead.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: 'stone', quantity: 1, x: 4, y: 1 }),
    ]);
    expect(totalQuantity(dead, 'stone')).toBe(1);
    const next = advance(dead, 2_500).state;
    expect(next.logistics.carries).toEqual([]);
    expect(next.economy.recoveries).toEqual(dead.economy.recoveries);
    expect(totalQuantity(next, 'stone')).toBe(1);
  });

  it('matches one long advance with split advances when nobody is eating', () => {
    const mvp = createPlay(MVP_STAGE, { playId: 'mvp' });
    const moving = {
      ...mvp,
      time: { ...mvp.time, minuteOfDay: 22 * 60 },
    };
    const sent = setDestinationSafe(moving, 'resident-1', { x: 10, y: 10 });
    const once = advance(sent, 27_500).state;
    const split = advance(advance(sent, 13_750).state, 13_750).state;
    expect(split.residents.map((resident) => resident.cell)).toEqual(
      once.residents.map((resident) => resident.cell),
    );
    expect(split.time.day).toBe(once.time.day);
    expect(split.time.minuteOfDay).toBe(once.time.minuteOfDay);
    expect(totalQuantity(split, 'wood')).toBe(totalQuantity(once, 'wood'));
  });

  it('pauses meal progress and keeps the same game time across speeds', () => {
    const started = at(
      play(stage({ initialOutputBuffer: [], residents: [{ id: 'resident-1', x: 2, y: 2 }] })),
      8 * 60,
    );
    const paused = pause(advance(started, 1).state);
    if (!paused.ok) {
      throw new Error(paused.reason);
    }
    const held = advance(paused.state, 5_000).state;
    expect(held.time).toBe(paused.state.time);
    expect(totalQuantity(held, 'ration')).toBe(2);

    const slow = setSpeed(started, 1);
    const fast = setSpeed(started, 2);
    if (!slow.ok || !fast.ok) {
      throw new Error('speed');
    }
    expect(advance(slow.state, 1_250).state.time.minuteOfDay).toBe(
      advance(fast.state, 625).state.time.minuteOfDay,
    );
  });
});

function setDestinationSafe(
  state: GameState,
  residentId: string,
  cell: { x: number; y: number },
): GameState {
  const result = setDestination(state, residentId, cell);

  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}
