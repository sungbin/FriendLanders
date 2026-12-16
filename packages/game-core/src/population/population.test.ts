import { describe, expect, it } from 'vitest';

import { checkLogisticsInvariants } from '../logistics/invariants';
import { setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { childSex, populationRoll } from './life';

function world(): WorldDefinition {
  const width = 8;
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
    stageId: 'population-fixture',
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
    housingCatalog: [],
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

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

function bornIds(state: GameState): string[] {
  return state.residents
    .filter((resident) => resident.id.startsWith('born-'))
    .map((resident) => resident.id);
}

describe('birth', () => {
  it('repeats the same child for the same seed and skips a morning that has already started', () => {
    const first = tick(play(), 3_000);
    const second = tick(play(), 3_000);
    expect(bornIds(first)).toEqual(['born-1']);
    expect(first.residents.find((resident) => resident.id === 'born-1')?.sex).toBe(
      childSex(1, 1, 0),
    );
    expect(first.residents.map((resident) => [resident.id, resident.sex])).toEqual(
      second.residents.map((resident) => [resident.id, resident.sex]),
    );

    const opened = play(stage({ initialMinuteOfDay: 8 * 60 }));
    expect(bornIds(opened)).toEqual([]);
    expect(bornIds(tick(opened, 1))).toEqual([]);
  });

  it('does not give birth when either adult sex, children, or the elderly are the whole population', () => {
    expect(
      bornIds(tick(play(stage({ residents: [{ id: 'man', x: 2, y: 2, sex: 'male' }] })), 3_000)),
    ).toEqual([]);
    expect(
      bornIds(
        tick(play(stage({ residents: [{ id: 'woman', x: 2, y: 2, sex: 'female' }] })), 3_000),
      ),
    ).toEqual([]);
    expect(bornIds(tick(play(stage({ adultAtMinute: 1_000_000 })), 3_000))).toEqual([]);
    expect(bornIds(tick(play(stage({ adultAtMinute: 0, elderlyAtMinute: 0 })), 3_000))).toEqual([]);
  });

  it('lowers the chance when the adult sexes are unbalanced and keeps that roll', () => {
    const definition = stage({
      residents: [
        { id: 'woman-a', x: 1, y: 1, sex: 'female' },
        { id: 'woman-b', x: 2, y: 1, sex: 'female' },
        { id: 'woman-c', x: 3, y: 1, sex: 'female' },
        { id: 'man', x: 4, y: 1, sex: 'male' },
      ],
    });
    const morning = tick(play(definition), 3_000);
    const again = tick(play(definition), 3_000);
    const expected = populationRoll(1, 'birth|1|0') < 1 / 3 ? 1 : 0;
    expect(bornIds(morning)).toHaveLength(expected);
    expect(bornIds(again)).toEqual(bornIds(morning));
  });

  it('judges once for each morning a long step crosses', () => {
    const stepped = advance(play(), 122_500);

    if (!stepped.ok) {
      throw new Error(stepped.reason);
    }

    expect(stepped.boundaries.filter((boundary) => boundary.kind === '08:00')).toHaveLength(3);
    expect(bornIds(stepped.state)).toEqual(['born-1', 'born-2', 'born-3']);
    expect(stepped.state.time).toMatchObject({ day: 3, minuteOfDay: 8 * 60 });
    expect(checkLogisticsInvariants(stepped.state)).toEqual([]);
  });

  it('fills an open house and leaves a birth unhoused when the house is full', () => {
    const room = tick(
      play(
        stage({
          initialFacilities: [
            { id: 'house-1', kind: 'house', anchor: { x: 1, y: 1 }, rotation: 0 },
          ],
          housingCatalog: [{ facilityKind: 'house', residentCapacity: 3 }],
        }),
      ),
      3_000,
    );
    expect(room.residents.find((resident) => resident.id === 'born-1')?.homeFacilityId).toBe(
      'house-1',
    );

    const full = tick(
      play(
        stage({
          initialFacilities: [
            { id: 'house-1', kind: 'house', anchor: { x: 1, y: 1 }, rotation: 0 },
          ],
          housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
        }),
      ),
      3_000,
    );
    expect(full.residents.find((resident) => resident.id === 'woman')?.homeFacilityId).toBe(
      'house-1',
    );
    expect(full.residents.find((resident) => resident.id === 'born-1')?.homeFacilityId).toBeNull();
    expect(full.residents.find((resident) => resident.id === 'born-1')?.cell).toEqual({
      x: 2,
      y: 2,
    });
  });

  it('counts a death before the birth roll', () => {
    const morning = tick(
      play(
        stage({
          initialDay: 4,
          initialMinuteOfDay: 7 * 60 + 59,
          foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 30 }],
          mealQuantity: 1,
          initialFood: [
            { residentId: 'woman', hungryAt: 0, lastMealAt: 0 },
            { residentId: 'man', hungryAt: 0, lastMealAt: 4_800 },
          ],
        }),
      ),
      100,
    );
    expect(morning.residents.map((resident) => resident.id)).toEqual(['man']);
    expect(morning.food.deceased).toEqual([
      expect.objectContaining({ residentId: 'woman', cause: 'starvation' }),
    ]);
    expect(bornIds(morning)).toEqual([]);
  });
});

describe('age and labor', () => {
  it('keeps a child off the labor list until the adult age and then fills the open seat', () => {
    const definition = stage({
      initialMinuteOfDay: 8 * 60,
      adultAtMinute: 500,
      birthChancePerDay: 0,
      facilityCatalog: [{ kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [{ id: 'mill-1', kind: 'test-mill', anchor: { x: 1, y: 1 }, rotation: 0 }],
      residents: [{ id: 'child', x: 2, y: 2, sex: 'female', bornAtMinute: 0 }],
      laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 1 }],
      initialLaborEligibility: [{ residentId: 'child', eligible: true }],
    });
    const assigned = setWorkerTarget(play(definition), 'mill-1', 1);

    if (!assigned.ok) {
      throw new Error(assigned.reason);
    }

    expect(assigned.state.labor.facilities[0]?.generalAssignedIds).toEqual([]);
    const grown = tick(assigned.state, 1_000);
    expect(grown.labor.facilities[0]?.generalAssignedIds).toEqual(['child']);
  });

  it('lets an elderly resident take the same labor seat as an adult', () => {
    const definition = stage({
      birthChancePerDay: 0,
      adultAtMinute: 0,
      elderlyAtMinute: 0,
      facilityCatalog: [{ kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false }],
      initialFacilities: [{ id: 'mill-1', kind: 'test-mill', anchor: { x: 1, y: 1 }, rotation: 0 }],
      residents: [{ id: 'elder', x: 2, y: 2, sex: 'male', bornAtMinute: 0 }],
      laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 1 }],
      initialLaborEligibility: [{ residentId: 'elder', eligible: true }],
    });
    const assigned = setWorkerTarget(play(definition), 'mill-1', 1);

    if (!assigned.ok) {
      throw new Error(assigned.reason);
    }

    expect(assigned.state.labor.facilities[0]?.generalAssignedIds).toEqual(['elder']);
  });

  it('frees the home when aging kills a resident and does not kill a hero', () => {
    const morning = tick(
      play(
        stage({
          initialMinuteOfDay: 7 * 60 + 59,
          adultAtMinute: 0,
          elderlyAtMinute: 1_000,
          birthChancePerDay: 0,
          agingDeathChancePerDay: 1,
          facilityCatalog: [{ kind: 'house', width: 1, depth: 1, rotationAllowed: false }],
          initialFacilities: [
            { id: 'house-1', kind: 'house', anchor: { x: 1, y: 1 }, rotation: 0 },
          ],
          housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
          residents: [
            { id: 'elder', x: 2, y: 2, sex: 'female', bornAtMinute: -521 },
            { id: 'other', x: 4, y: 2, sex: 'male', bornAtMinute: 0 },
            { id: 'hero-1', x: 3, y: 2, sex: 'male', bornAtMinute: 0 },
          ],
          heroCatalog: [{ id: 'hero-1' }],
          initialAcquiredHeroes: [{ id: 'hero-1', cityId: MVP_STAGE.cityId }],
        }),
      ),
      100,
    );
    expect(morning.residents.map((resident) => resident.id)).toEqual(['other', 'hero-1']);
    expect(morning.food.deceased).toEqual([
      expect.objectContaining({ residentId: 'elder', cause: 'aging' }),
    ]);
    expect(morning.residents.find((resident) => resident.id === 'other')?.homeFacilityId).toBe(
      'house-1',
    );
    expect(
      morning.residents.find((resident) => resident.id === 'hero-1')?.homeFacilityId,
    ).toBeNull();
    expect(checkLogisticsInvariants(morning)).toEqual([]);
  });

  it('leaves a hero out of the birth count', () => {
    const morning = tick(
      play(
        stage({
          residents: [
            { id: 'hero-1', x: 2, y: 2, sex: 'female' },
            { id: 'man', x: 3, y: 2, sex: 'male' },
          ],
          heroCatalog: [{ id: 'hero-1' }],
          initialAcquiredHeroes: [{ id: 'hero-1', cityId: MVP_STAGE.cityId }],
        }),
      ),
      3_000,
    );
    expect(bornIds(morning)).toEqual([]);
    expect(morning.residents.map((resident) => resident.id)).toEqual(['hero-1', 'man']);
  });
});
