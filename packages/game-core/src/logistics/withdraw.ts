import type { GameState, CommandResult } from '../time/types';
import { clearQueuedPath } from '../resident/commands';
import { untrackUnit } from '../work/station';
import { releaseHaul } from '../work/transport';
import { releaseHaulInbound } from './inbound-queue';

// Withdraw one gathering or finished-output order. Staffing changes remain independent.
// The caller must stop requesting fresh work if the facility should stay idle.
export function withdrawHaulOrder(state: GameState, id: string): CommandResult {
  const gather = state.logistics.activities.find((t) => t.id === id);
  const output = state.production.tasks.find((t) => t.id === id && t.direction === 'output');
  const task = gather ?? output;
  if (!task) return { ok: false, state, reason: 'unknown-haul' };
  const worker = task.residentId;
  const resident = state.residents.find((r) => r.id === worker);
  const cargo = gather
    ? state.logistics.carries.find((c) => c.residentId === worker)
    : state.production.carries.find(
        (c) =>
          c.residentId === worker &&
          c.direction === 'output' &&
          c.facilityId === output?.facilityId,
      );
  if (worker !== null && !resident) return { ok: false, state, reason: 'resident-unavailable' };
  let s = releaseHaulInbound(state, id);
  if (worker !== null) {
    s = releaseHaul(clearQueuedPath(s, worker), worker, 'wu-13');
    if (gather) s = untrackUnit(s, worker, 'wu-04');
  }
  if (output?.direct && output.phase === 'to-facility') {
    const origin =
      state.construction.facilities.find((f) => f.id === output.facilityId)?.anchor ??
      output.approach;
    const serial = s.economy.nextRecoverySerial;
    s = {
      ...s,
      economy: {
        ...s.economy,
        nextRecoverySerial: serial + 1,
        recoveries: [
          ...s.economy.recoveries,
          { id: 'recovery-' + serial, resourceId: output.resourceId, quantity: 1, ...origin },
        ],
      },
    };
  }
  if (cargo && resident) {
    const serial = s.economy.nextRecoverySerial;
    s = {
      ...s,
      economy: {
        ...s.economy,
        nextRecoverySerial: serial + 1,
        recoveries: [
          ...s.economy.recoveries,
          {
            id: 'recovery-' + serial,
            resourceId: cargo.resourceId,
            quantity: cargo.quantity,
            x: resident.cell.x,
            y: resident.cell.y,
          },
        ],
      },
    };
  }
  return {
    ok: true,
    state: gather
      ? {
          ...s,
          logistics: {
            ...s.logistics,
            activities: s.logistics.activities.filter((t) => t.id !== id),
            carries: s.logistics.carries.filter((c) => c !== cargo),
          },
        }
      : {
          ...s,
          production: {
            ...s.production,
            tasks: s.production.tasks.filter((t) => t.id !== id),
            carries: s.production.carries.filter((c) => c !== cargo),
          },
        },
  };
}
