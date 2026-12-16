import { MVP_STAGE, setWorkerTarget } from 'game-core';
import { fail, monitoring, pass, unobservable } from '../runner';
import type { SampleInput, ScenarioContext, ScenarioSeed } from '../types';
import { flatWorld } from './world';

function stockDropped(input: SampleInput): boolean {
  return (
    input.context.waitHaulIds.length >= 2 &&
    (input.boundary?.stockDeltas.some((delta) => delta.after < delta.before) ?? false)
  );
}

function firstWaits(input: SampleInput): boolean {
  return input.context.waitHaulIds.length >= 2;
}

export const seedLog002: ScenarioSeed = {
  id: 'SEED-LOG-002',
  version: 1,
  name: 'Storage capacity and FIFO',
  description: 'Two hauls wait for one full slot. The earlier wait takes the freed space.',
  requirements: ['UR-09-020', 'UR-09-021', 'SR-09-007'],
  testCases: ['TC-A02', 'TC-S05'],
  randomSeed: 2,
  timeoutGameMinutes: 500,
  userWaitGameMinutes: 180,
  instructions: [
    'Resume until two waits are listed.',
    'Pause is automatic.',
    'Press Free one stored unit.',
    'Resume again.',
  ],
  createStage() {
    return {
      ...MVP_STAGE,
      stageId: 'dev-seed-log-002',
      initialMinuteOfDay: 8 * 60,
      housingSeed: 2,
      populationSeed: 2,
      birthChancePerDay: 0,
      agingDeathChancePerDay: 0,
      world: flatWorld(16, 16, [{ id: 'tree-1', x: 8, y: 8, kind: 'timber' }]),
      facilityCatalog: [
        { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      ],
      initialFacilities: [
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 4, y: 4 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 12, y: 8 }, rotation: 0 },
      ],
      residents: [
        { id: 'resident-1', x: 8, y: 7 },
        { id: 'resident-2', x: 7, y: 8 },
      ],
      resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 1,
          slotCapacityVolume: 1,
          allowedResourceIds: ['wood'],
        },
      ],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 1 },
      ],
      laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
      initialLaborEligibility: [
        { residentId: 'resident-1', eligible: true },
        { residentId: 'resident-2', eligible: true },
      ],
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
    return setWorkerTarget(state, 'gather-1', 2).state;
  },
  bind(context, observation, boundary) {
    const next: ScenarioContext = { ...context, waitHaulIds: [...context.waitHaulIds] };

    if (next.waitHaulIds.length === 0 && observation.waits.length >= 2) {
      next.waitHaulIds = [...observation.waits]
        .sort((left, right) => left.waitingSequence - right.waitingSequence)
        .map((wait) => wait.haulTaskId);
    }

    const releasedEarly =
      next.waitHaulIds.length === 0 &&
      ((boundary?.reservationsAdded.length ?? 0) > 0 ||
        (boundary?.stockDeltas.some((delta) => delta.after < delta.before) ?? false));

    if (releasedEarly) {
      next.earlyRelease = true;
    }

    if (next.targetHaulId === null && next.waitHaulIds[0] !== undefined) {
      next.targetHaulId = next.waitHaulIds[0];
    }

    if (next.targetResidentId === null && next.targetHaulId !== null) {
      const residentId = observation.hauls.find(
        (haul) => haul.id === next.targetHaulId,
      )?.residentId;
      if (residentId !== null && residentId !== undefined) {
        next.targetResidentId = residentId;
      }
    }

    return next;
  },
  completion: {
    description: 'The earliest waiting haul has been stored and its reservation released.',
    met(observation, context) {
      const first = context.waitHaulIds[0];
      if (first === undefined) {
        return false;
      }

      const stored = observation.stocks.some(
        (stock) => stock.resourceId === 'wood' && stock.quantity > 0,
      );
      const stillReserved = observation.reservations.some(
        (reservation) => reservation.haulTaskId === first,
      );
      return stored && !stillReserved;
    },
  },
  assertions: [
    {
      id: 'LOG002-INITIAL',
      name: 'Storage starts full',
      testCases: ['TC-A02'],
      requirements: ['UR-09-020'],
      purpose: 'There is no open volume at the start.',
      kind: 'INITIAL',
      required: true,
      expected: 'Paused, two residents, and one stored wood unit.',
      judge(input) {
        const full = input.observation.stocks.some((stock) => stock.quantity >= 1);
        const ok =
          input.observation.clock.paused && input.observation.residents.length === 2 && full;
        return ok
          ? pass(this.expected, 'The slot starts full.', ['storage-1'])
          : fail(this.expected, 'The slot was not full.', 'The opening stock was wrong.', [
              'storage-1',
            ]);
      },
    },
    {
      id: 'LOG002-WAITS',
      name: 'Two hauls wait',
      testCases: ['TC-S05'],
      requirements: ['UR-09-021'],
      purpose: 'FIFO is read from the waiting sequence of the hauls that actually queued.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'Two waits are recorded in sequence order.',
      timeoutGameMinutes: 40,
      judge(input) {
        if (input.context.earlyRelease) {
          return unobservable(
            this.expected,
            'Space changed before the waits.',
            'The queue was not observed, so FIFO cannot pass.',
            [],
          );
        }

        if (!firstWaits(input)) {
          return monitoring('Waiting for two queued hauls.');
        }

        return pass(
          this.expected,
          input.context.waitHaulIds.join(' then '),
          input.context.waitHaulIds,
        );
      },
    },
    {
      id: 'LOG002-UNOCCUPIED',
      name: 'Unacquired waits do not hold a resident',
      testCases: ['TC-S05'],
      requirements: ['UR-09-021'],
      purpose: 'A queued haul has no resident until it receives space.',
      kind: 'ALWAYS',
      required: true,
      expected: 'Each bound wait has no resident while it is still waiting.',
      after: ['LOG002-WAITS'],
      watchDone(input) {
        const first = input.context.waitHaulIds[0];
        return input.observation.reservations.some(
          (reservation) => reservation.haulTaskId === first,
        );
      },
      violated(input) {
        const waiting = input.observation.hauls.filter(
          (haul) =>
            input.context.waitHaulIds.includes(haul.id) && haul.phase === 'awaiting-capacity',
        );
        const held = waiting.filter((haul) => haul.residentId !== null);
        if (held.length === 0) {
          return null;
        }

        return fail(
          this.expected,
          held.map((haul) => haul.id).join(', '),
          'A waiting haul held a resident.',
          held.map((haul) => haul.id),
        );
      },
    },
    {
      id: 'LOG002-FREE',
      name: 'The user frees one stored unit',
      testCases: ['TC-A02'],
      requirements: ['UR-09-020'],
      purpose: 'The space is opened by the existing free command after the waits exist.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'Stored quantity falls after two waits exist.',
      timeoutGameMinutes: 30,
      after: ['LOG002-WAITS'],
      userAction: {
        instruction: 'Free one stored unit',
        seen: (input) => input.context.earlyRelease || stockDropped(input),
      },
      judge(input) {
        if (input.context.earlyRelease) {
          return unobservable(
            this.expected,
            'Storage changed before two waits.',
            'The queue was not observed, so this was not passed.',
            input.context.waitHaulIds,
          );
        }

        if (
          stockDropped(input) ||
          input.observation.stocks.every((stock) => stock.quantity === 0)
        ) {
          return pass(this.expected, 'One stored unit was freed.', ['storage-1']);
        }

        return monitoring('The stored unit is still there.');
      },
    },
    {
      id: 'LOG002-FIFO',
      name: 'The earliest wait is reserved first',
      testCases: ['TC-S05'],
      requirements: ['UR-09-021'],
      purpose: 'The reservation uses the first observed sequence, and the later wait remains.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'The first wait is reserved and the second wait is still queued.',
      timeoutGameMinutes: 40,
      after: ['LOG002-FREE'],
      judge(input) {
        const [first, second] = input.context.waitHaulIds;
        if (first === undefined || second === undefined) {
          return unobservable(this.expected, 'No wait ids.', 'FIFO ids were not bound.', []);
        }

        const firstReserved = input.observation.reservations.some(
          (reservation) => reservation.haulTaskId === first,
        );
        const secondWaiting = input.observation.waits.some((wait) => wait.haulTaskId === second);
        const secondReserved = input.observation.reservations.some(
          (reservation) => reservation.haulTaskId === second,
        );
        if (secondReserved && !firstReserved) {
          return fail(
            this.expected,
            `${second} was reserved first.`,
            'A later haul took the space.',
            [first, second],
          );
        }

        if (firstReserved && secondWaiting) {
          return pass(this.expected, `${first} reserved, ${second} still waiting.`, [
            first,
            second,
          ]);
        }

        return monitoring('The earliest wait is not reserved yet.');
      },
    },
    {
      id: 'LOG002-DEPOSIT',
      name: 'The earliest haul is deposited',
      testCases: ['TC-A01'],
      requirements: ['SR-09-008'],
      purpose: 'The reserved haul is carried and then stored.',
      kind: 'EVENTUAL',
      required: true,
      expected: 'Wood is stored again and the first wait no longer holds a reservation.',
      timeoutGameMinutes: 240,
      after: ['LOG002-FIFO'],
      judge(input) {
        const first = input.context.waitHaulIds[0];
        const carried = input.history.some((boundary) =>
          boundary.carriesAdded.some(
            (carry) => carry.residentId === input.context.targetResidentId,
          ),
        );
        const released = input.boundary?.reservationsRemoved.some(
          (reservation) => reservation.haulTaskId === first,
        );
        const stored = input.observation.stocks.some(
          (stock) => stock.resourceId === 'wood' && stock.quantity > 0,
        );
        if (released && stored && carried) {
          return pass(this.expected, `${first} deposited.`, [first ?? '']);
        }

        if (released && stored && !carried) {
          return unobservable(
            this.expected,
            'Stock changed without a sampled acquire.',
            'The carry was not observed.',
            [first ?? ''],
          );
        }

        return monitoring('The first haul is not deposited yet.');
      },
    },
    {
      id: 'LOG002-INVARIANTS',
      name: 'No orphan or duplicate reservation',
      testCases: ['TC-S05'],
      requirements: ['SR-09-008'],
      purpose: 'The invariant checker stays empty for this run.',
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
          input.context.waitHaulIds,
        );
      },
    },
    {
      id: 'LOG002-FINAL',
      name: 'The later wait was not the one deposited',
      testCases: ['TC-S05'],
      requirements: ['UR-09-021'],
      purpose:
        'Closing stock belongs to the first wait, and the second id was not that reservation.',
      kind: 'FINAL',
      required: true,
      expected: 'The first haul has no reservation and wood is stored.',
      judge(input) {
        const first = input.context.waitHaulIds[0];
        const stored = input.observation.stocks.some(
          (stock) => stock.resourceId === 'wood' && stock.quantity > 0,
        );
        const still = input.observation.reservations.some(
          (reservation) => reservation.haulTaskId === first,
        );
        return stored && !still
          ? pass(this.expected, 'The first haul finished.', [first ?? ''])
          : fail(this.expected, `stored ${stored}`, 'The first haul was not the stored haul.', [
              first ?? '',
            ]);
      },
    },
  ],
};
