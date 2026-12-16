import { MVP_STAGE, setWorkerTarget } from 'game-core';
import type { ScenarioContext, ScenarioSeed } from '../types';
import { fail, monitoring, pass, unobservable } from '../runner';
import type { SampleInput } from '../types';
import { flatWorld } from './world';

const RESIDENT = 'resident-1';

function targetHaul(input: SampleInput) {
  return input.observation.hauls.find((haul) => haul.id === input.context.targetHaulId);
}

function reserved(input: SampleInput): boolean {
  return input.observation.reservations.some(
    (reservation) => reservation.haulTaskId === input.context.targetHaulId,
  );
}

function sawReservation(input: SampleInput): boolean {
  return input.history.some((boundary) =>
    boundary.reservationsAdded.some(
      (reservation) => reservation.haulTaskId === input.context.targetHaulId,
    ),
  );
}

function sawCarry(input: SampleInput): boolean {
  const residentId = input.context.targetResidentId;
  if (residentId === null) {
    return false;
  }

  return input.history.some((boundary) =>
    boundary.carriesAdded.some((carry) => carry.residentId === residentId),
  );
}

function deposited(input: SampleInput): boolean {
  const boundary = input.boundary;
  if (boundary === null || input.context.targetHaulId === null) {
    return false;
  }

  const stock = boundary.stockDeltas.some(
    (delta) => delta.resourceId === 'wood' && delta.after > delta.before,
  );
  const released = boundary.reservationsRemoved.some(
    (reservation) => reservation.haulTaskId === input.context.targetHaulId,
  );
  return stock && released && sawCarry(input);
}

export const seedLog001: ScenarioSeed = {
  id: 'SEED-LOG-001',
  version: 1,
  name: 'Resource gathering and deposit',
  description: 'One resident reserves space, picks up wood, and deposits that same haul.',
  requirements: ['UR-09-020', 'SR-09-007', 'SR-09-008'],
  testCases: ['TC-A01'],
  randomSeed: 1,
  timeoutGameMinutes: 400,
  userWaitGameMinutes: 30,
  instructions: ['The gather order is registered at the start.', 'Resume and watch the same haul.'],
  createStage() {
    return {
      ...MVP_STAGE,
      stageId: 'dev-seed-log-001',
      initialMinuteOfDay: 8 * 60,
      housingSeed: 1,
      populationSeed: 1,
      birthChancePerDay: 0,
      agingDeathChancePerDay: 0,
      world: flatWorld(16, 16, [{ id: 'tree-1', x: 8, y: 8, kind: 'timber' }]),
      facilityCatalog: [
        { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
      ],
      initialFacilities: [
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 4, y: 4 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 11, y: 8 }, rotation: 0 },
      ],
      residents: [{ id: RESIDENT, x: 5, y: 8 }],
      resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 2,
          slotCapacityVolume: 8,
          allowedResourceIds: ['wood'],
        },
      ],
      initialStorage: [],
      laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 1 }],
      initialLaborEligibility: [{ residentId: RESIDENT, eligible: true }],
      gatheringCatalog: [
        { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
      ],
      initialSources: [
        { id: 'tree-1', x: 8, y: 8, kind: 'timber', resourceId: 'wood', quantity: 4 },
      ],
      heroCatalog: [],
      initialAcquiredHeroes: [],
      foodCatalog: [],
      mealQuantity: 0,
    };
  },
  setup(state) {
    return setWorkerTarget(state, 'gather-1', 1).state;
  },
  bind(context, observation) {
    const next: ScenarioContext = { ...context, waitHaulIds: [...context.waitHaulIds] };
    const haul =
      next.targetHaulId === null
        ? observation.hauls[0]
        : observation.hauls.find((item) => item.id === next.targetHaulId);

    if (next.targetHaulId === null && haul !== undefined) {
      next.targetHaulId = haul.id;
    }

    if (haul !== undefined && next.targetResidentId === null && haul.residentId !== null) {
      next.targetResidentId = haul.residentId;
    }

    const reservation = observation.reservations.find(
      (item) => item.haulTaskId === next.targetHaulId,
    );
    if (next.targetReservationId === null && reservation !== undefined) {
      next.targetReservationId = reservation.reservationId;
    }

    return next;
  },
  completion: {
    description: 'The bound haul has increased stored wood and released its reservation.',
    met(observation, context) {
      if (context.targetHaulId === null) {
        return false;
      }

      const stillReserved = observation.reservations.some(
        (reservation) => reservation.haulTaskId === context.targetHaulId,
      );
      const stored = observation.stocks.some(
        (stock) => stock.resourceId === 'wood' && stock.quantity > 0,
      );
      return stored && !stillReserved;
    },
  },
  assertions: [
    {
      id: 'LOG001-INITIAL',
      name: 'Initial resident, source, and empty storage',
      testCases: ['TC-A01'],
      requirements: ['UR-09-020'],
      purpose: 'The run starts paused with wood to gather and room to store it.',
      kind: 'INITIAL',
      required: true,
      expected: 'Paused, one resident, wood at the source, no haul and no stored wood.',
      judge(input) {
        const source = input.observation.sources.find((item) => item.resourceId === 'wood');
        const stored = input.observation.stocks.some((stock) => stock.quantity > 0);
        const ok =
          input.observation.clock.paused &&
          input.observation.residents.length === 1 &&
          source !== undefined &&
          source.quantity > 0 &&
          input.observation.hauls.length === 0 &&
          input.observation.carries.length === 0 &&
          !stored;
        return ok
          ? pass(this.expected, 'Initial world matches.', [RESIDENT])
          : fail(
              this.expected,
              'Initial world does not match.',
              'The opening state was not the gather scene.',
              [RESIDENT],
            );
      },
    },
    {
      id: 'LOG001-ORDER',
      name: 'Gather order is registered',
      testCases: ['TC-A01'],
      requirements: ['UR-09-020'],
      purpose: 'The scripted core command assigns the resident.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'resident-1 is assigned to gather-1.',
      timeoutGameMinutes: 5,
      judge(input) {
        const assigned = input.observation.assignments.some(
          (assignment) =>
            assignment.facilityId === 'gather-1' && assignment.residentId === RESIDENT,
        );
        return assigned
          ? pass(this.expected, 'gather-1 assigned resident-1.', [RESIDENT, 'gather-1'])
          : monitoring('No assignment yet.');
      },
    },
    {
      id: 'LOG001-HAUL',
      name: 'One haul is bound',
      testCases: ['TC-A01'],
      requirements: ['UR-09-020'],
      purpose: 'Later checks use the first haul id only.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'A gather haul id is kept as the target.',
      timeoutGameMinutes: 30,
      after: ['LOG001-ORDER'],
      judge(input) {
        if (input.context.targetHaulId === null) {
          return monitoring('No haul yet.');
        }

        return pass(this.expected, input.context.targetHaulId, [input.context.targetHaulId]);
      },
    },
    {
      id: 'LOG001-RESERVED',
      name: 'The bound haul reserves storage',
      testCases: ['TC-A01'],
      requirements: ['UR-09-020', 'SR-09-007'],
      purpose: 'The reservation belongs to the bound haul.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'An inbound reservation names the bound haul.',
      timeoutGameMinutes: 60,
      after: ['LOG001-HAUL'],
      judge(input) {
        if (reserved(input) || sawReservation(input)) {
          return pass(this.expected, input.context.targetReservationId ?? 'reservation', [
            input.context.targetHaulId ?? '',
            input.context.targetReservationId ?? '',
          ]);
        }

        if (deposited(input)) {
          return unobservable(
            this.expected,
            'Stock changed first.',
            'The reservation was not in a sampled state.',
            [input.context.targetHaulId ?? ''],
          );
        }

        return monitoring('No reservation for the bound haul yet.');
      },
    },
    {
      id: 'LOG001-SOURCE',
      name: 'The resident reaches the source',
      testCases: ['TC-A01'],
      requirements: ['SR-09-008'],
      purpose: 'Arrival is the resident standing on the source during gathering.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'The bound resident is on the source cell while the haul is gathering.',
      timeoutGameMinutes: 120,
      after: ['LOG001-RESERVED'],
      judge(input) {
        const haul = targetHaul(input);
        const resident = input.observation.residents.find(
          (item) => item.id === input.context.targetResidentId,
        );
        if (
          haul !== undefined &&
          resident !== undefined &&
          haul.phase === 'gathering' &&
          resident.x === haul.approachX &&
          resident.y === haul.approachY
        ) {
          return pass(this.expected, `${resident.id} at ${resident.x},${resident.y}`, [
            resident.id,
            haul.id,
          ]);
        }

        if (sawCarry(input) && (haul === undefined || haul.phase !== 'gathering')) {
          return unobservable(
            this.expected,
            'The haul left the source.',
            'Source arrival was not in a sampled state.',
            [input.context.targetHaulId ?? ''],
          );
        }

        return monitoring('Not at the source yet.');
      },
    },
    {
      id: 'LOG001-CARRY',
      name: 'The bound haul is carried',
      testCases: ['TC-A01'],
      requirements: ['SR-09-008'],
      purpose: 'An empty carry at the start is not a completed haul.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'A carry is added for the bound resident after the haul is acquired.',
      timeoutGameMinutes: 180,
      after: ['LOG001-SOURCE'],
      judge(input) {
        const added = input.boundary?.carriesAdded.some(
          (carry) =>
            carry.residentId === input.context.targetResidentId && carry.resourceId === 'wood',
        );
        if (added) {
          return pass(this.expected, `Carry for ${input.context.targetResidentId}`, [
            input.context.targetHaulId ?? '',
            input.context.targetResidentId ?? '',
          ]);
        }

        if (deposited(input) && !sawCarry(input)) {
          return unobservable(
            this.expected,
            'The deposit was visible without a carry.',
            'The acquire was not sampled.',
            [input.context.targetHaulId ?? ''],
          );
        }

        return monitoring('No carry for the bound haul yet.');
      },
    },
    {
      id: 'LOG001-STORAGE',
      name: 'The resident reaches storage',
      testCases: ['TC-A01'],
      requirements: ['SR-09-008'],
      purpose: 'The storage approach is the cell recorded while the haul phase is to-storage.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'The bound resident is on the storage approach after walking with the carry.',
      timeoutGameMinutes: 240,
      after: ['LOG001-CARRY'],
      judge(input) {
        const previous = input.previous?.hauls.find(
          (haul) => haul.id === input.context.targetHaulId,
        );
        const resident = input.observation.residents.find(
          (item) => item.id === input.context.targetResidentId,
        );
        if (
          previous?.phase === 'to-storage' &&
          resident !== undefined &&
          previous.approachX !== null &&
          resident.x === previous.approachX &&
          resident.y === previous.approachY
        ) {
          return pass(this.expected, `${resident.id} at ${resident.x},${resident.y}`, [
            resident.id,
          ]);
        }

        if (deposited(input)) {
          return unobservable(
            this.expected,
            'The deposit completed without a sampled stop at storage.',
            'Storage arrival was not in a sampled state.',
            [input.context.targetHaulId ?? ''],
          );
        }

        return monitoring('Not at storage yet.');
      },
    },
    {
      id: 'LOG001-DEPOSIT',
      name: 'The same haul is stored and released',
      testCases: ['TC-A01'],
      requirements: ['UR-09-020', 'SR-09-008'],
      purpose:
        'Stored wood and reservation release refer to the bound haul, after a carry existed.',
      kind: 'EVENTUAL',
      required: true,
      expected:
        'Wood stock rises and the bound reservation is released after that haul was carried.',
      timeoutGameMinutes: 280,
      after: ['LOG001-CARRY'],
      judge(input) {
        if (deposited(input)) {
          return pass(this.expected, 'Stock increased and the bound reservation was released.', [
            input.context.targetHaulId ?? '',
          ]);
        }

        return monitoring('The bound haul is not deposited yet.');
      },
    },
    {
      id: 'LOG001-SEQUENCE',
      name: 'Reserve, gather, carry, then deposit',
      testCases: ['TC-A01'],
      requirements: ['SR-09-008'],
      purpose: 'The lifecycle order is across separate transitions of one haul.',
      kind: 'SEQUENCE',
      required: true,
      expected: 'Reservation, gathering, carry, then deposit happen on separate transitions.',
      timeoutGameMinutes: 280,
      after: ['LOG001-HAUL'],
      sequence: [
        {
          id: 'reserved',
          seen: (input) =>
            input.boundary?.reservationsAdded.some(
              (reservation) => reservation.haulTaskId === input.context.targetHaulId,
            ) ?? false,
        },
        {
          id: 'gathering',
          seen: (input) => targetHaul(input)?.phase === 'gathering',
        },
        {
          id: 'carried',
          seen: (input) =>
            input.boundary?.carriesAdded.some(
              (carry) =>
                carry.residentId === input.context.targetResidentId && carry.resourceId === 'wood',
            ) ?? false,
        },
        { id: 'deposited', seen: (input) => deposited(input) },
      ],
    },
    {
      id: 'LOG001-INVARIANTS',
      name: 'Logistics invariants hold',
      testCases: ['TC-A01'],
      requirements: ['SR-09-008'],
      purpose: 'The running state does not report an invariant breach.',
      kind: 'ALWAYS',
      required: true,
      expected: 'No logistics invariant id is reported.',
      violated(input) {
        if (input.observation.violationIds.length === 0) {
          return null;
        }

        return fail(
          this.expected,
          input.observation.violationIds.join(', '),
          'An invariant id was reported.',
          [input.context.targetHaulId ?? ''],
        );
      },
    },
    {
      id: 'LOG001-FINAL',
      name: 'Stored wood remains after the haul',
      testCases: ['TC-A01'],
      requirements: ['SR-09-008'],
      purpose: 'The closing state still shows the deposited wood.',
      kind: 'FINAL',
      required: true,
      expected: 'Wood is stored and the bound haul has no reservation.',
      judge(input) {
        const stored = input.observation.stocks.some(
          (stock) => stock.resourceId === 'wood' && stock.quantity > 0,
        );
        const stillReserved = input.observation.reservations.some(
          (reservation) => reservation.haulTaskId === input.context.targetHaulId,
        );
        return stored && !stillReserved
          ? pass(this.expected, 'Wood is stored without the bound reservation.', [
              input.context.targetHaulId ?? '',
            ])
          : fail(
              this.expected,
              `stored ${stored} reserved ${stillReserved}`,
              'The closing stock was not the bound deposit.',
              [input.context.targetHaulId ?? ''],
            );
      },
    },
  ],
};
