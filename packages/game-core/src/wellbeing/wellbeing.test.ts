import { describe, expect, it } from 'vitest';

import { advance } from '../time/advance';
import { setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { settleHealth } from './health';
import { effectiveBirthProbability, queryHappiness, queryVillageStats } from './query';
import { DEFAULT_HAPPINESS_SETTINGS } from './settings';

function world(): WorldDefinition {
  return {
    width: 8,
    height: 8,
    cellSize: 1,
    terrain: Array.from({ length: 64 }, () => ({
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
    stageId: 'wellbeing-fixture',
    world: world(),
    initialMinuteOfDay: 7 * 60,
    initialFacilities: [],
    initialStorage: [],
    storageCatalog: [],
    facilityCatalog: [{ kind: 'house', width: 1, depth: 1, rotationAllowed: false }],
    residents: [
      { id: 'woman', x: 2, y: 2, sex: 'female' },
      { id: 'man', x: 3, y: 2, sex: 'male' },
    ],
    housingCatalog: [{ facilityKind: 'house', residentCapacity: 4 }],
    birthChancePerDay: 1,
    agingDeathChancePerDay: 0,
    populationSeed: 1,
    maxBirthsPerJudgment: 1,
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);
  if (!stepped.ok) throw new Error(stepped.reason);
  return stepped.state;
}

describe('village stats and happiness', () => {
  it('only counts eligible workers when no workplace exists', () => {
    const state = play();
    expect(
      queryVillageStats({ ...state, labor: { ...state.labor, facilities: [], eligibility: [] } })
        .unassigned,
    ).toBe(0);
  });
  it('scores an empty village at the configured empty value', () => {
    const empty = play(stage({ residents: [] }));
    const stats = queryVillageStats(empty);
    expect(stats.population).toBe(0);
    expect(stats.happiness).toBe(DEFAULT_HAPPINESS_SETTINGS.emptyVillageScore);
    expect(stats.happinessCategories).toEqual({
      housing: 100,
      population: 100,
      satiety: 100,
    });
    expect(stats.averageHealth).toBe(100);
  });

  it('uses the housed resident ratio and does not punish a first child in a small village', () => {
    const housed = play(
      stage({
        initialFacilities: [{ id: 'house-1', kind: 'house', anchor: { x: 1, y: 1 }, rotation: 0 }],
      }),
    );
    expect(queryVillageStats(housed)).toMatchObject({
      houses: 1,
      housingCapacity: 4,
      housed: 2,
      homeless: 0,
    });
    expect(queryHappiness(housed).categories.housing).toBe(100);

    const mixed = play(
      stage({
        adultAtMinute: 1_000,
        residents: [
          { id: 'woman', x: 2, y: 2, sex: 'female', bornAtMinute: -2_000 },
          { id: 'man', x: 3, y: 2, sex: 'male', bornAtMinute: -2_000 },
          { id: 'child', x: 4, y: 2, sex: 'female', bornAtMinute: 0 },
        ],
      }),
    );
    expect(queryHappiness(mixed).categories.population).toBeGreaterThanOrEqual(80);
  });

  it('keeps birth chance inside 0 through 1 after the happiness multiplier', () => {
    const happy = play(
      stage({
        initialFacilities: [{ id: 'house-1', kind: 'house', anchor: { x: 1, y: 1 }, rotation: 0 }],
        birthChancePerDay: 1,
      }),
    );
    expect(queryHappiness(happy).overall).toBeGreaterThanOrEqual(90);
    expect(effectiveBirthProbability(happy)).toBe(1);

    const low = play(stage({ birthChancePerDay: 1 }));
    expect(queryHappiness(low).categories.housing).toBe(0);
    expect(effectiveBirthProbability(low)).toBeLessThanOrEqual(1);
    expect(effectiveBirthProbability(low)).toBeGreaterThanOrEqual(0);
  });
});

describe('daily health', () => {
  it('starts at 100, settles once per morning, and matches 1x and 4x', () => {
    const started = play(
      stage({
        initialFacilities: [{ id: 'house-1', kind: 'house', anchor: { x: 1, y: 1 }, rotation: 0 }],
      }),
    );
    expect(started.health?.residents.every((record) => record.health === 100)).toBe(true);

    const morning = tick(started, 3_000);
    expect(morning.time.day).toBe(1);
    expect(morning.time.minuteOfDay).toBeGreaterThanOrEqual(8 * 60);
    expect(morning.health?.lastSettledDay).toBe(1);
    const once = morning.health?.residents.map((record) => record.health);
    const twice = settleHealth(morning);
    expect(twice.health?.residents.map((record) => record.health)).toEqual(once);

    const oneStart = play(stage({ initialMinuteOfDay: 7 * 60 }));
    const fourReady = setSpeed(play(stage({ initialMinuteOfDay: 7 * 60 })), 4);
    if (!fourReady.ok) throw new Error(fourReady.reason);
    const one = tick(oneStart, 3_000);
    const four = tick(fourReady.state, 750);
    expect(one.time).toEqual(
      expect.objectContaining({ day: four.time.day, minuteOfDay: four.time.minuteOfDay }),
    );
    expect(one.health).toEqual(four.health);
    expect(one.residents.map((resident) => resident.id)).toEqual(
      four.residents.map((resident) => resident.id),
    );
  });

  it('does not add a death rule when health reaches 0', () => {
    const started = play(
      stage({
        birthChancePerDay: 0,
        happiness: {
          ...DEFAULT_HAPPINESS_SETTINGS,
          healthDeltas: [{ min: 0, max: 100, value: -100 }],
          mealHealth: { satiated: 0, hungry: 0, starving: 0 },
        },
      }),
    );
    const morning = tick(started, 3_000);
    expect(morning.residents).toHaveLength(2);
    expect(morning.health?.residents.every((record) => record.health === 0)).toBe(true);
    expect(morning.food.deceased).toEqual([]);
  });
});
