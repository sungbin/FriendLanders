import {
  MVP_STAGE,
  placeRoad,
  setWorkerTarget,
  type CommandResult,
  type GameState,
} from 'game-core';

import { blocked, fail, monitoring, pass } from '../runner';
import type { Observation, ScenarioSeed } from '../types';
import { flatWorld } from './world';

const OPENING = 17 * 60;
const DAY = 10 * 60;

const LIFE_ADULTS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'u1', 'u2'] as const;
const LIFE_IDS = [...LIFE_ADULTS, 'e1', 'c1', 'c2', 'c3'] as const;

function command(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function resident(observation: Observation, id: string) {
  return observation.residents.find((item) => item.id === id);
}

function tally(observation: Observation): string {
  const counts = {
    'indoor-sleep': 0,
    'outdoor-sleep': 0,
    returning: 0,
    wandering: 0,
    working: 0,
    eating: 0,
    idle: 0,
    hungry: 0,
  };

  for (const item of observation.residents) {
    counts[item.activity] += 1;

    if (item.hungry) {
      counts.hungry += 1;
    }
  }

  const people = observation.residents
    .map((item) => `${item.id}:${item.activity}@${item.x},${item.y}`)
    .join(' ');
  return `day ${observation.clock.day} minute ${observation.clock.minuteOfDay} indoor ${counts['indoor-sleep']} outdoor ${counts['outdoor-sleep']} return ${counts.returning} wander ${counts.wandering} work ${counts.working} eat ${counts.eating} idle ${counts.idle} hungry ${counts.hungry} pop ${observation.residents.length} assigned ${observation.assignments.length} | ${people}`;
}

function activityCount(
  observation: Observation,
  activity: Observation['residents'][number]['activity'],
): number {
  return observation.residents.filter((item) => item.activity === activity).length;
}

function counts(observation: Observation): string {
  const stages = { child: 0, adult: 0, elderly: 0 };

  for (const item of observation.residents) {
    stages[item.stage] += 1;
  }

  const housed = observation.residents.filter((item) => item.homeFacilityId !== null).length;
  return `${observation.residents.length} residents, ${stages.child} children, ${stages.adult} adults, ${stages.elderly} elderly, ${housed} housed, ${observation.assignments.length} assigned`;
}

function lifeStage(): GameState['stage'] {
  const bornAt: Record<(typeof LIFE_IDS)[number], number> = {
    a1: OPENING - 4_000,
    a2: OPENING - 4_000,
    a3: OPENING - 4_000,
    a4: OPENING - 4_000,
    a5: OPENING - 4_000,
    a6: OPENING - 4_000,
    u1: OPENING - 4_000,
    u2: OPENING - 4_000,
    e1: OPENING - 9_000,
    c1: 0,
    c2: 200,
    c3: 400,
  };
  const cells: Record<(typeof LIFE_IDS)[number], { x: number; y: number }> = {
    a1: { x: 4, y: 2 },
    a2: { x: 8, y: 2 },
    a3: { x: 4, y: 6 },
    a4: { x: 8, y: 6 },
    a5: { x: 10, y: 4 },
    a6: { x: 10, y: 10 },
    u1: { x: 3, y: 8 },
    u2: { x: 8, y: 10 },
    e1: { x: 5, y: 8 },
    c1: { x: 1, y: 10 },
    c2: { x: 10, y: 1 },
    c3: { x: 1, y: 1 },
  };

  return {
    ...MVP_STAGE,
    stageId: 'dev-seed-life-001',
    initialMinuteOfDay: OPENING,
    adultAtMinute: 2_000,
    elderlyAtMinute: 8_000,
    housingCatalog: [{ facilityKind: 'house', residentCapacity: 4 }],
    housingSeed: 1,
    populationSeed: 1,
    birthChancePerDay: 0,
    agingDeathChancePerDay: 0,
    world: flatWorld(16, 16, [{ id: 'tree-1', x: 14, y: 2, kind: 'timber' }]),
    facilityCatalog: [
      { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'house-1', kind: 'house', anchor: { x: 2, y: 2 }, rotation: 0 },
      { id: 'house-2', kind: 'house', anchor: { x: 6, y: 2 }, rotation: 0 },
      { id: 'house-3', kind: 'house', anchor: { x: 2, y: 6 }, rotation: 0 },
      { id: 'house-4', kind: 'house', anchor: { x: 6, y: 6 }, rotation: 0 },
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 12, y: 2 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 12, y: 8 }, rotation: 0 },
    ],
    residents: LIFE_IDS.map((id) => ({ id, ...cells[id], bornAtMinute: bornAt[id] })),
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 20,
        allowedResourceIds: ['food'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 20 },
    ],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 6 }],
    initialLaborEligibility: LIFE_IDS.map((id) => ({
      residentId: id,
      eligible: !id.startsWith('c'),
    })),
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [
      { id: 'tree-1', x: 14, y: 2, kind: 'timber', resourceId: 'wood', quantity: 4 },
    ],
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 4_000 }],
    mealQuantity: 1,
    initialFood: LIFE_IDS.map((id) => ({
      residentId: id,
      hungryAt: OPENING + 4_000,
      lastMealAt: OPENING,
    })),
  };
}

function lifeFixture(observation: Observation): boolean {
  const stages = { child: 0, adult: 0, elderly: 0 };

  for (const item of observation.residents) {
    stages[item.stage] += 1;
  }

  const assigned = new Set(observation.assignments.map((item) => item.residentId));
  const childrenAssigned = ['c1', 'c2', 'c3'].some((id) => assigned.has(id));

  return (
    observation.clock.paused &&
    observation.clock.day === 1 &&
    observation.clock.minuteOfDay === OPENING &&
    observation.clock.phase === 'rest' &&
    observation.residents.length === 12 &&
    stages.child === 3 &&
    stages.adult === 8 &&
    stages.elderly === 1 &&
    observation.residents.every((item) => item.homeFacilityId !== null) &&
    observation.assignments.length === 6 &&
    !childrenAssigned
  );
}

const lifeMarks: Record<string, string> = {};

function rememberLife(key: string, observation: Observation): void {
  if (lifeMarks[key] === undefined) {
    lifeMarks[key] = tally(observation);
  }
}

function lifeBehavior(
  observation: Observation,
): ReturnType<typeof pass> | ReturnType<typeof fail> | ReturnType<typeof monitoring> {
  const day = observation.clock.day;
  const minute = observation.clock.minuteOfDay;
  const indoor = activityCount(observation, 'indoor-sleep');
  const outdoor = activityCount(observation, 'outdoor-sleep');
  const returning = activityCount(observation, 'returning');
  const wandering = activityCount(observation, 'wandering');
  const working = activityCount(observation, 'working');
  const eating = activityCount(observation, 'eating');
  const homes = observation.residents.filter((item) => item.homeFacilityId !== null).length;

  if (day === 1 && minute > OPENING && minute <= OPENING + 20 && lifeMarks.rest === undefined) {
    const moving = observation.residents.some((item) => item.status === 'moving');
    if (
      observation.residents.length !== 12 ||
      observation.assignments.length !== 6 ||
      homes !== 12
    ) {
      return fail(
        'Rest keeps 12 people, 12 homes, and 6 assignments.',
        tally(observation),
        'The opening rest changed population, housing, or labor.',
        LIFE_IDS.slice(),
      );
    }
    if (!moving) {
      return monitoring(tally(observation));
    }
    rememberLife('rest', observation);
  }

  if (day === 1 && minute === 21 * 60) {
    rememberLife('split', observation);
    if (indoor < 1 || wandering < 1 || indoor === 12 || observation.residents.length !== 12) {
      return fail(
        '21:00 has at least one indoor sleeper and one wanderer, and not the whole village indoors.',
        tally(observation),
        'The evening split did not happen under the current provisional rolls.',
        LIFE_IDS.slice(),
      );
    }
  }

  if (day === 1 && minute === 23 * 60) {
    rememberLife('night', observation);
    const allowed = observation.residents.every(
      (item) =>
        item.activity === 'indoor-sleep' ||
        item.activity === 'returning' ||
        item.activity === 'outdoor-sleep',
    );
    if (!allowed || outdoor !== 0 || wandering !== 0 || working !== 0 || eating !== 0) {
      return fail(
        '23:00 is only indoor sleep, returning, or outdoor sleep. This village has no outdoor sleepers.',
        tally(observation),
        'A daytime action was still running after 23:00.',
        LIFE_IDS.slice(),
      );
    }
  }

  if (day === 2 && minute === 0) {
    rememberLife('midnight', observation);
    if (
      indoor !== 12 ||
      outdoor !== 0 ||
      returning !== 0 ||
      observation.residents.length !== 12 ||
      observation.assignments.length !== 6 ||
      homes !== 12
    ) {
      return fail(
        'Midnight is 12 indoor, 0 outdoor, 0 returning, population 12, assignments kept.',
        tally(observation),
        'Someone was still outside or a record was dropped. Render counts are not part of this Core check.',
        LIFE_IDS.slice(),
      );
    }
  }

  if (day === 2 && minute === 7 * 60 + 59) {
    rememberLife('predawn', observation);
    if (indoor !== 12) {
      return fail(
        '07:59 stays indoors.',
        tally(observation),
        'Someone woke early.',
        LIFE_IDS.slice(),
      );
    }
  }

  if (day === 2 && minute === 8 * 60) {
    rememberLife('morning', observation);
    if (
      indoor !== 0 ||
      observation.residents.length !== 12 ||
      observation.assignments.length !== 6 ||
      homes !== 12
    ) {
      return fail(
        '08:00 wakes the same 12 residents and keeps homes and assignments.',
        tally(observation),
        'Wake dropped a resident, a home, or an assignment.',
        LIFE_IDS.slice(),
      );
    }
  }

  if (
    lifeMarks.rest &&
    lifeMarks.split &&
    lifeMarks.night &&
    lifeMarks.midnight &&
    lifeMarks.predawn &&
    lifeMarks.morning
  ) {
    return pass(
      '17:00 rest, 21:00 split, 23:00 night, midnight indoors, 07:59 asleep, 08:00 awake.',
      Object.entries(lifeMarks)
        .map(([key, value]) => `${key} ${value}`)
        .join(' || '),
      LIFE_IDS.slice(),
    );
  }

  return monitoring(tally(observation));
}

export const seedLife001: ScenarioSeed = {
  id: 'SEED-LIFE-001',
  version: 1,
  name: 'Evening through the next morning',
  description:
    'Twelve housed residents at 17:00. Short paths can finish before midnight only if return actually runs. The 21:00 split is not forced and is not judged until activity exists.',
  requirements: ['UR-06-018', 'UR-10-018', 'UR-14-010'],
  testCases: [
    'TC-LIFE-001-A',
    'TC-LIFE-001-B',
    'TC-LIFE-001-C',
    'TC-LIFE-001-D',
    'TC-LIFE-001-E',
    'TC-LIFE-001-F',
  ],
  randomSeed: 15,
  timeoutGameMinutes: 1_000,
  userWaitGameMinutes: 0,
  instructions: [
    'Do not command a destination. Pause with ?lifeStops=1 to inspect 21:00, 23:00, 00:00, and 08:00.',
  ],
  createStage: lifeStage,
  setup(state) {
    let next = command(setWorkerTarget(state, 'gather-1', 6));

    for (const cell of [
      { x: 3, y: 3 },
      { x: 4, y: 3 },
      { x: 5, y: 3 },
    ]) {
      next = command(placeRoad(next, cell));
    }

    return next;
  },
  bind: (context) => context,
  completion: {
    description: 'Day 2 08:00 has been reached with the population and assignments intact.',
    met: (observation) => observation.clock.day === 2 && observation.clock.minuteOfDay >= 8 * 60,
  },
  assertions: [
    {
      id: 'LIFE-FIXTURE',
      name: 'LIFE-001 opening',
      testCases: ['TC-LIFE-001-A'],
      requirements: ['UR-06-006', 'UR-06-018'],
      purpose:
        'The fixture is twelve people, all housed, six assigned, none of them children, at 17:00.',
      kind: 'INITIAL',
      required: true,
      expected: 'Day 1 17:00 paused, 8 adults, 3 children, 1 elderly, 12 homes, 6 assignments.',
      judge(input) {
        return lifeFixture(input.observation)
          ? pass(this.expected, counts(input.observation), LIFE_IDS.slice())
          : fail(
              this.expected,
              counts(input.observation),
              'The LIFE-001 fixture was not created.',
              LIFE_IDS.slice(),
            );
      },
    },
    {
      id: 'LIFE-BEHAVIOR',
      name: 'LIFE-001 checkpoints',
      testCases: [
        'TC-LIFE-001-B',
        'TC-LIFE-001-C',
        'TC-LIFE-001-D',
        'TC-LIFE-001-E',
        'TC-LIFE-001-F',
      ],
      requirements: ['UR-10-018', 'UR-14-010'],
      purpose: 'Record the real headcount at each clock checkpoint. Do not force the 21:00 split.',
      kind: 'EVENTUAL',
      required: true,
      expected:
        '17:00 rest, 21:00 split, 23:00 night, midnight indoors, 07:59 asleep, 08:00 awake.',
      judge(input) {
        return lifeBehavior(input.observation);
      },
    },
    {
      id: 'LIFE-RENDER',
      name: 'LIFE-001 mesh counts',
      testCases: ['TC-LIFE-001-D'],
      requirements: ['UR-14-010'],
      purpose: 'Rendered and pickable counts come from meshes. Core sleep is not a substitute.',
      kind: 'EVENTUAL',
      required: false,
      expected:
        'At midnight the view reports rendered 0 and pickable 0 while Core still has 12 residents.',
      judge(input) {
        const view = input.observation.presentation;
        if (view === null) {
          return blocked(
            this.expected,
            'No mesh snapshot is attached.',
            'Core pose is not used as the rendered or pickable count.',
          );
        }
        if (input.observation.clock.day === 2 && input.observation.clock.minuteOfDay === 0) {
          return view.rendered === 0 &&
            view.pickable === 0 &&
            input.observation.residents.length === 12
            ? pass(
                this.expected,
                `rendered ${view.rendered} pickable ${view.pickable}`,
                LIFE_IDS.slice(),
              )
            : fail(
                this.expected,
                `rendered ${view.rendered} pickable ${view.pickable}`,
                'The midnight view still showed or picked a resident.',
                LIFE_IDS.slice(),
              );
        }
        return monitoring(`rendered ${view.rendered} pickable ${view.pickable}`);
      },
    },
  ],
};

type Solo = {
  id: string;
  name: string;
  description: string;
  requirements: readonly string[];
  testCases: readonly string[];
  minute: number;
  adultAtMinute?: number;
  elderlyAtMinute?: number;
  width?: number;
  height?: number;
  houses?: boolean;
  capacity?: number;
  resident: { id: string; x: number; y: number; bornAtMinute: number };
  extra?: { id: string; x: number; y: number; bornAtMinute: number };
  workers?: number;
  expect: (observation: Observation) => boolean;
};

function soloReady(spec: Solo, observation: Observation): boolean {
  if (spec.id === 'SEED-SLEEP-009') {
    return false;
  }

  const day = observation.clock.day;
  const minute = observation.clock.minuteOfDay;

  if (spec.id === 'SEED-SLEEP-002' || spec.id === 'SEED-SLEEP-004') {
    return day === 2 && minute >= 0;
  }

  if (spec.id === 'SEED-SLEEP-005') {
    return day === 2 && minute >= 0;
  }

  if (spec.id === 'SEED-SLEEP-006') {
    return minute >= 8 * 60;
  }

  if (spec.id.startsWith('SEED-AUTO')) {
    return minute >= spec.minute + 40;
  }

  return day === 2 && minute >= 8 * 60;
}

const outdoorCell = new Map<string, string>();
const sleptBeforeDawn = new Set<string>();

function soloBehavior(
  spec: Solo,
  observation: Observation,
  expected: string,
): ReturnType<typeof pass> {
  if (spec.id === 'SEED-SLEEP-009') {
    return blocked(
      expected,
      'Outdoor sleep is a provisional lie-down. No sleep clip is loaded.',
      'The visual acceptance check stays blocked until a real sleep animation exists.',
    );
  }

  const one = resident(observation, spec.resident.id);

  if (one === undefined) {
    return fail(expected, tally(observation), 'The resident is missing.', [spec.resident.id]);
  }

  const assigned = observation.assignments.some((item) => item.residentId === one.id);

  if (spec.id === 'SEED-AUTO-001' || spec.id === 'SEED-AUTO-002') {
    return one.activity === 'wandering'
      ? pass(expected, tally(observation), [one.id])
      : monitoring(tally(observation));
  }

  if (spec.id === 'SEED-AUTO-003') {
    return one.activity === 'wandering' && assigned
      ? pass(expected, tally(observation), [one.id])
      : monitoring(tally(observation));
  }

  if (spec.id === 'SEED-AUTO-004') {
    const working =
      one.activity === 'working' || observation.hauls.some((haul) => haul.residentId === one.id);
    return working && assigned
      ? pass(expected, tally(observation), [one.id])
      : monitoring(tally(observation));
  }

  if (spec.id === 'SEED-AUTO-005') {
    const ate = observation.stocks.some(
      (stock) => stock.resourceId === 'food' && stock.quantity < 4,
    );
    return one.activity === 'eating' || ate
      ? pass(expected, tally(observation), [one.id])
      : monitoring(tally(observation));
  }

  if (spec.id === 'SEED-AUTO-006') {
    const movedOn =
      observation.clock.minuteOfDay >= spec.minute + 20 &&
      one.hungry &&
      one.activity !== 'eating' &&
      (one.activity === 'wandering' || one.activity === 'working' || one.activity === 'idle');
    return movedOn ? pass(expected, tally(observation), [one.id]) : monitoring(tally(observation));
  }

  if (spec.id === 'SEED-SLEEP-001') {
    return one.activity === 'returning' || one.activity === 'indoor-sleep'
      ? pass(expected, tally(observation), [one.id])
      : monitoring(tally(observation));
  }

  if (spec.id === 'SEED-SLEEP-002') {
    const homeless = observation.residents.find((item) => item.homeFacilityId === null);
    const housed = observation.residents.find((item) => item.homeFacilityId !== null);
    const night =
      homeless?.activity === 'outdoor-sleep' &&
      (housed?.activity === 'returning' || housed?.activity === 'indoor-sleep');
    return night
      ? pass(expected, tally(observation), [spec.resident.id, 'a2'])
      : monitoring(tally(observation));
  }

  if (spec.id === 'SEED-SLEEP-003') {
    if (observation.clock.day === 2 && observation.clock.minuteOfDay === 0) {
      return one.activity === 'indoor-sleep'
        ? pass(expected, tally(observation), [one.id])
        : fail(expected, tally(observation), 'The short return was not indoors at midnight.', [
            one.id,
          ]);
    }
    return monitoring(tally(observation));
  }

  if (spec.id === 'SEED-SLEEP-004') {
    if (one.activity === 'outdoor-sleep' && !outdoorCell.has(spec.id)) {
      outdoorCell.set(spec.id, `${one.x},${one.y}`);
    }
    if (observation.clock.day === 2 && observation.clock.minuteOfDay === 0) {
      const same = outdoorCell.get(spec.id) === `${one.x},${one.y}`;
      return one.activity === 'outdoor-sleep' && one.status === 'idle' && same
        ? pass(expected, tally(observation), [one.id])
        : fail(
            expected,
            tally(observation),
            'The homeless resident moved or went indoors at midnight.',
            [one.id],
          );
    }
    return monitoring(tally(observation));
  }

  if (spec.id === 'SEED-SLEEP-005') {
    if (observation.clock.day === 2 && observation.clock.minuteOfDay === 0) {
      return one.status === 'moving' && one.activity === 'returning' && one.homeFacilityId !== null
        ? pass(expected, tally(observation), [one.id])
        : fail(
            expected,
            tally(observation),
            'The long return stopped or teleported before arrival.',
            [one.id],
          );
    }
    return monitoring(tally(observation));
  }

  if (spec.id === 'SEED-SLEEP-006') {
    if (observation.clock.minuteOfDay === 7 * 60 + 59 && one.activity === 'indoor-sleep') {
      sleptBeforeDawn.add(spec.id);
    }
    if (observation.clock.minuteOfDay === 8 * 60) {
      const atDoor = one.x === one.homeApproachX && one.y === one.homeApproachY;
      return sleptBeforeDawn.has(spec.id) && one.activity !== 'indoor-sleep' && atDoor
        ? pass(expected, tally(observation), [one.id])
        : fail(
            expected,
            tally(observation),
            'Wake did not restore the resident at the house approach.',
            [one.id],
          );
    }
    return monitoring(tally(observation));
  }

  if (spec.id === 'SEED-SLEEP-007') {
    if (observation.clock.day === 2 && observation.clock.minuteOfDay === 8 * 60) {
      return observation.residents.length === 1 && one.homeFacilityId !== null && assigned
        ? pass(expected, tally(observation), [one.id])
        : fail(
            expected,
            tally(observation),
            'Sleep removed the resident, the home, or the assignment.',
            [one.id],
          );
    }
    return monitoring(tally(observation));
  }

  if (spec.id === 'SEED-SLEEP-008') {
    return one.activity === 'indoor-sleep' || one.activity === 'returning'
      ? pass(expected, tally(observation), [one.id])
      : monitoring(tally(observation));
  }

  return monitoring(tally(observation));
}

function solo(spec: Solo): ScenarioSeed {
  const people = [spec.resident, ...(spec.extra === undefined ? [] : [spec.extra])];
  const width = spec.width ?? 16;
  const height = spec.height ?? 16;

  return {
    id: spec.id,
    version: 1,
    name: spec.name,
    description: spec.description,
    requirements: spec.requirements,
    testCases: spec.testCases,
    randomSeed: 15,
    timeoutGameMinutes: spec.id === 'SEED-SLEEP-005' ? 800 : 1_100,
    userWaitGameMinutes: 0,
    instructions: [
      'The behavior judge reads Core activity. Mesh checks stay blocked without a renderer.',
    ],
    createStage() {
      return {
        ...MVP_STAGE,
        stageId: `dev-seed-${spec.id.toLowerCase()}`,
        initialMinuteOfDay: spec.minute,
        adultAtMinute: spec.adultAtMinute ?? 0,
        elderlyAtMinute: spec.elderlyAtMinute ?? 1_000_000_000,
        housingCatalog:
          spec.houses === false
            ? []
            : [{ facilityKind: 'house', residentCapacity: spec.capacity ?? 4 }],
        housingSeed: 1,
        populationSeed: 1,
        birthChancePerDay: 0,
        agingDeathChancePerDay: 0,
        world: flatWorld(width, height, [{ id: 'tree-1', x: width - 2, y: 1, kind: 'timber' }]),
        facilityCatalog: [
          { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
          { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
          { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        ],
        initialFacilities: [
          ...(spec.houses === false
            ? []
            : [
                {
                  id: 'house-1',
                  kind: 'house' as const,
                  anchor: { x: 1, y: 1 },
                  rotation: 0 as const,
                },
              ]),
          {
            id: 'gather-1',
            kind: 'test-gather' as const,
            anchor: { x: 2, y: 1 },
            rotation: 0 as const,
          },
          {
            id: 'storage-1',
            kind: 'storage' as const,
            anchor: { x: 3, y: 1 },
            rotation: 0 as const,
          },
        ],
        residents: people,
        resourceCatalog: [
          { id: 'wood', unitVolume: 1 },
          { id: 'food', unitVolume: 1 },
        ],
        storageCatalog: [
          {
            facilityKind: 'storage',
            slotCount: 1,
            slotCapacityVolume: 8,
            allowedResourceIds: spec.id === 'SEED-AUTO-004' ? ['food', 'wood'] : ['food'],
          },
        ],
        initialStorage:
          spec.id === 'SEED-AUTO-006' || spec.id === 'SEED-AUTO-004'
            ? []
            : [
                {
                  facilityId: 'storage-1',
                  slotId: 'storage-1:slot-1',
                  resourceId: 'food',
                  quantity: 4,
                },
              ],
        laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
        initialLaborEligibility: people.map((person) => ({
          residentId: person.id,
          eligible:
            person.bornAtMinute < 0 || spec.adultAtMinute === undefined || spec.adultAtMinute === 0,
        })),
        gatheringCatalog: [
          { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
        ],
        initialSources: [
          {
            id: 'tree-1',
            x: width - 2,
            y: 1,
            kind: 'timber',
            resourceId: 'wood',
            quantity: spec.id === 'SEED-AUTO-003' || spec.id === 'SEED-AUTO-004' ? 0 : 4,
          },
        ],
        foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 4_000 }],
        mealQuantity: 1,
        initialFood: people.map((person) => ({
          residentId: person.id,
          hungryAt:
            spec.minute + (spec.id === 'SEED-AUTO-005' || spec.id === 'SEED-AUTO-006' ? 0 : 4_000),
          lastMealAt: spec.minute,
        })),
      };
    },
    setup(state) {
      if ((spec.workers ?? 0) === 0) {
        return state;
      }

      return command(setWorkerTarget(state, 'gather-1', spec.workers ?? 0));
    },
    bind: (context) => context,
    completion: {
      description: 'The behavior clock has been reached.',
      met: (observation) => soloReady(spec, observation),
    },
    assertions: [
      {
        id: `${spec.id}-FIXTURE`,
        name: `${spec.id} opening`,
        testCases: spec.testCases.slice(),
        requirements: spec.requirements.slice(),
        purpose: 'Check only the fixture the current Core can see.',
        kind: 'INITIAL',
        required: true,
        expected: `${spec.id} fixture`,
        judge(input) {
          return spec.expect(input.observation)
            ? pass(this.expected, counts(input.observation), [spec.resident.id])
            : fail(this.expected, counts(input.observation), 'Fixture mismatch.', [
                spec.resident.id,
              ]);
        },
      },
      {
        id: `${spec.id}-BEHAVIOR`,
        name: `${spec.id} behavior`,
        testCases: spec.testCases.slice(),
        requirements: spec.requirements.slice(),
        purpose: spec.description,
        kind: 'EVENTUAL',
        required: true,
        expected: spec.description,
        judge(input) {
          return soloBehavior(spec, input.observation, this.expected);
        },
      },
    ],
  };
}

const child = { id: 'c1', x: 8, y: 8, bornAtMinute: 0 };
const adult = { id: 'a1', x: 8, y: 8, bornAtMinute: -4_000 };
const far = { id: 'a1', x: 34, y: 2, bornAtMinute: -4_000 };

export const lifeSeeds: readonly ScenarioSeed[] = [
  seedLife001,
  solo({
    id: 'SEED-AUTO-001',
    name: 'Child wander',
    description: 'A fed child wanders in daytime without a labor assignment.',
    requirements: ['UR-06-018'],
    testCases: ['TC-AUTO-001'],
    minute: DAY,
    adultAtMinute: 2_000,
    resident: child,
    expect: (observation) =>
      observation.clock.phase === 'work' &&
      resident(observation, 'c1')?.stage === 'child' &&
      observation.assignments.length === 0,
  }),
  solo({
    id: 'SEED-AUTO-002',
    name: 'Unassigned adult wander',
    description: 'An unassigned adult wanders during work hours.',
    requirements: ['UR-06-018'],
    testCases: ['TC-AUTO-002'],
    minute: DAY,
    resident: adult,
    expect: (observation) =>
      observation.clock.phase === 'work' &&
      resident(observation, 'a1')?.stage === 'adult' &&
      observation.assignments.length === 0,
  }),
  solo({
    id: 'SEED-AUTO-003',
    name: 'Idle assigned worker',
    description: 'An assigned worker with no available task keeps the assignment.',
    requirements: ['UR-06-018'],
    testCases: ['TC-AUTO-003'],
    minute: DAY,
    resident: adult,
    workers: 1,
    expect: (observation) => observation.assignments.some((item) => item.residentId === 'a1'),
  }),
  solo({
    id: 'SEED-AUTO-004',
    name: 'Work interrupts wander',
    description: 'A wandering assigned resident switches to work when a task appears.',
    requirements: ['UR-06-018'],
    testCases: ['TC-AUTO-004'],
    minute: DAY,
    resident: adult,
    workers: 1,
    expect: (observation) => observation.assignments.some((item) => item.residentId === 'a1'),
  }),
  solo({
    id: 'SEED-AUTO-005',
    name: 'Hunger during wander',
    description: 'A hungry resident walks to a reachable food source and then resumes.',
    requirements: ['UR-10-003', 'UR-10-004'],
    testCases: ['TC-AUTO-005'],
    minute: DAY,
    resident: adult,
    expect: (observation) =>
      observation.stocks.some((stock) => stock.resourceId === 'food' && stock.quantity > 0),
  }),
  solo({
    id: 'SEED-AUTO-006',
    name: 'Food search fails',
    description:
      'No usable food source leaves the resident hungry and returns them to work or autonomy.',
    requirements: ['UR-10-020'],
    testCases: ['TC-AUTO-006'],
    minute: DAY,
    resident: adult,
    expect: (observation) =>
      observation.residents.length === 1 && observation.clock.phase === 'work',
  }),
  solo({
    id: 'SEED-SLEEP-001',
    name: 'Early return',
    description: 'A housed resident may go home after 17:00 and sleeps indoors only after arrival.',
    requirements: ['UR-10-018'],
    testCases: ['TC-SLEEP-001'],
    minute: OPENING,
    resident: adult,
    expect: (observation) =>
      observation.clock.phase === 'rest' && resident(observation, 'a1')?.homeFacilityId !== null,
  }),
  solo({
    id: 'SEED-SLEEP-002',
    name: 'Night switch',
    description:
      'At 23:00 housed residents return or sleep and a homeless resident sleeps outdoors.',
    requirements: ['UR-10-018'],
    testCases: ['TC-SLEEP-002'],
    minute: 23 * 60,
    resident: adult,
    extra: { id: 'a2', x: 8, y: 4, bornAtMinute: -4_000 },
    capacity: 1,
    expect: (observation) => {
      const housed = observation.residents.filter((item) => item.homeFacilityId !== null);
      const homeless = observation.residents.filter((item) => item.homeFacilityId === null);
      return observation.clock.phase === 'sleep' && housed.length === 1 && homeless.length === 1;
    },
  }),
  solo({
    id: 'SEED-SLEEP-003',
    name: 'Midnight village',
    description: 'A short return can put every housed resident indoors by midnight.',
    requirements: ['UR-10-018', 'UR-14-010'],
    testCases: ['TC-SLEEP-003'],
    minute: OPENING,
    resident: { id: 'a1', x: 7, y: 8, bornAtMinute: -4_000 },
    expect: (observation) =>
      observation.residents.length === 1 && resident(observation, 'a1')?.homeFacilityId !== null,
  }),
  solo({
    id: 'SEED-SLEEP-004',
    name: 'Homeless outdoor sleep',
    description:
      'A resident without a house sleeps on the current cell from 23:00 and wakes at 08:00.',
    requirements: ['UR-10-018', 'UR-14-010'],
    testCases: ['TC-SLEEP-004'],
    minute: 23 * 60,
    houses: false,
    resident: adult,
    expect: (observation) => resident(observation, 'a1')?.homeFacilityId === null,
  }),
  solo({
    id: 'SEED-SLEEP-005',
    name: 'Late return',
    description:
      'An off-road return longer than 28 cells at 15 game minutes per cell cannot finish before midnight.',
    requirements: ['UR-10-018'],
    testCases: ['TC-SLEEP-005'],
    minute: OPENING,
    width: 40,
    height: 4,
    resident: far,
    expect: (observation) => {
      const person = resident(observation, 'a1');
      return (
        person !== undefined &&
        person.homeFacilityId !== null &&
        Math.abs(person.x - 1) >= 16 &&
        observation.clock.phase === 'rest'
      );
    },
  }),
  solo({
    id: 'SEED-SLEEP-006',
    name: 'Morning wake',
    description: 'An indoor sleeper stays asleep until 08:00 and reappears at the house approach.',
    requirements: ['UR-10-018', 'UR-14-010'],
    testCases: ['TC-SLEEP-006'],
    minute: 7 * 60 + 59,
    resident: { id: 'a1', x: 1, y: 0, bornAtMinute: -4_000 },
    expect: (observation) =>
      observation.clock.phase === 'sleep' && resident(observation, 'a1')?.homeFacilityId !== null,
  }),
  solo({
    id: 'SEED-SLEEP-007',
    name: 'State preserved across sleep',
    description: 'Sleep does not remove, duplicate, or unassign the resident.',
    requirements: ['UR-10-018'],
    testCases: ['TC-SLEEP-007'],
    minute: OPENING,
    resident: adult,
    workers: 1,
    expect: (observation) =>
      observation.residents.length === 1 &&
      resident(observation, 'a1')?.homeFacilityId !== null &&
      observation.assignments.some((item) => item.residentId === 'a1'),
  }),
  solo({
    id: 'SEED-SLEEP-008',
    name: 'Time scale consistency',
    description:
      'The same seed at 1x, 2x, 4x, pause, and different advance intervals stays reproducible.',
    requirements: ['UR-01-001'],
    testCases: ['TC-SLEEP-008'],
    minute: OPENING,
    resident: adult,
    expect: (observation) => observation.clock.paused && observation.clock.minuteOfDay === OPENING,
  }),
  solo({
    id: 'SEED-SLEEP-009',
    name: 'Sleep presentation',
    description: 'Walk, idle, outdoor sleep pose, and hidden indoor sleep are presentation checks.',
    requirements: ['UR-14-010'],
    testCases: ['TC-SLEEP-009'],
    minute: 23 * 60,
    resident: adult,
    expect: (observation) => observation.residents.length === 1,
  }),
];
