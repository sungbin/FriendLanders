import { growthClock } from '../time/growth';
import { holdsForestryWork } from '../forestry/query';
import { absoluteGameMinute } from '../food/sources';
import { holdsMealTask } from '../food/progress';
import { bestApproach, cellKey } from '../logistics/approach';
import { inboundAssignmentBlocked } from '../logistics/inbound-priority';
import {
  claimInboundCapacity,
  issueHaulTaskId,
  mirrorHaulOccupant,
  releaseHaulInbound,
  reservationFor,
} from '../logistics/inbound-queue';
import { holdsProductionLoad } from '../production/progress';
import { clearQueuedPath, setDestination } from '../resident/commands';
import type { Resident } from '../resident/types';
import { commitInboundStorage } from '../economy/commands';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { cropsEnabled, fieldYieldQuantity } from './query';
import type { FarmPlot, FieldYield, HarvestCarry, PlotTask } from './types';

/** Grow from the clock, then walk one reservation per plot. Called once per advance. */
export function advanceAgriculture(state: GameState, onDuty = true): GameState {
  if (!cropsEnabled(state.stage)) {
    return state;
  }

  let current = grow(state);

  if (!onDuty) {
    const carried = current.agriculture.tasks.filter((task) =>
      current.agriculture.carries.some((carry) => carry.residentId === task.residentId),
    );

    for (const task of carried) {
      current = stepTask(current, task.plotId);
    }

    return current;
  }

  current = releaseInvalid(current);
  current = assignWorkers(current);

  const plotIds = current.agriculture.tasks.map((task) => task.plotId).sort();

  for (const plotId of plotIds) {
    current = stepTask(current, plotId);
  }

  return current;
}

function grow(state: GameState): GameState {
  const now = nowMinute(state);
  let changed = false;
  const plots = state.agriculture.plots.map((plot) => {
    if (plot.phase !== 'growing' || plot.cropId === null || plot.sownAt === null) {
      return plot;
    }

    const crop = state.stage.cropCatalog.find((item) => item.cropId === plot.cropId);

    if (crop === undefined || !growthClock(now - plot.sownAt, crop.growthGameMinutes).mature) {
      return plot;
    }

    changed = true;
    return { ...plot, phase: 'mature' as const };
  });

  return changed ? { ...state, agriculture: { ...state.agriculture, plots } } : state;
}

function releaseInvalid(state: GameState): GameState {
  let current = state;

  for (const task of state.agriculture.tasks) {
    if (task.residentId === null) {
      continue;
    }

    const resident = findResident(current, task.residentId);
    const carry = findCarry(current, task.residentId);

    if (resident === undefined) {
      if (carry === undefined) {
        current = dropTask(current, task.plotId);
      }

      continue;
    }

    if (
      carry === undefined &&
      task.phase === 'to-plot' &&
      task.haulTaskId === null &&
      holdsLaborPost(current, task.residentId)
    ) {
      current = dropTask(current, task.plotId);
    }
  }

  return current;
}

function harvestWaitingForSpace(state: GameState, task: PlotTask): boolean {
  if (task.haulTaskId === null) {
    return false;
  }

  return inboundAssignmentBlocked(state, task.haulTaskId);
}

function assignWorkers(state: GameState): GameState {
  let current = state;
  const tasks = [...current.agriculture.tasks].sort((left, right) =>
    left.plotId < right.plotId ? -1 : left.plotId > right.plotId ? 1 : 0,
  );

  for (const task of tasks) {
    if (task.residentId !== null) {
      continue;
    }

    const residentId = nextWorker(current);

    if (residentId === null) {
      continue;
    }

    const latest = fresh(current, task.plotId);

    if (harvestWaitingForSpace(current, latest)) {
      continue;
    }

    current = putTask(current, { ...latest, residentId });
  }

  return current;
}

function stepTask(state: GameState, plotId: string): GameState {
  const task = findTask(state, plotId);

  if (task === undefined || task.residentId === null) {
    return state;
  }

  const resident = findResident(state, task.residentId);

  if (resident === undefined) {
    return state;
  }

  const carry = findCarry(state, resident.id);

  if (carry !== undefined || task.phase === 'to-storage' || task.phase === 'awaiting-storage') {
    if (carry === undefined) {
      return dropTask(state, plotId);
    }

    if (task.phase === 'awaiting-storage' || task.storageId === null || task.approach === null) {
      return seekStorage(state, resident, task, carry);
    }

    return stepTowardStorage(state, resident, task, carry);
  }

  return stepTowardPlot(state, resident, task);
}

function stepTowardPlot(state: GameState, resident: Resident, task: PlotTask): GameState {
  const plot = findPlot(state, task.plotId);

  if (plot === undefined) {
    return dropTask(state, task.plotId);
  }

  const approach =
    task.approach ??
    bestApproach(state, resident.cell, [plot], new Set([cellKey(plot.x, plot.y)]))?.cell ??
    null;

  if (approach === null) {
    return dropTask(state, task.plotId);
  }

  const reserved = task.approach === null ? putTask(state, { ...task, approach }) : state;
  const walker = findResident(reserved, resident.id) ?? resident;

  if (!idleOn(walker, approach)) {
    if (walker.status !== 'idle') {
      return reserved;
    }

    const walked = setDestination(reserved, walker.id, approach);

    if (!walked.ok) {
      return dropTask(reserved, task.plotId);
    }

    const moved = findResident(walked.state, walker.id);

    if (moved === undefined || !idleOn(moved, approach)) {
      return putTask(walked.state, { ...fresh(walked.state, task.plotId), approach });
    }

    return arrive(walked.state, moved, fresh(walked.state, task.plotId));
  }

  return arrive(reserved, walker, fresh(reserved, task.plotId));
}

function arrive(state: GameState, resident: Resident, task: PlotTask): GameState {
  if (task.purpose === 'sow') {
    return completeSow(state, task);
  }

  if (fieldYieldQuantity(state, task.plotId) > 0) {
    return pickup(state, resident, task);
  }

  return reserveHarvest(state, resident, task);
}

function reserveHarvest(state: GameState, resident: Resident, task: PlotTask): GameState {
  const plot = findPlot(state, task.plotId);
  const crop =
    plot?.cropId === null || plot?.cropId === undefined
      ? undefined
      : state.stage.cropCatalog.find((item) => item.cropId === plot.cropId);

  if (
    plot === undefined ||
    crop === undefined ||
    plot.phase !== 'mature' ||
    fieldYieldQuantity(state, plot.id) > 0
  ) {
    return dropTask(state, task.plotId);
  }

  const issued =
    task.haulTaskId === null ? issueHaulTaskId(state) : { state, haulTaskId: task.haulTaskId };
  const claimed = claimInboundCapacity(issued.state, {
    haulTaskId: issued.haulTaskId,
    resourceId: crop.resourceId,
    quantity: crop.yieldQuantity,
    resident,
  });
  const waiting = putTask(claimed.state, { ...task, haulTaskId: issued.haulTaskId });

  if (claimed.reservation === null) {
    const cleared = clearQueuedPath(waiting, resident.id);
    return putTask(cleared, { ...fresh(cleared, task.plotId), residentId: null });
  }

  return beginHarvest(waiting, fresh(waiting, task.plotId));
}

function completeSow(state: GameState, task: PlotTask): GameState {
  const plot = findPlot(state, task.plotId);
  const crop = state.stage.cropCatalog.find((item) => item.cropId === task.cropId);

  if (
    plot === undefined ||
    crop === undefined ||
    plot.phase !== 'empty' ||
    plot.cropId !== null ||
    fieldYieldQuantity(state, plot.id) > 0
  ) {
    return dropTask(state, task.plotId);
  }

  const cleared = dropTask(state, plot.id);

  return {
    ...cleared,
    agriculture: {
      ...cleared.agriculture,
      plots: cleared.agriculture.plots.map((item) =>
        item.id === plot.id
          ? { ...item, cropId: crop.cropId, sownAt: nowMinute(state), phase: 'growing' as const }
          : item,
      ),
    },
  };
}

function beginHarvest(state: GameState, task: PlotTask): GameState {
  const plot = findPlot(state, task.plotId);
  const crop =
    plot === undefined
      ? undefined
      : state.stage.cropCatalog.find((item) => item.cropId === plot.cropId);

  if (
    plot === undefined ||
    crop === undefined ||
    plot.phase !== 'mature' ||
    fieldYieldQuantity(state, plot.id) > 0
  ) {
    return dropTask(state, task.plotId);
  }

  const field: FieldYield = {
    plotId: plot.id,
    resourceId: crop.resourceId,
    quantity: crop.yieldQuantity,
  };

  return {
    ...state,
    agriculture: {
      ...state.agriculture,
      plots: state.agriculture.plots.map((item) =>
        item.id === plot.id
          ? { ...item, cropId: null, sownAt: null, phase: 'empty' as const }
          : item,
      ),
      yields: [...state.agriculture.yields.filter((item) => item.plotId !== plot.id), field],
    },
  };
}

function pickup(state: GameState, resident: Resident, task: PlotTask): GameState {
  const field = state.agriculture.yields.find((item) => item.plotId === task.plotId);

  const reservation = task.haulTaskId === null ? undefined : reservationFor(state, task.haulTaskId);

  if (field === undefined || field.quantity <= 0 || reservation === undefined) {
    return field === undefined || field.quantity <= 0 ? dropTask(state, task.plotId) : state;
  }

  if (reservation.quantity !== field.quantity || reservation.resourceId !== field.resourceId) {
    return state;
  }

  const carry: HarvestCarry = {
    residentId: resident.id,
    resourceId: field.resourceId,
    quantity: field.quantity,
    plotId: field.plotId,
  };
  const carried: GameState = {
    ...state,
    agriculture: {
      ...state.agriculture,
      yields: state.agriculture.yields.filter((item) => item.plotId !== field.plotId),
      carries: [
        ...state.agriculture.carries.filter((item) => item.residentId !== resident.id),
        carry,
      ],
    },
  };
  const reserved = fresh(carried, task.plotId);

  return seekStorage(carried, resident, reserved, carry);
}

function stepTowardStorage(
  state: GameState,
  resident: Resident,
  task: PlotTask,
  carry: HarvestCarry,
): GameState {
  if (task.approach === null || task.storageId === null) {
    return seekStorage(state, resident, task, carry);
  }

  if (!idleOn(resident, task.approach)) {
    if (resident.status !== 'idle') {
      return state;
    }

    const walked = setDestination(state, resident.id, task.approach);

    if (!walked.ok) {
      return seekStorage(state, resident, task, carry);
    }

    const moved = findResident(walked.state, resident.id);

    if (moved === undefined || !idleOn(moved, task.approach)) {
      return putTask(walked.state, fresh(walked.state, task.plotId));
    }

    return depositOrRetry(walked.state, moved, fresh(walked.state, task.plotId), carry);
  }

  return depositOrRetry(state, resident, task, carry);
}

function depositOrRetry(
  state: GameState,
  resident: Resident,
  task: PlotTask,
  carry: HarvestCarry,
): GameState {
  if (task.storageId === null) {
    return seekStorage(state, resident, task, carry);
  }

  const deposited = deposit(state, task.storageId, carry);

  if (deposited !== null) {
    return deposited;
  }

  return putTask(state, {
    ...task,
    phase: 'awaiting-storage',
  });
}

function seekStorage(
  state: GameState,
  resident: Resident,
  task: PlotTask,
  carry: HarvestCarry,
): GameState {
  const reservation = task.haulTaskId === null ? undefined : reservationFor(state, task.haulTaskId);

  if (reservation === undefined) {
    return putTask(state, {
      ...task,
      phase: 'awaiting-storage',
      storageId: null,
      approach: null,
    });
  }

  const finished = state.construction.facilities.find(
    (facility) => facility.id === reservation.destinationFacilityId,
  );
  const approach =
    finished === undefined
      ? null
      : bestApproach(
          state,
          resident.cell,
          finished.cells,
          new Set(finished.cells.map((cell) => cellKey(cell.x, cell.y))),
        );

  if (approach === null) {
    return putTask(state, {
      ...task,
      phase: 'awaiting-storage',
      storageId: reservation.destinationFacilityId,
      approach: null,
    });
  }

  if (idleOn(resident, approach.cell)) {
    const deposited = deposit(state, reservation.destinationFacilityId, carry);
    return (
      deposited ??
      putTask(state, {
        ...task,
        phase: 'awaiting-storage',
        storageId: reservation.destinationFacilityId,
        approach: approach.cell,
      })
    );
  }

  const walked = setDestination(state, resident.id, approach.cell);

  if (!walked.ok) {
    return putTask(state, {
      ...task,
      phase: 'awaiting-storage',
      storageId: reservation.destinationFacilityId,
      approach: approach.cell,
    });
  }

  const moved = findResident(walked.state, resident.id);

  if (moved !== undefined && idleOn(moved, approach.cell)) {
    const deposited = deposit(walked.state, reservation.destinationFacilityId, carry);
    return (
      deposited ??
      putTask(walked.state, {
        ...fresh(walked.state, task.plotId),
        phase: 'awaiting-storage',
        storageId: reservation.destinationFacilityId,
        approach: approach.cell,
      })
    );
  }

  return putTask(walked.state, {
    ...fresh(walked.state, task.plotId),
    phase: 'to-storage',
    storageId: reservation.destinationFacilityId,
    approach: approach.cell,
  });
}

function deposit(state: GameState, facilityId: string, carry: HarvestCarry): GameState | null {
  const task = findTask(state, carry.plotId);
  const reservation =
    task?.haulTaskId === null || task?.haulTaskId === undefined
      ? undefined
      : reservationFor(state, task.haulTaskId);

  if (
    reservation === undefined ||
    reservation.destinationFacilityId !== facilityId ||
    reservation.resourceId !== carry.resourceId ||
    reservation.quantity !== carry.quantity
  ) {
    return null;
  }

  const committed = commitInboundStorage(state, {
    reservationId: reservation.reservationId,
    haulTaskId: reservation.haulTaskId,
    quantity: carry.quantity,
  });

  if (!committed.ok) {
    return null;
  }

  const released = releaseHaulInbound(committed.state, reservation.haulTaskId);

  return {
    ...released,
    agriculture: {
      ...released.agriculture,
      carries: released.agriculture.carries.filter((item) => item.residentId !== carry.residentId),
      tasks: released.agriculture.tasks.filter((item) => item.plotId !== carry.plotId),
    },
  };
}

function nextWorker(state: GameState): string | null {
  const taken = new Set(
    state.agriculture.tasks
      .map((task) => task.residentId)
      .filter((id): id is string => id !== null),
  );
  const ids = state.residents
    .map((resident) => resident.id)
    .filter((id) => !taken.has(id) && workerReady(state, id))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));

  return ids[0] ?? null;
}

function workerReady(state: GameState, residentId: string): boolean {
  const resident = findResident(state, residentId);

  if (resident === undefined || resident.status !== 'idle') {
    return false;
  }

  if (holdsLaborPost(state, residentId) || holdsMealTask(state, residentId)) {
    return false;
  }

  if (holdsProductionLoad(state, residentId)) {
    return false;
  }

  return (
    !state.logistics.carries.some((carry) => carry.residentId === residentId) &&
    !state.logistics.activities.some((activity) => activity.residentId === residentId) &&
    !state.constructionProgress.carries.some((carry) => carry.residentId === residentId) &&
    !state.constructionProgress.tasks.some((task) => task.residentId === residentId) &&
    !state.agriculture.carries.some((carry) => carry.residentId === residentId) &&
    !holdsForestryWork(state, residentId)
  );
}

function holdsLaborPost(state: GameState, residentId: string): boolean {
  return state.labor.facilities.some(
    (facility) =>
      facility.generalAssignedIds.includes(residentId) ||
      facility.assignedHeroIds.includes(residentId),
  );
}

function nowMinute(state: GameState): number {
  return absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
}

function idleOn(resident: Resident, cell: GridCoord): boolean {
  return resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y;
}

function findPlot(state: GameState, plotId: string): FarmPlot | undefined {
  return state.agriculture.plots.find((plot) => plot.id === plotId);
}

function findTask(state: GameState, plotId: string): PlotTask | undefined {
  return state.agriculture.tasks.find((task) => task.plotId === plotId);
}

function findCarry(state: GameState, residentId: string): HarvestCarry | undefined {
  return state.agriculture.carries.find((carry) => carry.residentId === residentId);
}

function findResident(state: GameState, residentId: string): Resident | undefined {
  return state.residents.find((resident) => resident.id === residentId);
}

function fresh(state: GameState, plotId: string): PlotTask {
  const task = findTask(state, plotId);

  if (task === undefined) {
    throw new RangeError(`Missing plot task ${plotId}.`);
  }

  return task;
}

function putTask(state: GameState, task: PlotTask): GameState {
  const written: GameState = {
    ...state,
    agriculture: {
      ...state.agriculture,
      tasks: [...state.agriculture.tasks.filter((item) => item.plotId !== task.plotId), task],
    },
  };

  return task.haulTaskId === null
    ? written
    : mirrorHaulOccupant(written, task.haulTaskId, task.residentId);
}

function dropTask(state: GameState, plotId: string): GameState {
  const task = findTask(state, plotId);

  if (task === undefined) {
    return state;
  }

  const carry = task.residentId === null ? undefined : findCarry(state, task.residentId);
  const released =
    task.haulTaskId !== null && carry === undefined
      ? releaseHaulInbound(state, task.haulTaskId)
      : state;

  return {
    ...released,
    agriculture: {
      ...released.agriculture,
      tasks: released.agriculture.tasks.filter((item) => item.plotId !== plotId),
    },
  };
}
