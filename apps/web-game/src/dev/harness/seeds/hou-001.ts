import { MVP_STAGE, setWorkerTarget } from 'game-core';
import { fail, monitoring, pass } from '../runner';
import type { Observation, ScenarioSeed } from '../types';
import { flatWorld } from './world';

const HOUSED = 'resident-1';
const OPENING = 22 * 60 + 58;

function housed(observation: Observation) {
  return observation.residents.find((resident) => resident.id === HOUSED);
}

function atHome(observation: Observation): boolean {
  const resident = housed(observation);
  return (
    resident !== undefined &&
    resident.homeFacilityId !== null &&
    resident.status === 'idle' &&
    resident.homeApproachX !== null &&
    resident.x === resident.homeApproachX &&
    resident.y === resident.homeApproachY
  );
}

function asleep(observation: Observation): boolean {
  return observation.clock.phase === 'sleep' && atHome(observation);
}

export const seedHou001: ScenarioSeed = {
  id: 'SEED-HOU-001',
  version: 1,
  name: 'Housing and sleep',
  description:
    'The housed resident starts on the house approach and is still idle there during sleep. Core has no sleep flag. A back-timed walk is stopped at 23:00 before its last cell, so this scene does not treat that stop as arrival.',
  requirements: ['UR-10-006', 'UR-10-007'],
  testCases: [],
  randomSeed: 1,
  timeoutGameMinutes: 1_200,
  userWaitGameMinutes: 30,
  instructions: ['Resume. The housed resident walks home before sleep and wakes the next morning.'],
  createStage() {
    return {
      ...MVP_STAGE,
      stageId: 'dev-seed-hou-001',
      initialMinuteOfDay: OPENING,
      housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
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
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 12, y: 2 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 8, y: 8 }, rotation: 0 },
      ],
      residents: [
        { id: HOUSED, x: 3, y: 2 },
        { id: 'resident-2', x: 14, y: 14 },
      ],
      resourceCatalog: [
        { id: 'wood', unitVolume: 1 },
        { id: 'food', unitVolume: 1 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 2,
          slotCapacityVolume: 8,
          allowedResourceIds: ['wood', 'food'],
        },
      ],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 4 },
      ],
      laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
      initialLaborEligibility: [{ residentId: HOUSED, eligible: true }],
      gatheringCatalog: [
        { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
      ],
      initialSources: [
        { id: 'tree-1', x: 14, y: 2, kind: 'timber', resourceId: 'wood', quantity: 4 },
      ],
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 2_000 }],
      mealQuantity: 1,
      initialFood: [
        { residentId: HOUSED, hungryAt: OPENING + 2_000, lastMealAt: OPENING },
        { residentId: 'resident-2', hungryAt: OPENING + 2_000, lastMealAt: OPENING },
      ],
    };
  },
  setup(state) {
    return setWorkerTarget(state, 'gather-1', 1).state;
  },
  bind(context, observation) {
    const resident = observation.residents.find((item) => item.homeFacilityId !== null);
    if (context.housedResidentId === null && resident !== undefined) {
      return { ...context, waitHaulIds: [...context.waitHaulIds], housedResidentId: resident.id };
    }

    return context;
  },
  completion: {
    description:
      'The housed resident has slept at the house approach and the clock has reached the next work period.',
    met(observation, context) {
      return (
        context.housedResidentId === HOUSED &&
        observation.clock.day >= 2 &&
        observation.clock.phase === 'work' &&
        observation.assignments.some((assignment) => assignment.residentId === HOUSED)
      );
    },
  },
  assertions: [
    {
      id: 'HOU001-ASSIGNED',
      name: 'One resident is housed',
      testCases: [],
      requirements: ['UR-10-006', 'UR-10-007'],
      purpose: 'Capacity 1 gives the first resident the only house.',
      kind: 'INITIAL',
      required: true,
      expected: 'resident-1 has house-1 and resident-2 has no house.',
      judge(input) {
        const first = housed(input.observation);
        const second = input.observation.residents.find((resident) => resident.id === 'resident-2');
        const homes = input.observation.residents.filter(
          (resident) => resident.homeFacilityId !== null,
        );
        const ok =
          input.observation.clock.paused &&
          first?.homeFacilityId === 'house-1' &&
          second?.homeFacilityId === null &&
          homes.length === 1;
        return ok
          ? pass(this.expected, 'house-1 is assigned once.', [HOUSED, 'house-1'])
          : fail(this.expected, `${homes.length} homes`, 'Housing assignment was not exclusive.', [
              HOUSED,
            ]);
      },
    },
    {
      id: 'HOU001-SLEEP',
      name: 'Sleep is idle at the house approach',
      testCases: [],
      requirements: ['UR-10-007'],
      purpose:
        'Sleep is the clock phase plus the approach cell. Stopping elsewhere is not enough. Core has no sleep flag.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'During sleep, resident-1 is idle on the house approach.',
      timeoutGameMinutes: 30,
      judge(input) {
        if (asleep(input.observation)) {
          return pass(this.expected, 'Sleep phase and idle at the house approach.', [HOUSED]);
        }

        return monitoring('Sleep at the house approach has not been seen.');
      },
    },
    {
      id: 'HOU001-WAKE',
      name: 'The next work period starts',
      testCases: [],
      requirements: ['UR-10-007'],
      purpose: 'Waking is the clock leaving sleep on the next day.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'Day 2 is in the work phase.',
      timeoutGameMinutes: 1_000,
      after: ['HOU001-SLEEP'],
      judge(input) {
        if (input.observation.clock.day >= 2 && input.observation.clock.phase === 'work') {
          return pass(this.expected, `Day ${input.observation.clock.day} work.`, [HOUSED]);
        }

        return monitoring('The next work period has not started.');
      },
    },
    {
      id: 'HOU001-LABOR',
      name: 'The labor assignment remains',
      testCases: [],
      requirements: ['UR-10-007'],
      purpose: 'Sleep does not clear the facility assignment.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'resident-1 is still assigned to gather-1 after waking.',
      timeoutGameMinutes: 1_000,
      after: ['HOU001-WAKE'],
      judge(input) {
        const kept = input.observation.assignments.some(
          (assignment) => assignment.facilityId === 'gather-1' && assignment.residentId === HOUSED,
        );
        return kept
          ? pass(this.expected, 'gather-1 still has resident-1.', [HOUSED, 'gather-1'])
          : fail(this.expected, 'The assignment is gone.', 'The labor assignment was cleared.', [
              HOUSED,
            ]);
      },
    },
    {
      id: 'HOU001-CAPACITY',
      name: 'Capacity stays exclusive',
      testCases: [],
      requirements: ['UR-10-006'],
      purpose: 'A second resident does not receive the same house.',
      kind: 'NEVER',
      required: true,
      expected: 'At most one resident has a house.',
      violated(input) {
        const homes = input.observation.residents.filter(
          (resident) => resident.homeFacilityId !== null,
        );
        if (homes.length <= 1) {
          return null;
        }

        return fail(
          this.expected,
          homes.map((resident) => resident.id).join(', '),
          'More than one resident is housed.',
          homes.map((resident) => resident.id),
        );
      },
    },
    {
      id: 'HOU001-FINAL',
      name: 'The house and the job are both still there',
      testCases: [],
      requirements: ['UR-10-006', 'UR-10-007'],
      purpose: 'The closing state keeps the home and the assignment.',
      kind: 'FINAL',
      required: true,
      expected: 'resident-1 still has house-1 and gather-1.',
      judge(input) {
        const resident = housed(input.observation);
        const job = input.observation.assignments.some(
          (assignment) => assignment.residentId === HOUSED,
        );
        const ok = resident?.homeFacilityId === 'house-1' && job;
        return ok
          ? pass(this.expected, 'Home and labor remain.', [HOUSED, 'house-1', 'gather-1'])
          : fail(
              this.expected,
              resident?.homeFacilityId ?? 'no home',
              'Home or labor was missing at the end.',
              [HOUSED],
            );
      },
    },
  ],
};
