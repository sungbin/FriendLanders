import { executeJobs } from '../work/jobs';
import { canWork } from '../population/life';
import { newLaborAllowed } from '../behavior/policy';
import { hasActiveUnit } from '../behavior/ownership';
import { readyForPost } from '../labor/workplace';
import { holdsWork, isCarrying } from '../life/query';
import { findPath } from '../resident/path';
import { issueForestryId } from '../forestry/query';
import { plantBlock } from '../forestry/query';
import { walkKeepsDestination } from '../life/query';
import { clearQueuedPath, setDestination } from '../resident/commands';
import type { Resident } from '../resident/types';
import { growthClock } from '../time/growth';
import type { CommandResult, GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { trackUnit, untrackUnit } from '../work/station';
import { absoluteGameMinute } from '../food/sources';

export type PotPhase = 'empty' | 'growing' | 'ready';

export type Pot = {
  id: string;
  x: number;
  y: number;
  phase: PotPhase;
  speciesId: string | null;
  sownAt: number | null;
};

export type SeedlingCarry = {
  residentId: string;
  potId: string;
  speciesId: string;
};

export type NurseryTask = {
  id: string;
  residentId: string | null;
  potId: string;
  purpose: 'sow' | 'plant';
  phase: 'to-pot' | 'to-site';
  x: number;
  y: number;
  speciesId: string | null;
};

export type NurseryState = {
  pots: readonly Pot[];
  carries: readonly SeedlingCarry[];
  tasks: readonly NurseryTask[];
};

export function emptyNursery(): NurseryState {
  return { pots: [], carries: [], tasks: [] };
}

export function placePot(state: GameState, pot: Pot): GameState {
  const nursery = state.nursery ?? emptyNursery();

  if (nursery.pots.some((item) => item.id === pot.id)) {
    return state;
  }

  return { ...state, nursery: { ...nursery, pots: [...nursery.pots, pot] } };
}

export function sowPot(state: GameState, potId: string, speciesId: string): CommandResult {
  const pot = state.nursery?.pots.find((item) => item.id === potId);
  const species = state.stage.treeCatalog.find((item) => item.speciesId === speciesId);

  if (pot === undefined || pot.phase !== 'empty' || species === undefined) {
    return { ok: false, state, reason: 'invalid-cell' };
  }

  if (
    state.nursery?.tasks.some((t) => t.potId === potId) ||
    state.nursery?.carries.some((c) => c.potId === potId)
  )
    return { ok: false, state, reason: 'invalid-cell' };
  const task: NurseryTask = {
    id: `sow:${potId}`,
    residentId: null,
    potId,
    purpose: 'sow',
    phase: 'to-pot',
    x: pot.x,
    y: pot.y,
    speciesId,
  };

  return {
    ok: true,
    state: {
      ...state,
      nursery: {
        ...(state.nursery ?? emptyNursery()),
        tasks: [...(state.nursery?.tasks ?? []), task],
      },
    },
  };
}

export function plantSeedling(
  state: GameState,
  potId: string,
  x: number,
  y: number,
): CommandResult {
  const pot = state.nursery?.pots.find((item) => item.id === potId);

  if (state.nursery?.tasks.some((t) => t.purpose === 'plant' && t.x === x && t.y === y))
    return { ok: false, state, reason: 'invalid-cell' };
  if (pot === undefined || pot.phase !== 'ready' || pot.speciesId === null) {
    return { ok: false, state, reason: 'invalid-cell' };
  }

  if (
    state.nursery?.tasks.some((t) => t.potId === potId) ||
    state.nursery?.carries.some((c) => c.potId === potId)
  )
    return { ok: false, state, reason: 'invalid-cell' };
  const task: NurseryTask = {
    id: `plant:${potId}`,
    residentId: null,
    potId,
    purpose: 'plant',
    phase: 'to-pot',
    x,
    y,
    speciesId: pot.speciesId,
  };

  return {
    ok: true,
    state: {
      ...state,
      nursery: {
        ...(state.nursery ?? emptyNursery()),
        tasks: [...(state.nursery?.tasks ?? []), task],
      },
    },
  };
}

/** Pot growth does not need a resident. Seedlings never enter warehouse stock. */
export function advanceNursery(state: GameState): GameState {
  if (state.nursery === undefined) {
    return state;
  }

  const grown = growPots(state);
  return executeJobs(
    grown,
    grown.nursery?.tasks.map((t) => t.id) ?? [],
    (s, key) => {
      const task = s.nursery?.tasks.find((t) => t.id === key);
      if (!task) return null;
      const residentId = task.residentId ?? nextFree(s, task);
      return residentId ? { key, residentId, continuing: task.residentId !== null } : null;
    },
    (s, { key, residentId }) => stepNursery(assignTask(s, key, residentId), key),
    true,
  );
}

function growPots(state: GameState): GameState {
  const nursery = state.nursery;

  if (nursery === undefined) {
    return state;
  }

  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
  let changed = false;
  const pots = nursery.pots.map((pot) => {
    if (pot.phase !== 'growing' || pot.speciesId === null || pot.sownAt === null) {
      return pot;
    }

    const species = state.stage.treeCatalog.find((item) => item.speciesId === pot.speciesId);

    if (species === undefined || !growthClock(now - pot.sownAt, species.growthGameMinutes).mature) {
      return pot;
    }

    changed = true;
    return { ...pot, phase: 'ready' as const };
  });

  return changed ? { ...state, nursery: { ...nursery, pots } } : state;
}

function stepNursery(state: GameState, taskId: string): GameState {
  const task = state.nursery?.tasks.find((item) => item.id === taskId);
  const resident = state.residents.find((item) => item.id === task?.residentId);

  if (task === undefined || resident === undefined || state.nursery === undefined) {
    return state;
  }

  if (task.purpose === 'sow') {
    return stepSow(state, resident, task);
  }

  return stepPlant(state, resident, task);
}

function stepSow(state: GameState, resident: Resident, task: NurseryTask): GameState {
  const pot = state.nursery?.pots.find((item) => item.id === task.potId);

  if (pot === undefined || task.speciesId === null) {
    return dropNurseryTask(state, task.id);
  }

  if (!idleOn(resident, { x: pot.x, y: pot.y })) {
    return walkNursery(state, resident, task, { x: pot.x, y: pot.y });
  }

  const sown = {
    ...state,
    nursery: {
      ...(state.nursery ?? emptyNursery()),
      pots: (state.nursery?.pots ?? []).map((item) =>
        item.id === pot.id
          ? {
              ...item,
              phase: 'growing' as const,
              speciesId: task.speciesId,
              sownAt: absoluteGameMinute(
                state.time.day,
                state.time.minuteOfDay,
                state.stage.ticksPerDay,
              ),
            }
          : item,
      ),
    },
  };

  return untrackUnit(dropNurseryTask(sown, task.id), resident.id, 'wu-11');
}

function stepPlant(state: GameState, resident: Resident, task: NurseryTask): GameState {
  const pot = state.nursery?.pots.find((item) => item.id === task.potId);
  const carrying = state.nursery?.carries.find((item) => item.residentId === resident.id);

  if (carrying === undefined && (pot === undefined || pot.speciesId === null)) {
    return dropNurseryTask(state, task.id);
  }

  if (carrying === undefined && pot !== undefined && pot.speciesId !== null) {
    if (!idleOn(resident, { x: pot.x, y: pot.y })) {
      return walkNursery(state, resident, task, { x: pot.x, y: pot.y });
    }

    const picked: GameState = {
      ...state,
      nursery: {
        ...(state.nursery ?? emptyNursery()),
        pots: (state.nursery?.pots ?? []).map((item) =>
          item.id === pot.id
            ? { ...item, phase: 'empty' as const, speciesId: null, sownAt: null }
            : item,
        ),
        carries: [
          ...(state.nursery?.carries ?? []),
          { residentId: resident.id, potId: pot.id, speciesId: pot.speciesId },
        ],
        tasks: (state.nursery?.tasks ?? []).map((item) =>
          item.id === task.id ? { ...item, phase: 'to-site' as const } : item,
        ),
      },
    };

    return trackUnit(picked, {
      kind: 'wu-12',
      residentId: resident.id,
      jobId: 'seedling',
      targetId: pot.id,
      phase: 'to-site',
    });
  }

  if (carrying === undefined) {
    return dropNurseryTask(state, task.id);
  }

  if (plantBlock(state, task.x, task.y, task.id) !== null) {
    return retargetSeedling(state, resident, task, carrying);
  }

  if (!idleOn(resident, { x: task.x, y: task.y })) {
    return walkNursery(state, resident, task, { x: task.x, y: task.y });
  }

  return plantOne(state, resident, task, carrying.speciesId);
}

function retargetSeedling(
  state: GameState,
  resident: Resident,
  task: NurseryTask,
  carrying: SeedlingCarry,
): GameState {
  const next = nearestPlantable(state, resident, task.id);

  if (next === null) {
    const returned: GameState = {
      ...state,
      nursery: {
        ...(state.nursery ?? emptyNursery()),
        pots: (state.nursery?.pots ?? []).map((item) =>
          item.id === carrying.potId
            ? { ...item, phase: 'ready' as const, speciesId: carrying.speciesId, sownAt: null }
            : item,
        ),
        carries: (state.nursery?.carries ?? []).filter((item) => item.residentId !== resident.id),
      },
    };

    return untrackUnit(dropNurseryTask(returned, task.id), resident.id, 'wu-12');
  }

  const aimed: GameState = {
    ...state,
    nursery: {
      ...(state.nursery ?? emptyNursery()),
      tasks: (state.nursery?.tasks ?? []).map((item) =>
        item.id === task.id ? { ...item, x: next.x, y: next.y } : item,
      ),
    },
  };

  return walkNursery(aimed, resident, { ...task, x: next.x, y: next.y }, next);
}

function plantOne(
  state: GameState,
  resident: Resident,
  task: NurseryTask,
  speciesId: string,
): GameState {
  const species = state.stage.treeCatalog.find((item) => item.speciesId === speciesId);

  if (species === undefined || plantBlock(state, task.x, task.y, task.id) !== null) {
    return retargetSeedling(
      state,
      resident,
      task,
      state.nursery?.carries.find((item) => item.residentId === resident.id) ?? {
        residentId: resident.id,
        potId: task.potId,
        speciesId,
      },
    );
  }

  const plantedAt = absoluteGameMinute(
    state.time.day,
    state.time.minuteOfDay,
    state.stage.ticksPerDay,
  );
  const issued = issueForestryId(state, 'tree');
  const planted: GameState = {
    ...state,
    forestry: {
      ...issued.state.forestry,
      trees: [
        ...state.forestry.trees,
        {
          id: issued.id,
          x: task.x,
          y: task.y,
          speciesId,
          plantedAt,
          phase: 'growing',
          fruitReadyAt:
            species.fruitResourceId === null ? null : plantedAt + species.growthGameMinutes,
        },
      ],
    },
    nursery: {
      ...(state.nursery ?? emptyNursery()),
      carries: (state.nursery?.carries ?? []).filter((item) => item.residentId !== resident.id),
    },
  };

  return untrackUnit(dropNurseryTask(planted, task.id), resident.id, 'wu-12');
}

function nearestPlantable(state: GameState, resident: Resident, taskId: string): GridCoord | null {
  let best: GridCoord | null = null;
  let bestCost = Number.POSITIVE_INFINITY;

  for (let y = 0; y < state.world.height; y += 1) {
    for (let x = 0; x < state.world.width; x += 1) {
      if (plantBlock(state, x, y, taskId) !== null) {
        continue;
      }

      const cost = Math.abs(x - resident.cell.x) + Math.abs(y - resident.cell.y);

      if (cost < bestCost && findPath(state, resident.cell, { x, y }) !== null) {
        best = { x, y };
        bestCost = cost;
      }
    }
  }

  return best;
}

function walkNursery(
  state: GameState,
  resident: Resident,
  task: NurseryTask,
  cell: GridCoord,
): GameState {
  if (walkKeepsDestination(resident, cell)) {
    return trackUnit(state, {
      kind: task.purpose === 'sow' ? 'wu-11' : 'wu-12',
      residentId: resident.id,
      jobId: task.purpose,
      targetId: task.potId,
      phase: task.phase,
    });
  }

  const walked = setDestination(state, resident.id, cell);
  if (!walked.ok) {
    const load = state.nursery?.carries.find((c) => c.residentId === resident.id);
    if (load) return retargetSeedling(state, resident, task, load);
    return untrackUnit(
      dropNurseryTask(state, task.id),
      resident.id,
      task.purpose === 'sow' ? 'wu-11' : 'wu-12',
    );
  }
  const base = walked.state;
  const tracked = trackUnit(base, {
    kind: task.purpose === 'sow' ? 'wu-11' : 'wu-12',
    residentId: resident.id,
    jobId: task.purpose,
    targetId: task.potId,
    phase: task.phase,
  });

  return tracked;
}

function assignTask(state: GameState, taskId: string, residentId: string): GameState {
  return {
    ...state,
    nursery: {
      ...(state.nursery ?? emptyNursery()),
      tasks: (state.nursery?.tasks ?? []).map((task) =>
        task.id === taskId && task.residentId === null ? { ...task, residentId } : task,
      ),
    },
  };
}

function dropNurseryTask(state: GameState, taskId: string): GameState {
  const task = state.nursery?.tasks.find((item) => item.id === taskId);
  const cleared =
    task?.residentId === null || task?.residentId === undefined
      ? state
      : clearQueuedPath(state, task.residentId);

  return {
    ...cleared,
    nursery: {
      ...(cleared.nursery ?? emptyNursery()),
      tasks: (cleared.nursery?.tasks ?? []).filter((item) => item.id !== taskId),
    },
  };
}

function nextFree(state: GameState, task: NurseryTask): string | null {
  const pot = state.nursery?.pots.find((p) => p.id === task.potId);
  if (!pot) return null;
  for (const r of state.residents) {
    if (
      r.status !== 'idle' ||
      holdsWork(state, r.id) ||
      isCarrying(state, r.id) ||
      hasActiveUnit(state, r.id)
    )
      continue;
    if (
      !canWork(state, r.id) ||
      !state.labor.eligibility.some((e) => e.residentId === r.id && e.eligible) ||
      !newLaborAllowed(state, r.id)
    )
      continue;
    const post = state.labor.facilities.find((f) => f.generalAssignedIds.includes(r.id));
    // Standalone stages without labor facilities use eligible general workers.
    if (
      state.stage.laborCatalog.length > 0 &&
      (!post ||
        !state.construction.facilities.some(
          (f) => f.id === post.facilityId && f.kind === 'forestry-office',
        ) ||
        !readyForPost(state, r.id, post.facilityId))
    )
      continue;
    if (findPath(state, r.cell, pot) !== null) return r.id;
  }
  return null;
}

function idleOn(resident: Resident, cell: GridCoord): boolean {
  return resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y;
}
