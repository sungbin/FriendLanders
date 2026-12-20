import {
  requestOutputTransfer,
  availableForNewSupply,
  setWorkerTarget,
  storedQuantity,
  totalQuantity,
  type GameState,
} from 'game-core';
import { interrupt } from './fg09-hauls';

function sample(s: GameState) {
  return {
    cell: s.residents[0]!.cell,
    source: s.production.outputBuffer.reduce((n, b) => n + b.quantity, 0),
    carry: s.production.carries.reduce((n, c) => n + c.quantity, 0),
    stock: storedQuantity(s, 'plank'),
    available: availableForNewSupply(s, 'plank'),
    total: totalQuantity(s, 'plank'),
  };
}
type Trace = readonly ReturnType<typeof sample>[];
const common = {
  version: 1,
  stepMs: 100,
  steps: 600,
  setup(state: GameState) {
    const order = setWorkerTarget(state, 'mill-1', 1);
    if (!order.ok) throw Error(order.reason);
    return requestOutputTransfer(order.state, 'mill-1');
  },
  sample,
};
export const reachable = {
  ...common,
  id: 'SEED-FG09-ROUTE',
  createStage: interrupt.createStage,
  checks: {
    delivery(trace: Trace) {
      const i = trace.findIndex((v) => v.stock === 1);
      const crossing = trace.findIndex((v) => v.cell.x === 7 && v.carry === 1);
      const p = trace[i]?.cell;
      return {
        pass: crossing > 0 && i > crossing && !!p && Math.abs(p.x - 12) + Math.abs(p.y - 4) <= 1,
        actual: JSON.stringify({ crossing, deposit: i, cell: p }),
      };
    },
    exclusive(trace: Trace) {
      const moving = trace.filter((v) => v.carry > 0);
      const invalid = trace.findIndex(
        (v) =>
          v.total !== 1 ||
          v.source + v.carry + v.stock !== 1 ||
          v.available !== v.stock ||
          (v.carry > 0 && (v.source !== 0 || v.stock !== 0)),
      );
      return {
        pass:
          trace[0]?.source === 1 &&
          moving.length > 1 &&
          invalid === -1 &&
          trace[trace.length - 1]?.available === 1,
        actual: JSON.stringify({ moving: moving.length, invalid, sample: trace[invalid] }),
      };
    },
  },
};
export const blocked = {
  ...common,
  id: 'SEED-FG09-BARRIER',
  createStage() {
    const stage = interrupt.createStage();
    const world = stage.world!;
    const terrain = world.terrain.map((cell, i) =>
      i % world.width === 7 ? { ...cell, walkable: false, buildable: false } : cell,
    );
    return { ...stage, world: { ...world, terrain } };
  },
  checks: {
    barrier(trace: Trace) {
      const invalid = trace.findIndex(
        (v) => v.cell.x >= 7 || v.stock !== 0 || v.total !== 1 || v.available !== 0,
      );
      return {
        pass: invalid === -1,
        actual: JSON.stringify({ samples: trace.length, invalid, sample: trace[invalid] }),
      };
    },
  },
};
