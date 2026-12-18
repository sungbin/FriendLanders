import { canWork } from '../population/life';
import { newLaborAllowed } from '../behavior/policy';
import { unitsPerTick } from '../time/scale';
import { syncJob, type TransportClaim } from '../work/transport';
import { trackUnit, untrackUnit } from '../work/station';
import { executeJobs } from '../work/jobs';
import { commitInboundStorage } from '../economy/commands';
import { holdsMealTask } from '../food/progress';
import { absoluteGameMinute } from '../food/sources';
import { inboundAssignmentBlocked } from '../logistics/inbound-priority';
import {
  assignHaulResident,
  claimInboundCapacity,
  mirrorHaulOccupant,
  releaseHaulInbound,
  reservationFor,
} from '../logistics/inbound-queue';
import { acceptingSlots, chooseStorage } from '../logistics/storage-target';
import { approachDoor, bestApproach, cellKey } from '../logistics/approach';
import { freeToAssign, walkKeepsDestination } from '../life/query';
import { holdsProductionLoad } from '../production/progress';
import { clearQueuedPath, setDestination } from '../resident/commands';
import { stopAt } from '../resident/move';
import type { Resident } from '../resident/types';
import { growthClock } from '../time/growth';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { holdsPlotWork } from '../agriculture/query';
import { issueForestryId, plantBlock, treesEnabled } from './query';
import type {
  ForestryCarry,
  ForestryTask,
  ForestryYield,
  TreeDefinition,
  TreeInstance,
} from './types';

/** Grow from the clock, then walk one reservation. Called once per advance. */
export function advanceForestry(
  state: GameState,
  onDuty = true,
  elapsedUnits = 0n,
  elapsedFraction = 0,
): GameState {
  if (!treesEnabled(state.stage)) {
    return state;
  }

  let current = grow(state);

  if (onDuty) {
    current = releaseInvalid(current);
    current = releaseExtraWaiters(current);
    current = assignWorkers(current);
  }

  const taskIds = [...current.forestry.tasks]
    .sort((left, right) => compareTask(left, right))
    .map((task) => task.id);

  return executeJobs(
    current,
    taskIds,
    (s, key) => {
      const task = findTask(s, key);
      return task?.residentId ? { key, residentId: task.residentId, continuing: true } : null;
    },
    (current, { key: taskId }) => {
      const task = findTask(current, taskId)!;
      const residentId = task.residentId;
      if (task.cut && task.purpose === 'fell') {
        const fraction = task.cut.fraction - elapsedFraction;
        const units = task.cut.units - elapsedUnits - (fraction < 0 ? 1n : 0n);
        const cut = { units, fraction: fraction < 0 ? fraction + 1 : fraction };
        current =
          units > 0n || (units === 0n && cut.fraction > 0)
            ? putTask(current, { ...task, cut })
            : completeFell(current, task);
      } else current = stepTask(current, taskId);
      if (residentId !== null) {
        current = noteFellUnit(noteForestryHaul(current, residentId), residentId);
      }
      return current;
    },
    false,
  );
}

function grow(state: GameState): GameState {
  const now = nowMinute(state);
  let changed = false;
  const trees = state.forestry.trees.map((tree) => {
    if (tree.phase !== 'growing') {
      return tree;
    }

    const species = speciesOf(state, tree.speciesId);

    if (
      species === undefined ||
      !growthClock(now - tree.plantedAt, species.growthGameMinutes).mature
    ) {
      return tree;
    }

    changed = true;
    return { ...tree, phase: 'mature' as const };
  });

  return changed ? { ...state, forestry: { ...state.forestry, trees } } : state;
}

function releaseInvalid(state: GameState): GameState {
  let current = state;

  for (const task of state.forestry.tasks) {
    if (task.residentId === null) {
      continue;
    }

    const resident = findResident(current, task.residentId);
    const carry = findCarry(current, task.residentId);

    if (resident === undefined) {
      current =
        carry === undefined && task.purpose === 'haul'
          ? releaseWorker(current, task.id)
          : dropTask(current, task.id);
      continue;
    }

    if (
      task.purpose === 'fell' &&
      current.behavior?.activeUnits.some(
        (u) => u.residentId === task.residentId && u.kind === 'wu-03',
      )
    )
      continue;
    if (carry !== undefined || !holdsLaborPost(current, task.residentId)) {
      continue;
    }

    current =
      task.purpose === 'haul' ? releaseWorker(current, task.id) : cancelWalk(current, task.id);
  }

  return current;
}

function assignWorkers(state: GameState): GameState {
  let current = state;
  const tasks = [...current.forestry.tasks].sort(compareTask);

  for (const task of tasks) {
    if (task.residentId !== null) {
      continue;
    }

    const residentId = nextWorker(current);

    if (residentId === null) {
      continue;
    }

    const latest = findTask(current, task.id);

    if (
      latest === undefined ||
      holdBehindFullWarehouse(current, latest) ||
      waitingForInboundSpace(current, latest)
    ) {
      continue;
    }

    current = assignHaulResident(current, latest.id, residentId);
  }

  return current;
}

export function progressForestryHaul(state: GameState, residentId: string): GameState {
  const task = state.forestry.tasks.find((item) => item.residentId === residentId);
  const stepped = task === undefined ? state : stepTask(state, task.id);
  return noteForestryHaul(stepped, residentId);
}

export function forestryHaulClaim(state: GameState, residentId: string): TransportClaim | null {
  const carry = state.forestry.carries.find((item) => item.residentId === residentId);
  const task = state.forestry.tasks.find((item) => item.residentId === residentId);
  const movingYield =
    carry !== undefined ||
    task?.purpose === 'haul' ||
    task?.phase === 'to-storage' ||
    task?.phase === 'awaiting-storage';

  if (
    !movingYield ||
    (carry === undefined && task?.purpose !== 'haul' && task?.phase === 'to-site')
  ) {
    return null;
  }

  return {
    kind: 'wu-13',
    residentId,
    jobId: 'forestry',
    targetId: task?.id ?? residentId,
    phase: carry === undefined ? 'to-source' : 'to-dest',
  };
}

function noteForestryHaul(state: GameState, residentId: string): GameState {
  return syncJob(state, residentId, 'forestry', forestryHaulClaim(state, residentId));
}

function noteFellUnit(state: GameState, residentId: string): GameState {
  const task = state.forestry.tasks.find((item) => item.residentId === residentId);

  if (task?.purpose !== 'fell' || task.phase !== 'to-site') {
    return untrackUnit(state, residentId, 'wu-03');
  }

  return trackUnit(state, {
    kind: 'wu-03',
    residentId,
    jobId: 'fell',
    targetId: task.treeId ?? task.id,
    phase: task.cut ? 'fell' : 'to-site',
    timer: task.cut,
  });
}

function stepTask(state: GameState, taskId: string): GameState {
  const task = findTask(state, taskId);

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
      return dropTask(state, taskId);
    }

    if (task.phase === 'awaiting-storage' || task.storageId === null || task.approach === null) {
      return seekStorage(state, resident, task, carry, new Set());
    }

    return stepTowardStorage(state, resident, task, carry);
  }

  if (task.purpose === 'haul') {
    return stepHaul(state, resident, task);
  }

  return stepTowardSite(state, resident, task);
}

function stepTowardSite(state: GameState, resident: Resident, task: ForestryTask): GameState {
  const approach = task.approach ?? approachCell(state, resident, task.x, task.y);

  if (approach === null) {
    return cancelWalk(state, task.id);
  }

  const reserved = task.approach === null ? putTask(state, { ...task, approach }) : state;
  const walker = findResident(reserved, resident.id) ?? resident;

  if (!idleOn(walker, approach)) {
    if (walkKeepsDestination(walker, approach)) {
      return reserved;
    }

    const walked = setDestination(reserved, walker.id, approach);

    if (!walked.ok) {
      return cancelWalk(walked.state, task.id);
    }

    const moved = findResident(walked.state, walker.id);

    if (moved === undefined || !idleOn(moved, approach)) {
      return putTask(walked.state, { ...requireTask(walked.state, task.id), approach });
    }

    return arrive(walked.state, requireTask(walked.state, task.id));
  }

  return arrive(reserved, requireTask(reserved, task.id));
}

function arrive(state: GameState, task: ForestryTask): GameState {
  if (task.purpose === 'plant') {
    return completePlant(state, task);
  }

  if (task.purpose === 'fell') {
    const tree = task.treeId && findTree(state, task.treeId);
    const species = tree && speciesOf(state, tree.speciesId);
    if (!species) return cancelWalk(state, task.id);
    const duration =
      unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay) *
      BigInt(species.cutMinutes ?? 1);
    return putTask(state, { ...task, cut: { units: duration, fraction: 0 } });
  }

  if (task.purpose === 'pick') {
    return completePick(state, task);
  }

  return state;
}

function completePlant(state: GameState, task: ForestryTask): GameState {
  const species = task.speciesId === null ? undefined : speciesOf(state, task.speciesId);

  if (species === undefined || plantBlock(state, task.x, task.y, task.id) !== null) {
    return cancelWalk(state, task.id);
  }

  const plantedAt = nowMinute(state);
  const issued = issueForestryId(state, 'tree');
  const tree: TreeInstance = {
    id: issued.id,
    x: task.x,
    y: task.y,
    speciesId: species.speciesId,
    plantedAt,
    phase: 'growing',
    fruitReadyAt: species.fruitResourceId === null ? null : plantedAt + species.growthGameMinutes,
  };
  const cleared = dropTask(issued.state, task.id);

  return {
    ...cleared,
    forestry: { ...cleared.forestry, trees: [...cleared.forestry.trees, tree] },
  };
}

function completeFell(state: GameState, task: ForestryTask): GameState {
  const tree = task.treeId === null ? undefined : findTree(state, task.treeId);
  const species = tree === undefined ? undefined : speciesOf(state, tree.speciesId);

  if (
    tree === undefined ||
    species === undefined ||
    tree.phase !== 'mature' ||
    pileAt(state, tree.x, tree.y) !== undefined
  ) {
    return cancelWalk(state, task.id);
  }

  const resident = task.residentId === null ? undefined : findResident(state, task.residentId);

  if (resident === undefined) {
    return cancelWalk(state, task.id);
  }

  const applied = (tree.cuts ?? 0) + 1;

  if (applied < (species.cutsRequired ?? 1)) {
    const released = cancelWalk(state, task.id);

    return {
      ...released,
      forestry: {
        ...released.forestry,
        trees: released.forestry.trees.map((item) =>
          item.id === tree.id ? { ...item, cuts: applied } : item,
        ),
      },
    };
  }

  const claimed = claimInboundCapacity(state, {
    haulTaskId: task.id,
    resourceId: species.woodResourceId,
    quantity: species.woodQuantity,
    resident,
  });

  if (claimed.reservation === null) {
    return releaseWorker(claimed.state, task.id);
  }

  const made = makePile(
    claimed.state,
    tree.x,
    tree.y,
    species.woodResourceId,
    species.woodQuantity,
  );

  const completed: GameState = {
    ...made.state,
    forestry: {
      ...made.state.forestry,
      trees: made.state.forestry.trees.filter((item) => item.id !== tree.id),
      yields: [...made.state.forestry.yields, made.pile],
      tasks: made.state.forestry.tasks.map((item) =>
        item.id === task.id ? haulTask(item, made.pile.id) : item,
      ),
    },
  };
  // A pile and its inbound reservation survive a change of worker.
  const available = assignHaulResident(untrackUnit(completed, resident.id, 'wu-03'), task.id, null);
  return newLaborAllowed(available, resident.id) && workerReady(available, resident.id)
    ? assignHaulResident(available, task.id, resident.id)
    : available;
}

function completePick(state: GameState, task: ForestryTask): GameState {
  const tree = task.treeId === null ? undefined : findTree(state, task.treeId);
  const species = tree === undefined ? undefined : speciesOf(state, tree.speciesId);
  const now = nowMinute(state);

  if (
    tree === undefined ||
    species === undefined ||
    species.fruitResourceId === null ||
    tree.phase !== 'mature' ||
    tree.fruitReadyAt === null ||
    now < tree.fruitReadyAt ||
    pileAt(state, tree.x, tree.y) !== undefined
  ) {
    return cancelWalk(state, task.id);
  }

  const resident = task.residentId === null ? undefined : findResident(state, task.residentId);

  if (resident === undefined) {
    return cancelWalk(state, task.id);
  }

  const claimed = claimInboundCapacity(state, {
    haulTaskId: task.id,
    resourceId: species.fruitResourceId,
    quantity: species.fruitQuantity,
    resident,
  });

  if (claimed.reservation === null) {
    return releaseWorker(claimed.state, task.id);
  }

  const made = makePile(
    claimed.state,
    tree.x,
    tree.y,
    species.fruitResourceId,
    species.fruitQuantity,
  );
  const readyAt = now + species.fruitRegenGameMinutes;

  return {
    ...made.state,
    forestry: {
      ...made.state.forestry,
      trees: made.state.forestry.trees.map((item) =>
        item.id === tree.id ? { ...item, fruitReadyAt: readyAt } : item,
      ),
      yields: [...made.state.forestry.yields, made.pile],
      tasks: made.state.forestry.tasks.map((item) =>
        item.id === task.id ? haulTask(item, made.pile.id) : item,
      ),
    },
  };
}

function stepHaul(state: GameState, resident: Resident, task: ForestryTask): GameState {
  const pile = task.yieldId === null ? undefined : findPile(state, task.yieldId);

  if (pile === undefined || pile.quantity <= 0) {
    return cancelWalk(state, task.id);
  }

  if (holdBehindFullWarehouse(state, task)) {
    return releaseWorker(stopResident(state, resident.id), task.id);
  }

  const approach = task.approach ?? approachCell(state, resident, pile.x, pile.y);

  if (approach === null) {
    return putTask(state, { ...task, residentId: null, approach: null });
  }

  const reserved = task.approach === null ? putTask(state, { ...task, approach }) : state;
  const walker = findResident(reserved, resident.id) ?? resident;

  if (!idleOn(walker, approach)) {
    if (walkKeepsDestination(walker, approach)) {
      return reserved;
    }

    const walked = setDestination(reserved, walker.id, approach);

    if (!walked.ok) {
      return putTask(walked.state, { ...requireTask(walked.state, task.id), residentId: null });
    }

    const moved = findResident(walked.state, walker.id);

    if (moved === undefined || !idleOn(moved, approach)) {
      return putTask(walked.state, { ...requireTask(walked.state, task.id), approach });
    }

    return pickup(walked.state, moved, requireTask(walked.state, task.id));
  }

  return pickup(reserved, walker, requireTask(reserved, task.id));
}

function pickup(state: GameState, resident: Resident, task: ForestryTask): GameState {
  const pile = task.yieldId === null ? undefined : findPile(state, task.yieldId);

  const reservation = reservationFor(state, task.id);

  if (pile === undefined || pile.quantity <= 0) {
    return cancelWalk(state, task.id);
  }

  if (
    reservation === undefined ||
    reservation.quantity !== pile.quantity ||
    reservation.resourceId !== pile.resourceId
  ) {
    return state;
  }

  const carry: ForestryCarry = {
    residentId: resident.id,
    resourceId: pile.resourceId,
    quantity: pile.quantity,
    yieldId: pile.id,
  };
  const carried: GameState = {
    ...state,
    forestry: {
      ...state.forestry,
      yields: state.forestry.yields.filter((item) => item.id !== pile.id),
      carries: [...state.forestry.carries.filter((item) => item.residentId !== resident.id), carry],
    },
  };

  return seekStorage(carried, resident, requireTask(carried, task.id), carry, new Set());
}

function stepTowardStorage(
  state: GameState,
  resident: Resident,
  task: ForestryTask,
  carry: ForestryCarry,
): GameState {
  if (task.approach === null || task.storageId === null) {
    return seekStorage(state, resident, task, carry, new Set());
  }

  if (!idleOn(resident, task.approach)) {
    if (walkKeepsDestination(resident, task.approach)) {
      return state;
    }

    const walked = setDestination(state, resident.id, task.approach);

    if (!walked.ok) {
      return seekStorage(state, resident, task, carry, new Set([task.storageId]));
    }

    const moved = findResident(walked.state, resident.id);

    if (moved === undefined || !idleOn(moved, task.approach)) {
      return putTask(walked.state, requireTask(walked.state, task.id));
    }

    return depositOrRetry(walked.state, moved, requireTask(walked.state, task.id), carry);
  }

  return depositOrRetry(state, resident, task, carry);
}

function depositOrRetry(
  state: GameState,
  resident: Resident,
  task: ForestryTask,
  carry: ForestryCarry,
): GameState {
  if (task.storageId === null) {
    return seekStorage(state, resident, task, carry, new Set());
  }

  const deposited = deposit(state, task.storageId, carry, task.id);

  if (deposited !== null) {
    return deposited;
  }

  return seekStorage(state, resident, task, carry, new Set([task.storageId]));
}

function seekStorage(
  state: GameState,
  resident: Resident,
  task: ForestryTask,
  carry: ForestryCarry,
  exclude: ReadonlySet<string>,
): GameState {
  const reservation = reservationFor(state, task.id);
  const reserved =
    reservation === undefined
      ? null
      : state.construction.facilities.find(
          (facility) => facility.id === reservation.destinationFacilityId,
        );
  const reservedApproach =
    reserved === undefined || reserved === null
      ? null
      : approachDoor(state, resident.cell, reserved);

  if (reservation !== undefined && reservedApproach !== null) {
    return walkForestryLoad(state, resident, task, carry, {
      facilityId: reservation.destinationFacilityId,
      cell: reservedApproach.cell,
    });
  }

  const choice = chooseStorage(state, resident, carry.resourceId, exclude, task.id);

  if (choice === null) {
    const kept = keepFoodWhenNoEater(state, resident, task, carry);

    if (kept !== null) {
      return kept;
    }

    return putTask(state, {
      ...task,
      phase: 'awaiting-storage',
      storageId: reservation?.destinationFacilityId ?? null,
      approach: null,
    });
  }

  return walkForestryLoad(state, resident, task, carry, choice);
}

function walkForestryLoad(
  state: GameState,
  resident: Resident,
  task: ForestryTask,
  carry: ForestryCarry,
  choice: { facilityId: string; cell: GridCoord },
): GameState {
  if (idleOn(resident, choice.cell)) {
    const deposited = deposit(state, choice.facilityId, carry, task.id);
    return (
      deposited ??
      putTask(state, {
        ...task,
        phase: 'awaiting-storage',
        storageId: choice.facilityId,
        approach: choice.cell,
      })
    );
  }

  const walked = setDestination(state, resident.id, choice.cell);

  if (!walked.ok) {
    return putTask(state, {
      ...task,
      phase: 'awaiting-storage',
      storageId: choice.facilityId,
      approach: choice.cell,
    });
  }

  const moved = findResident(walked.state, resident.id);

  if (moved !== undefined && idleOn(moved, choice.cell)) {
    const deposited = deposit(walked.state, choice.facilityId, carry, task.id);
    return (
      deposited ??
      putTask(walked.state, {
        ...requireTask(walked.state, task.id),
        phase: 'awaiting-storage',
        storageId: choice.facilityId,
        approach: choice.cell,
      })
    );
  }

  return putTask(walked.state, {
    ...requireTask(walked.state, task.id),
    phase: 'to-storage',
    storageId: choice.facilityId,
    approach: choice.cell,
  });
}

function deposit(
  state: GameState,
  facilityId: string,
  carry: ForestryCarry,
  taskId: string,
): GameState | null {
  const reservation = reservationFor(state, taskId);

  if (
    reservation !== undefined &&
    reservation.destinationFacilityId === facilityId &&
    reservation.resourceId === carry.resourceId &&
    reservation.quantity === carry.quantity
  ) {
    const committed = commitInboundStorage(state, {
      reservationId: reservation.reservationId,
      haulTaskId: taskId,
      quantity: carry.quantity,
    });

    if (!committed.ok) {
      return null;
    }

    const released = releaseHaulInbound(committed.state, taskId);

    return {
      ...released,
      forestry: {
        ...released.forestry,
        carries: released.forestry.carries.filter((item) => item.residentId !== carry.residentId),
        tasks: released.forestry.tasks.filter((item) => item.id !== taskId),
      },
    };
  }

  return null;
}

function nextWorker(state: GameState): string | null {
  const taken = new Set(
    state.forestry.tasks.map((task) => task.residentId).filter((id): id is string => id !== null),
  );
  const ids = state.residents
    .map((resident) => resident.id)
    .filter((id) => !taken.has(id) && newLaborAllowed(state, id) && workerReady(state, id))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));

  return ids[0] ?? null;
}

function workerReady(state: GameState, residentId: string): boolean {
  const resident = findResident(state, residentId);

  if (resident === undefined || !canWork(state, residentId) || !freeToAssign(state, resident)) {
    return false;
  }

  if (holdsLaborPost(state, residentId) || holdsMealTask(state, residentId)) {
    return false;
  }

  if (holdsProductionLoad(state, residentId) || holdsPlotWork(state, residentId)) {
    return false;
  }

  if (state.forestry.carries.some((carry) => carry.residentId === residentId)) {
    return false;
  }

  if (state.logistics.recoveryHauls.some((haul) => haul.residentId === residentId)) {
    return false;
  }

  return (
    !state.logistics.carries.some((carry) => carry.residentId === residentId) &&
    !state.logistics.activities.some((activity) => activity.residentId === residentId) &&
    !state.constructionProgress.carries.some((carry) => carry.residentId === residentId) &&
    !state.constructionProgress.tasks.some((task) => task.residentId === residentId)
  );
}

function holdsLaborPost(state: GameState, residentId: string): boolean {
  if (state.workplaceVisits)
    return !state.workplaceVisits.some(
      (v) =>
        v.id === residentId &&
        v.ready &&
        state.construction.facilities.some(
          (f) => f.id === v.facilityId && f.kind === 'forestry-office',
        ),
    );
  return state.labor.facilities.some((facility) =>
    facility.generalAssignedIds.includes(residentId),
  );
}

function approachCell(
  state: GameState,
  resident: Resident,
  x: number,
  y: number,
): GridCoord | null {
  return bestApproach(state, resident.cell, [{ x, y }], new Set([cellKey(x, y)]))?.cell ?? null;
}

function keepFoodWhenNoEater(
  state: GameState,
  resident: Resident,
  task: ForestryTask,
  carry: ForestryCarry,
): GameState | null {
  if (!isFood(state, carry.resourceId) || livingEater(state)) {
    return null;
  }

  const stored = addFoodPastCapacity(state, carry.resourceId, carry.quantity);

  if (stored === null) {
    return null;
  }

  const released = releaseHaulInbound(stored, task.id);

  return stopResident(
    {
      ...released,
      forestry: {
        ...released.forestry,
        carries: released.forestry.carries.filter((item) => item.residentId !== carry.residentId),
        tasks: released.forestry.tasks.filter((item) => item.id !== task.id),
      },
    },
    resident.id,
  );
}

function addFoodPastCapacity(
  state: GameState,
  resourceId: string,
  quantity: number,
): GameState | null {
  for (let storageIndex = 0; storageIndex < state.economy.storage.length; storageIndex += 1) {
    const facility = state.economy.storage[storageIndex];

    if (facility === undefined) {
      continue;
    }

    const slotIndex = facility.slots.findIndex((slot) => slot.resourceId === resourceId);
    const slot = slotIndex < 0 ? undefined : facility.slots[slotIndex];

    if (slot === undefined) {
      continue;
    }

    const nextQuantity = slot.quantity + quantity;

    if (!Number.isSafeInteger(nextQuantity)) {
      return null;
    }

    const slots = facility.slots.map((item, index) =>
      index === slotIndex ? { ...item, quantity: nextQuantity } : item,
    );

    return {
      ...state,
      economy: {
        ...state.economy,
        storage: state.economy.storage.map((item, index) =>
          index === storageIndex ? { ...item, slots } : item,
        ),
      },
    };
  }

  return null;
}

function releaseExtraWaiters(state: GameState): GameState {
  const waiting = state.forestry.tasks
    .filter(
      (task) =>
        task.phase === 'awaiting-storage' &&
        task.residentId !== null &&
        findCarry(state, task.residentId) !== undefined,
    )
    .sort(compareTask);

  if (waiting.length <= 1) {
    return state;
  }

  let current = state;

  for (const task of waiting.slice(1)) {
    const latest = findTask(current, task.id);
    const residentId = latest?.residentId ?? null;

    if (latest === undefined || residentId === null) {
      continue;
    }

    const carry = findCarry(current, residentId);

    if (carry === undefined) {
      continue;
    }

    current = stopResident(returnCarry(current, latest, carry), residentId);
  }

  return current;
}

function holdBehindFullWarehouse(state: GameState, task: ForestryTask): boolean {
  if (task.purpose !== 'haul' || !hasStorageWaiter(state, task.id)) {
    return false;
  }

  const resourceId = haulResourceId(state, task);

  return resourceId !== null && warehouseRefuses(state, resourceId);
}

function hasStorageWaiter(state: GameState, exceptTaskId: string): boolean {
  return state.forestry.tasks.some(
    (task) =>
      task.id !== exceptTaskId &&
      task.phase === 'awaiting-storage' &&
      task.residentId !== null &&
      findCarry(state, task.residentId) !== undefined,
  );
}

function haulResourceId(state: GameState, task: ForestryTask): string | null {
  if (task.yieldId !== null) {
    const pile = findPile(state, task.yieldId);

    if (pile !== undefined) {
      return pile.resourceId;
    }
  }

  if (task.residentId !== null) {
    return findCarry(state, task.residentId)?.resourceId ?? null;
  }

  return null;
}

function waitingForInboundSpace(state: GameState, task: ForestryTask): boolean {
  return inboundAssignmentBlocked(state, task.id);
}

function warehouseRefuses(state: GameState, resourceId: string): boolean {
  return state.economy.storage.every(
    (facility) => acceptingSlots(state, facility.facilityId, resourceId).length === 0,
  );
}

function returnCarry(state: GameState, task: ForestryTask, carry: ForestryCarry): GameState {
  const made = makePile(state, task.x, task.y, carry.resourceId, carry.quantity);
  const withoutCarry: GameState = {
    ...made.state,
    forestry: {
      ...made.state.forestry,
      carries: made.state.forestry.carries.filter((item) => item.residentId !== carry.residentId),
    },
  };

  return putTask(withoutCarry, {
    ...task,
    cut: undefined,
    purpose: 'haul',
    phase: 'to-site',
    approach: null,
    speciesId: null,
    treeId: null,
    yieldId: made.pile.id,
    storageId: null,
    residentId: null,
  });
}

function stopResident(state: GameState, residentId: string): GameState {
  const resident = findResident(state, residentId);

  if (
    resident === undefined ||
    (resident.status === 'idle' && resident.path.length === 0 && resident.nextCell === null)
  ) {
    return state;
  }

  return {
    ...state,
    residents: state.residents.map((item) =>
      item.id === residentId ? stopAt(item, item.cell.x, item.cell.y) : item,
    ),
  };
}

function isFood(state: GameState, resourceId: string): boolean {
  return state.stage.foodCatalog.some((food) => food.resourceId === resourceId);
}

function livingEater(state: GameState): boolean {
  return state.food.residents.some((food) =>
    state.residents.some((resident) => resident.id === food.residentId),
  );
}

function haulTask(task: ForestryTask, yieldId: string): ForestryTask {
  return {
    ...task,
    cut: undefined,
    purpose: 'haul',
    phase: 'to-site',
    speciesId: null,
    treeId: null,
    yieldId,
    storageId: null,
  };
}

function makePile(
  state: GameState,
  x: number,
  y: number,
  resourceId: string,
  quantity: number,
): { state: GameState; pile: ForestryYield } {
  const issued = issueForestryId(state, 'yield');
  const pile: ForestryYield = {
    id: issued.id,
    x,
    y,
    resourceId,
    quantity,
  };
  return { state: issued.state, pile };
}

function nowMinute(state: GameState): number {
  return absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
}

function idleOn(resident: Resident, cell: GridCoord): boolean {
  return resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y;
}

function speciesOf(state: GameState, speciesId: string): TreeDefinition | undefined {
  return state.stage.treeCatalog.find((item) => item.speciesId === speciesId);
}

function findTree(state: GameState, treeId: string): TreeInstance | undefined {
  return state.forestry.trees.find((tree) => tree.id === treeId);
}

function findPile(state: GameState, yieldId: string): ForestryYield | undefined {
  return state.forestry.yields.find((pile) => pile.id === yieldId);
}

function pileAt(state: GameState, x: number, y: number): ForestryYield | undefined {
  return state.forestry.yields.find((pile) => pile.x === x && pile.y === y && pile.quantity > 0);
}

function findTask(state: GameState, taskId: string): ForestryTask | undefined {
  return state.forestry.tasks.find((task) => task.id === taskId);
}

function findCarry(state: GameState, residentId: string): ForestryCarry | undefined {
  return state.forestry.carries.find((carry) => carry.residentId === residentId);
}

function findResident(state: GameState, residentId: string): Resident | undefined {
  return state.residents.find((resident) => resident.id === residentId);
}

function requireTask(state: GameState, taskId: string): ForestryTask {
  const task = findTask(state, taskId);

  if (task === undefined) {
    throw new RangeError(`Missing forestry task ${taskId}.`);
  }

  return task;
}

function putTask(state: GameState, task: ForestryTask): GameState {
  const written: GameState = {
    ...state,
    forestry: {
      ...state.forestry,
      tasks: [...state.forestry.tasks.filter((item) => item.id !== task.id), task],
    },
  };

  return mirrorHaulOccupant(written, task.id, task.residentId);
}

function dropTask(state: GameState, taskId: string): GameState {
  const task = findTask(state, taskId);

  if (task === undefined) {
    return state;
  }

  const carry = task.residentId === null ? undefined : findCarry(state, task.residentId);

  if (carry !== undefined) {
    return state;
  }

  const released = releaseHaulInbound(state, taskId);

  return {
    ...released,
    forestry: {
      ...released.forestry,
      tasks: released.forestry.tasks.filter((item) => item.id !== taskId),
    },
  };
}

function cancelWalk(state: GameState, taskId: string): GameState {
  const task = findTask(state, taskId);

  if (task === undefined) {
    return state;
  }

  const cleared = task.residentId === null ? state : clearQueuedPath(state, task.residentId);
  return dropTask(cleared, taskId);
}

function releaseWorker(state: GameState, taskId: string): GameState {
  const task = findTask(state, taskId);

  if (task === undefined) {
    return state;
  }

  const cleared = task.residentId === null ? state : clearQueuedPath(state, task.residentId);
  return assignHaulResident(cleared, taskId, null);
}

function compareTask(left: ForestryTask, right: ForestryTask): number {
  if (left.y !== right.y) {
    return left.y - right.y;
  }

  if (left.x !== right.x) {
    return left.x - right.x;
  }

  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}
