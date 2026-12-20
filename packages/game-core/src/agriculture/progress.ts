import { newLaborAllowed } from '../behavior/policy';
import { executeJobs } from '../work/jobs';
import { syncJob, type TransportClaim } from '../work/transport';
import { trackUnit, untrackUnit } from '../work/station';
import { growthClock } from '../time/growth';
import { unitsPerTick } from '../time/scale';
import { holdsForestryWork } from '../forestry/query';
import { absoluteGameMinute } from '../food/sources';
import { holdsMealTask } from '../food/progress';
import { approachDoor, bestApproach, cellKey } from '../logistics/approach';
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
import { freeToAssign, walkKeepsDestination } from '../life/query';
import { canWork } from '../population/life';
import { harvestCrop, sowCrop } from './commands';
import { cropsEnabled, farmsManagingPlot, fieldYieldQuantity } from './query';
import type { FarmPlot, FieldWork, FieldYield, HarvestCarry, PlotTask } from './types';

/** Grow from the clock, then walk one reservation per plot. Called once per advance. */
export function advanceAgriculture(
  state: GameState,
  onDuty = true,
  elapsedUnits = 0n,
  elapsedFraction = 0,
): GameState {
  if (!cropsEnabled(state.stage)) {
    return state;
  }

  let current = grow(state);

  if (onDuty) {
    current = releaseInvalid(current);
    current = queueHarvests(current);
    for (const plot of current.agriculture.plots) {
      if (
        plot.repeatCropId &&
        plot.phase === 'empty' &&
        !current.agriculture.carries.some((c) => c.plotId === plot.id)
      ) {
        current = sowCrop(current, {
          plotId: plot.id,
          cropId: plot.repeatCropId,
          repeat: true,
        }).state;
      }
    }
    current = assignWorkers(current);
  }

  const plotIds = current.agriculture.tasks.map((task) => task.plotId).sort();

  return executeJobs(
    current,
    plotIds,
    (s, key) => {
      const task = s.agriculture.tasks.find((t) => t.plotId === key);
      return task?.residentId ? { key, residentId: task.residentId, continuing: true } : null;
    },
    (current, { key: plotId }) => {
      const task = current.agriculture.tasks.find((t) => t.plotId === plotId)!;
      const residentId = task.residentId;
      current = task.work
        ? spendFieldWork(current, task, elapsedUnits, elapsedFraction)
        : stepTask(current, plotId);
      if (residentId !== null) {
        current = noteFieldUnit(noteAgricultureHaul(current, residentId), residentId);
      }
      return current;
    },
    false,
  );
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
      !current.behavior?.activeUnits.some(
        (u) => u.residentId === task.residentId && (u.kind === 'wu-09' || u.kind === 'wu-10'),
      ) &&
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

function queueHarvests(state: GameState): GameState {
  if (!farmCrewAssigned(state)) {
    return state;
  }

  let current = state;
  const plotIds = state.agriculture.plots
    .filter((plot) => plot.phase === 'mature')
    .map((plot) => plot.id)
    .sort();

  for (const plotId of plotIds) {
    const reserved = harvestCrop(current, plotId);

    if (reserved.ok) {
      current = reserved.state;
    }
  }

  return current;
}

function farmCrewAssigned(state: GameState): boolean {
  const farmIds = new Set(
    state.construction.facilities
      .filter((facility) => facility.kind === 'farm')
      .map((facility) => facility.id),
  );

  return state.labor.facilities.some(
    (facility) => farmIds.has(facility.facilityId) && facility.generalAssignedIds.length > 0,
  );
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

    const residentId = nextWorker(current, task.plotId);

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

export function progressAgricultureHaul(state: GameState, residentId: string): GameState {
  const task = state.agriculture.tasks.find((item) => item.residentId === residentId);
  const stepped = task === undefined ? state : stepTask(state, task.plotId);
  return noteAgricultureHaul(stepped, residentId);
}

export function agricultureHaulClaim(state: GameState, residentId: string): TransportClaim | null {
  const carry = state.agriculture.carries.find((item) => item.residentId === residentId);
  const task = state.agriculture.tasks.find((item) => item.residentId === residentId);
  const hauling =
    carry !== undefined || task?.phase === 'to-storage' || task?.phase === 'awaiting-storage';

  if (!hauling) {
    return null;
  }

  return {
    kind: 'wu-13',
    residentId,
    jobId: 'agriculture',
    targetId: carry?.plotId ?? task?.plotId ?? residentId,
    phase: carry === undefined ? 'to-source' : 'to-dest',
  };
}

function noteAgricultureHaul(state: GameState, residentId: string): GameState {
  return syncJob(state, residentId, 'agriculture', agricultureHaulClaim(state, residentId));
}

function noteFieldUnit(state: GameState, residentId: string): GameState {
  const task = state.agriculture.tasks.find((item) => item.residentId === residentId);
  const hauling =
    state.agriculture.carries.some((item) => item.residentId === residentId) ||
    task?.phase === 'to-storage' ||
    task?.phase === 'awaiting-storage';

  if (hauling || task === undefined) {
    return untrackUnit(untrackUnit(state, residentId, 'wu-09'), residentId, 'wu-10');
  }

  if (task.purpose === 'sow') {
    return trackUnit(untrackUnit(state, residentId, 'wu-10'), {
      kind: 'wu-09',
      residentId,
      jobId: 'sow',
      targetId: task.plotId,
      phase: 'sow',
    });
  }

  if (task.purpose === 'harvest') {
    return trackUnit(untrackUnit(state, residentId, 'wu-09'), {
      kind: 'wu-10',
      residentId,
      jobId: 'harvest',
      targetId: task.plotId,
      phase: 'harvest',
    });
  }

  return state;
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
    if (walkKeepsDestination(walker, approach)) {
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

function fieldMinutes(state: GameState, kind: 'till' | 'sow'): number {
  const value =
    kind === 'till' ? state.stage.fieldTillGameMinutes : state.stage.fieldSowGameMinutes;
  return value === undefined || value <= 0 ? 0 : value;
}

function workUnits(state: GameState, minutes: number): bigint {
  return unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay) * BigInt(minutes);
}

function beginFieldWork(state: GameState, task: PlotTask): GameState {
  const till = fieldMinutes(state, 'till');

  if (till > 0) {
    return putTask(state, {
      ...task,
      work: { kind: 'till', units: workUnits(state, till), fraction: 0 },
    });
  }

  const sow = fieldMinutes(state, 'sow');

  if (sow > 0) {
    return putTask(state, {
      ...task,
      work: { kind: 'sow', units: workUnits(state, sow), fraction: 0 },
    });
  }

  return completeSow(state, task);
}

function spendFieldWork(
  state: GameState,
  task: PlotTask,
  elapsedUnits: bigint,
  elapsedFraction: number,
): GameState {
  const current = task.work;

  if (current === undefined) {
    return state;
  }

  const fraction = current.fraction - elapsedFraction;
  const units = current.units - elapsedUnits - (fraction < 0 ? 1n : 0n);
  const work: FieldWork = {
    kind: current.kind,
    units,
    fraction: fraction < 0 ? fraction + 1 : fraction,
  };

  if (work.units > 0n || (work.units === 0n && work.fraction > 0)) {
    return putTask(state, { ...task, work });
  }

  if (current.kind === 'till') {
    const sow = fieldMinutes(state, 'sow');

    if (sow > 0) {
      return putTask(state, {
        ...task,
        work: { kind: 'sow', units: workUnits(state, sow), fraction: 0 },
      });
    }
  }

  return completeSow(state, task);
}

function arrive(state: GameState, resident: Resident, task: PlotTask): GameState {
  if (task.purpose === 'sow') {
    return task.work ? state : beginFieldWork(state, task);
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

  const finished = beginHarvest(waiting, fresh(waiting, task.plotId));
  const next = findPlot(finished, task.plotId);
  if (!next || fieldYieldQuantity(finished, task.plotId) === 0) return finished;
  const haul = fresh(finished, task.plotId);
  const free = putTask(untrackUnit(finished, resident.id, 'wu-10'), {
    ...haul,
    residentId: null,
    approach: null,
  });
  return newLaborAllowed(free, resident.id) && workerReady(free, resident.id)
    ? putTask(free, haul)
    : free;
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
    if (walkKeepsDestination(resident, task.approach)) {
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
  const approach = finished === undefined ? null : approachDoor(state, resident.cell, finished);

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

function nextWorker(state: GameState, plotId: string): string | null {
  const taken = new Set(
    state.agriculture.tasks
      .map((task) => task.residentId)
      .filter((id): id is string => id !== null),
  );
  const ids = state.residents
    .map((resident) => resident.id)
    .filter((id) => !taken.has(id) && newLaborAllowed(state, id) && workerReady(state, id))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  const plot = findPlot(state, plotId);
  const farms = state.construction.facilities.filter((facility) => facility.kind === 'farm');
  const nearest = new Set(plot === undefined ? [] : farmsManagingPlot(farms, plot));
  const local = ids.filter((id) => {
    const farmId = state.workplaceVisits?.find(
      (visit) => visit.ready && visit.id === id && nearest.has(visit.facilityId),
    )?.facilityId;
    return farmId !== undefined;
  });

  return local[0] ?? ids[0] ?? null;
}

function workerReady(state: GameState, residentId: string): boolean {
  const resident = findResident(state, residentId);

  if (resident === undefined || !canWork(state, residentId) || !freeToAssign(state, resident)) {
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
  if (state.workplaceVisits) {
    const farms = state.construction.facilities.filter((f) => f.kind === 'farm');
    return !state.workplaceVisits.some(
      (v) => v.ready && v.id === residentId && farms.some((f) => f.id === v.facilityId),
    );
  }
  return state.labor.facilities.some((facility) =>
    facility.generalAssignedIds.includes(residentId),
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
