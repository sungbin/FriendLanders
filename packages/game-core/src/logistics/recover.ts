import { releaseHaulInbound } from './inbound-queue';
import { releaseHaul } from '../work/transport';
import { clearResidentWork } from '../work/station';
import type { GameState } from '../time/types';
import type { RecoverableGoods } from '../economy/types';

/**
 * Moves every load a resident is carrying onto the death cell and ends their hauls.
 * Stored quantity does not change. City total stays the same because recovery replaces the carry.
 */
export function recoverResidentLoads(state: GameState, residentId: string): GameState {
  const resident = state.residents.find((item) => item.id === residentId);

  if (resident === undefined) {
    return state;
  }

  const loads: { resourceId: string; quantity: number }[] = [];

  for (const carry of state.logistics.carries) {
    if (carry.residentId === residentId) {
      loads.push({ resourceId: carry.resourceId, quantity: carry.quantity });
    }
  }

  for (const carry of state.forestry.carries) {
    if (carry.residentId === residentId) {
      loads.push({ resourceId: carry.resourceId, quantity: carry.quantity });
    }
  }

  for (const carry of state.agriculture.carries) {
    if (carry.residentId === residentId) {
      loads.push({ resourceId: carry.resourceId, quantity: carry.quantity });
    }
  }

  for (const carry of state.production.carries) {
    if (carry.residentId === residentId) {
      loads.push({ resourceId: carry.resourceId, quantity: carry.quantity });
    }
  }

  for (const carry of state.constructionProgress.carries) {
    if (carry.residentId === residentId) {
      loads.push({ resourceId: carry.resourceId, quantity: carry.quantity });
    }
  }

  const haulIds = new Set<string>();

  for (const activity of state.logistics.activities) {
    if (activity.residentId === residentId) {
      haulIds.add(activity.id);
    }
  }

  for (const task of state.forestry.tasks) {
    if (task.residentId === residentId) {
      haulIds.add(task.id);
    }
  }

  for (const task of state.agriculture.tasks) {
    if (task.residentId === residentId && task.haulTaskId !== null) {
      haulIds.add(task.haulTaskId);
    }
  }

  for (const task of state.production.tasks) {
    if (task.residentId === residentId) {
      if (task.direct && task.phase === 'to-facility') continue;
      haulIds.add(task.id);
    }
  }

  let serial = state.economy.nextRecoverySerial;
  const recoveries: RecoverableGoods[] = [...state.economy.recoveries];

  for (const load of loads) {
    if (load.quantity <= 0) {
      continue;
    }

    recoveries.push({
      id: `recovery-${serial}`,
      resourceId: load.resourceId,
      quantity: load.quantity,
      x: resident.cell.x,
      y: resident.cell.y,
    });
    serial += 1;
  }

  let current: GameState = {
    ...state,
    economy: {
      ...state.economy,
      recoveries,
      nextRecoverySerial: serial,
    },
    logistics: {
      ...state.logistics,
      carries: state.logistics.carries.filter((item) => item.residentId !== residentId),
      activities: state.logistics.activities.filter((item) => item.residentId !== residentId),
    },
    forestry: {
      ...state.forestry,
      carries: state.forestry.carries.filter((item) => item.residentId !== residentId),
      tasks: state.forestry.tasks.filter((item) => item.residentId !== residentId),
    },
    agriculture: {
      ...state.agriculture,
      carries: state.agriculture.carries.filter((item) => item.residentId !== residentId),
      tasks: state.agriculture.tasks.filter((item) => item.residentId !== residentId),
    },
    production: {
      ...state.production,
      carries: state.production.carries.filter((item) => item.residentId !== residentId),
      tasks: state.production.tasks.flatMap((item) =>
        item.residentId !== residentId
          ? [item]
          : item.direct && item.phase === 'to-facility'
            ? [{ ...item, residentId: null }]
            : [],
      ),
    },
    constructionProgress: {
      ...state.constructionProgress,
      carries: state.constructionProgress.carries.filter((item) => item.residentId !== residentId),
      tasks: state.constructionProgress.tasks.filter((item) => item.residentId !== residentId),
    },
  };

  const recoveryHaulIds = current.logistics.recoveryHauls
    .filter((haul) => haul.residentId === residentId)
    .map((haul) => haul.id);
  current = {
    ...current,
    logistics: {
      ...current.logistics,
      recoveryHauls: current.logistics.recoveryHauls.filter(
        (haul) => haul.residentId !== residentId,
      ),
      hauls: current.logistics.hauls.filter((haul) => haul.residentId !== residentId),
    },
  };

  for (const haulTaskId of recoveryHaulIds) {
    haulIds.add(haulTaskId);
  }

  for (const haulTaskId of haulIds) {
    current = releaseHaulInbound(current, haulTaskId);
  }

  return clearResidentWork(
    returnSeedling(releaseHaul(current, residentId), residentId),
    residentId,
  );
}

function returnSeedling(state: GameState, residentId: string): GameState {
  const carry = state.nursery?.carries.find((item) => item.residentId === residentId);

  if (carry === undefined || state.nursery === undefined) {
    return state;
  }

  return {
    ...state,
    nursery: {
      ...state.nursery,
      carries: state.nursery.carries.filter((item) => item.residentId !== residentId),
      pots: state.nursery.pots.map((pot) =>
        pot.id === carry.potId
          ? { ...pot, phase: 'ready', speciesId: carry.speciesId, sownAt: null }
          : pot,
      ),
    },
  };
}
