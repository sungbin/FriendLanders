import { MVP_STAGE, setWorkerTarget } from 'game-core';
import { fail, monitoring, pass } from '../runner';
import type { ScenarioContext, ScenarioSeed } from '../types';
import { flatWorld } from './world';

const OPENING = 7 * 60 + 50;

export const seedPop001: ScenarioSeed = {
  id: 'SEED-POP-001',
  version: 1,
  name: 'Population lifecycle',
  description:
    'The elder dies of aging, one new resident grows up, and the original child is assigned only after becoming an adult. Age bounds are scene values.',
  requirements: ['UR-05-006', 'UR-05-010', 'UR-06-004', 'UR-06-013'],
  testCases: [],
  randomSeed: 1,
  timeoutGameMinutes: 180,
  userWaitGameMinutes: 30,
  instructions: [
    'Resume. The morning judgment and the child growing into a worker follow the clock.',
  ],
  createStage() {
    return {
      ...MVP_STAGE,
      stageId: 'dev-seed-pop-001',
      initialMinuteOfDay: OPENING,
      adultAtMinute: 30,
      elderlyAtMinute: 1_000,
      populationSeed: 1,
      birthChancePerDay: 1,
      agingDeathChancePerDay: 1,
      maxBirthsPerJudgment: 1,
      housingCatalog: [{ facilityKind: 'house', residentCapacity: 1 }],
      housingSeed: 1,
      world: flatWorld(16, 16, [{ id: 'tree-1', x: 8, y: 8, kind: 'timber' }]),
      facilityCatalog: [
        { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [
        { id: 'house-1', kind: 'house', anchor: { x: 3, y: 3 }, rotation: 0 },
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 6, y: 8 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 10, y: 8 }, rotation: 0 },
      ],
      residents: [
        { id: 'elder-1', x: 4, y: 4, sex: 'male', bornAtMinute: OPENING - 1_000 },
        { id: 'woman-1', x: 5, y: 5, sex: 'female', bornAtMinute: OPENING - 200 },
        { id: 'man-1', x: 8, y: 5, sex: 'male', bornAtMinute: OPENING - 200 },
        { id: 'child-1', x: 12, y: 12, sex: 'female', bornAtMinute: OPENING },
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
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 8 },
      ],
      laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
      initialLaborEligibility: [
        { residentId: 'woman-1', eligible: true },
        { residentId: 'child-1', eligible: true },
      ],
      gatheringCatalog: [
        { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
      ],
      initialSources: [
        { id: 'tree-1', x: 8, y: 8, kind: 'timber', resourceId: 'wood', quantity: 4 },
      ],
      foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 500 }],
      mealQuantity: 1,
      initialFood: [
        { residentId: 'elder-1', hungryAt: OPENING + 500, lastMealAt: OPENING },
        { residentId: 'woman-1', hungryAt: OPENING + 500, lastMealAt: OPENING },
        { residentId: 'man-1', hungryAt: OPENING + 500, lastMealAt: OPENING },
        { residentId: 'child-1', hungryAt: OPENING + 500, lastMealAt: OPENING },
      ],
    };
  },
  setup(state) {
    return setWorkerTarget(state, 'gather-1', 2).state;
  },
  bind(context, _observation, boundary) {
    const next: ScenarioContext = { ...context, waitHaulIds: [...context.waitHaulIds] };
    const born = boundary?.residentIdsAdded.find((id) => id !== 'child-1');
    if (next.bornResidentId === null && born !== undefined) {
      next.bornResidentId = born;
    }

    return next;
  },
  completion: {
    description: 'The elder died of aging, the born resident is an adult, and child-1 is assigned.',
    met(observation, context) {
      const born = observation.residents.find((resident) => resident.id === context.bornResidentId);
      const elder = observation.deaths.find((death) => death.residentId === 'elder-1');
      const childAssigned = observation.assignments.some(
        (assignment) => assignment.residentId === 'child-1',
      );
      return elder?.cause === 'aging' && born?.stage === 'adult' && childAssigned;
    },
  },
  assertions: [
    {
      id: 'POP001-INITIAL',
      name: 'Stages at the start',
      testCases: [],
      requirements: ['UR-05-010', 'UR-06-004'],
      purpose: 'The elder, adults, and child are distinct before the clock runs.',
      kind: 'INITIAL',
      required: true,
      expected: 'elder-1 is elderly, the adults are adults, and child-1 is a child and unassigned.',
      judge(input) {
        const stageOf = (id: string) =>
          input.observation.residents.find((resident) => resident.id === id)?.stage;
        const childAssigned = input.observation.assignments.some(
          (assignment) => assignment.residentId === 'child-1',
        );
        const ok =
          input.observation.clock.paused &&
          stageOf('elder-1') === 'elderly' &&
          stageOf('woman-1') === 'adult' &&
          stageOf('man-1') === 'adult' &&
          stageOf('child-1') === 'child' &&
          !childAssigned &&
          input.observation.deaths.length === 0;
        return ok
          ? pass(this.expected, 'Opening stages match.', ['elder-1', 'child-1'])
          : fail(
              this.expected,
              'Opening stages do not match.',
              'The population scene was not in its opening stages.',
              ['child-1'],
            );
      },
    },
    {
      id: 'POP001-AGING',
      name: 'The elder dies of aging',
      testCases: [],
      requirements: ['UR-05-006'],
      purpose: 'The death cause is aging, not starvation, and it is elder-1.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'elder-1 is recorded with cause aging.',
      timeoutGameMinutes: 40,
      judge(input) {
        const death = input.observation.deaths.find((item) => item.residentId === 'elder-1');
        if (death?.cause === 'starvation') {
          return fail(this.expected, 'elder-1 starvation', 'The elder death was starvation.', [
            'elder-1',
          ]);
        }

        if (death?.cause === 'aging') {
          return pass(this.expected, 'elder-1 aging', ['elder-1']);
        }

        return monitoring('elder-1 has not died.');
      },
    },
    {
      id: 'POP001-BIRTH',
      name: 'One resident is born',
      testCases: [],
      requirements: ['UR-05-010'],
      purpose: 'The new id is bound and is not child-1.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'A new resident id is bound as the born resident.',
      timeoutGameMinutes: 40,
      judge(input) {
        if (input.context.bornResidentId === null) {
          return monitoring('No birth yet.');
        }

        if (input.context.bornResidentId === 'child-1') {
          return fail(this.expected, 'child-1', 'The existing child was treated as the birth.', [
            'child-1',
          ]);
        }

        return pass(this.expected, input.context.bornResidentId, [input.context.bornResidentId]);
      },
    },
    {
      id: 'POP001-GROWTH',
      name: 'The born resident grows up',
      testCases: [],
      requirements: ['UR-06-013'],
      purpose: 'Growth is a later stage change of the born id.',
      kind: 'SEQUENCE',
      required: true,
      expected: 'The born id appears, then that same id changes from child to adult.',
      timeoutGameMinutes: 80,
      sequence: [
        {
          id: 'born',
          seen: (input) =>
            input.boundary?.residentIdsAdded.includes(input.context.bornResidentId ?? '') ?? false,
        },
        {
          id: 'adult',
          seen: (input) =>
            input.boundary?.stageChanges.some(
              (change) =>
                change.id === input.context.bornResidentId &&
                change.from === 'child' &&
                change.to === 'adult',
            ) ?? false,
        },
      ],
    },
    {
      id: 'POP001-CHILD-LIMIT',
      name: 'The child is not assigned while a child',
      testCases: [],
      requirements: ['UR-06-004'],
      purpose: 'Eligibility on the record does not assign a child.',
      kind: 'NEVER',
      required: true,
      expected: 'child-1 has no facility assignment while still a child.',
      watchDone(input) {
        return (
          input.observation.residents.find((resident) => resident.id === 'child-1')?.stage ===
          'adult'
        );
      },
      violated(input) {
        const child = input.observation.residents.find((resident) => resident.id === 'child-1');
        const assigned = input.observation.assignments.some(
          (assignment) => assignment.residentId === 'child-1',
        );
        if (child?.stage === 'child' && assigned) {
          return fail(this.expected, 'child-1 assigned', 'A child was assigned to labor.', [
            'child-1',
          ]);
        }

        return null;
      },
    },
    {
      id: 'POP001-CHILD-ADULT',
      name: 'The original child becomes an adult',
      testCases: [],
      requirements: ['UR-06-013'],
      purpose: 'This growth belongs to child-1, not the born resident.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'child-1 changes from child to adult.',
      timeoutGameMinutes: 80,
      judge(input) {
        const change = input.boundary?.stageChanges.find((item) => item.id === 'child-1');
        if (change?.from === 'child' && change.to === 'adult') {
          return pass(this.expected, 'child-1 became an adult.', ['child-1']);
        }

        const other = input.boundary?.stageChanges.find(
          (item) => item.id === input.context.bornResidentId,
        );
        if (other !== undefined && change === undefined) {
          return monitoring('A different resident changed stage.');
        }

        return monitoring('child-1 is still a child.');
      },
    },
    {
      id: 'POP001-ASSIGNED',
      name: 'The grown child is assigned',
      testCases: [],
      requirements: ['UR-06-013'],
      purpose: 'Assignment is a facility seat, which is separate from becoming an adult.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'child-1 is assigned to gather-1 after becoming an adult.',
      timeoutGameMinutes: 40,
      after: ['POP001-CHILD-ADULT'],
      judge(input) {
        const adult =
          input.observation.residents.find((resident) => resident.id === 'child-1')?.stage ===
          'adult';
        const assigned = input.observation.assignments.some(
          (assignment) =>
            assignment.facilityId === 'gather-1' && assignment.residentId === 'child-1',
        );
        if (adult && assigned) {
          return pass(this.expected, 'child-1 is assigned.', ['child-1', 'gather-1']);
        }

        if (!adult) {
          return fail(
            this.expected,
            'child-1 is not an adult.',
            'Assignment was checked on a child.',
            ['child-1'],
          );
        }

        return monitoring('child-1 is adult and not assigned yet.');
      },
    },
    {
      id: 'POP001-FINAL',
      name: 'Aging, birth, and assignment stay distinct',
      testCases: [],
      requirements: ['UR-05-006', 'UR-06-004'],
      purpose: 'The closing state still names the same ids.',
      kind: 'FINAL',
      required: true,
      expected: 'elder-1 died of aging, the born resident is an adult, and child-1 is assigned.',
      judge(input) {
        const born = input.observation.residents.find(
          (resident) => resident.id === input.context.bornResidentId,
        );
        const elder = input.observation.deaths.find((death) => death.residentId === 'elder-1');
        const assigned = input.observation.assignments.some(
          (assignment) => assignment.residentId === 'child-1',
        );
        const ok = elder?.cause === 'aging' && born?.stage === 'adult' && assigned;
        return ok
          ? pass(this.expected, `${born?.id} adult, child-1 assigned, elder-1 aging.`, [
              'elder-1',
              born?.id ?? '',
              'child-1',
            ])
          : fail(
              this.expected,
              `elder ${elder?.cause ?? 'none'}, born ${born?.stage ?? 'missing'}`,
              'The closing population state mixed the residents.',
              ['elder-1', 'child-1'],
            );
      },
    },
  ],
};
