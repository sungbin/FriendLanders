import {
  MVP_STAGE,
  setWorkerTarget,
  storedQuantity,
  totalQuantity,
  type GameState,
} from 'game-core';
import { flatWorld } from './world';

function sample(state: GameState) {
  const carry = (direction: 'input' | 'output') =>
    state.production.carries
      .filter((item) => item.direction === direction)
      .reduce((sum, item) => sum + item.quantity, 0);
  return {
    reserved: state.economy.inboundReservations
      .filter((r) => r.resourceId === 'plank')
      .reduce((n, r) => n + r.quantity, 0),
    wood: totalQuantity(state, 'wood'),
    plank: totalQuantity(state, 'plank'),
    storedWood: storedQuantity(state, 'wood'),
    storedPlank: storedQuantity(state, 'plank'),
    buffer: state.production.outputBuffer.reduce((sum, item) => sum + item.quantity, 0),
    input: state.production.inputStock.reduce((sum, item) => sum + item.quantity, 0),
    carryIn: carry('input'),
    carryOut: carry('output'),
    work: state.production.work.length,
  };
}

export type ProductionTrace = readonly ReturnType<typeof sample>[];

function stage(allowPlank: boolean) {
  return {
    ...MVP_STAGE,
    stageId: 'fg07-cycle',
    world: flatWorld(10, 8, []),
    initialMinuteOfDay: 480,
    workStartMinute: 0,
    workEndMinute: 1439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    facilityCatalog: ['mill', 'storage'].map((kind) => ({
      kind,
      width: 1,
      depth: 1,
      rotationAllowed: false,
    })),
    initialFacilities: [
      { id: 'mill-1', kind: 'mill', anchor: { x: 2, y: 3 }, rotation: 0 as const },
      { id: 'storage-1', kind: 'storage', anchor: { x: 5, y: 3 }, rotation: 0 as const },
    ],
    residents: [{ id: 'resident-1', x: 3, y: 3 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    laborCatalog: [{ facilityKind: 'mill', maxWorkers: 1 }],
    resourceCatalog: ['wood', 'plank'].map((id) => ({ id, unitVolume: 1 })),
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 2,
        slotCapacityVolume: 4,
        allowedResourceIds: allowPlank ? ['wood', 'plank'] : ['wood'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 2 },
      { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'wood', quantity: 1 },
    ],
    productionCatalog: [
      {
        facilityKind: 'mill',
        jobId: 'saw',
        inputs: [{ resourceId: 'wood', quantity: 1 }],
        outputs: [{ resourceId: 'plank', quantity: 1 }],
        outputCapacity: 1,
      },
    ],
    initialOutputBuffer: [],
    initialSources: [],
    gatheringCatalog: [],
    constructionCatalog: [],
    foodCatalog: [],
    mealQuantity: 0,
    initialFood: [],
  };
}

const timing = {
  version: 1,
  stepMs: 50,
  steps: 240,
  setup(state: GameState) {
    const order = setWorkerTarget(state, 'mill-1', 1);
    if (!order.ok) throw Error(order.reason);
    return order.state;
  },
  sample,
};

export const cycle = {
  ...timing,
  id: 'SEED-FG07-CYCLE',
  createStage: () => stage(true),
  checks: {
    made(trace: ProductionTrace) {
      const ready = trace.findIndex(
        (row) =>
          row.buffer === 1 &&
          row.plank === 1 &&
          row.wood === 2 &&
          row.storedPlank === 0 &&
          row.carryOut === 0,
      );
      const supplied = trace.findIndex((row) => row.carryIn === 1 || row.input === 1);
      const worked = trace.findIndex((row) => row.work === 1 && row.wood === 3 && row.plank === 0);
      const before = ready > 0 ? trace.slice(0, ready) : [];
      let hold = 0;
      for (
        let i = ready;
        i > 0 &&
        i < trace.length &&
        trace[i]?.buffer === 1 &&
        trace[i]?.plank === 1 &&
        trace[i]?.storedPlank === 0;
        i += 1
      )
        hold += 1;
      return {
        pass:
          ready > supplied &&
          supplied >= 0 &&
          worked > supplied &&
          worked < ready &&
          before.every((row) => row.plank === 0 && row.buffer === 0) &&
          hold >= 2,
        actual: JSON.stringify({
          ready,
          supplied,
          worked,
          hold,
          at: trace[ready],
          end: trace.at(-1),
        }),
      };
    },
    conserved(trace: ProductionTrace) {
      const broken = trace.findIndex(
        (row) => row.wood + row.plank !== 3 || row.buffer > 1 || row.buffer < 0,
      );
      return {
        pass: trace[0]?.wood === 3 && trace[0]?.plank === 0 && broken === -1,
        actual: JSON.stringify({ samples: trace.length, broken, sample: trace[broken] }),
      };
    },
    resumed(trace: ProductionTrace) {
      const held = trace.findIndex(
        (row) =>
          row.buffer === 1 &&
          row.plank === 1 &&
          row.wood === 2 &&
          row.work === 0 &&
          row.storedPlank === 0 &&
          row.carryOut === 0,
      );
      const again = trace.findIndex(
        (row, i) =>
          i > held &&
          row.input === 1 &&
          row.work === 1 &&
          row.plank === 1 &&
          row.buffer === 1 &&
          row.storedPlank === 0 &&
          row.reserved === 1,
      );
      const second = trace.findIndex(
        (row, i) =>
          i > again && row.plank === 2 && row.wood === 1 && row.buffer === 1 && row.reserved === 1,
      );
      const stored = trace.findIndex(
        (row, i) =>
          i > second &&
          row.storedPlank === 1 &&
          row.buffer === 1 &&
          row.carryOut === 0 &&
          row.reserved === 0,
      );
      const paused =
        held > 0 &&
        again > held &&
        trace.slice(held, again).every((row) => row.work === 0 && row.plank === 1);
      return {
        pass:
          paused &&
          second > again &&
          stored > second &&
          trace.every((row) => row.wood + row.plank === 3),
        actual: JSON.stringify({
          held,
          again,
          second,
          stored,
          at: trace[again],
          end: trace.at(-1),
        }),
      };
    },
  },
};

export const stay = {
  ...timing,
  id: 'SEED-FG07-STAY',
  createStage: () => stage(false),
  checks: {
    stayed(trace: ProductionTrace) {
      const held = trace.findIndex(
        (row) => row.buffer === 1 && row.plank === 1 && row.wood === 2 && row.input === 1,
      );
      const after = held >= 0 ? trace.slice(held) : [];
      return {
        pass:
          trace[0]?.wood === 3 &&
          trace[0]?.plank === 0 &&
          held > 0 &&
          after.every(
            (row) =>
              row.work === 0 &&
              row.buffer === 1 &&
              row.plank === 1 &&
              row.storedPlank === 0 &&
              row.wood === 2 &&
              row.carryOut === 0,
          ) &&
          trace.every((row) => row.wood + row.plank === 3),
        actual: JSON.stringify({ held, end: trace.at(-1) }),
      };
    },
  },
};
