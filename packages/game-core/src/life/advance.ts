import { cleanFires, visitFire } from './campfire';
import { hasActiveUnit } from '../behavior/ownership';
import { canSearchFood, edibleSupply } from '../food/sources';
import { homeApproach } from '../housing/assign';
import { doorFrontCells } from '../world/grid';
import { mealWindowOpen as mealWindowOpenStage, residentPhase, anyShift } from '../labor/schedule';
import { canWork } from '../population/life';
import { findPath } from '../resident/path';
import { setDestination } from '../resident/commands';
import { stopAt } from '../resident/move';
import type { Resident } from '../resident/types';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { isWalkable } from '../world/query';
import { isCarrying, holdsWork } from './query';
import { lifeRoll, lifeSettings } from './settings';
import type { LifeKind, ResidentLife } from './types';

/** One pass of wander, return, and sleep. Includes evening campfire visits before the trip home. */
export function settleLife(state: GameState, allowWander = true): GameState {
  const aligned = alignLife(cleanFires(state));
  let current = aligned;
  let residents = aligned.residents;
  let records = aligned.life.residents;

  for (const resident of aligned.residents) {
    const index = records.findIndex((record) => record.residentId === resident.id);
    const record = records[index];

    if (record === undefined || index < 0) {
      continue;
    }

    const next = decide(current, resident, record, allowWander);

    if (next === null) {
      continue;
    }

    current = next.state;
    residents = next.state.residents;
    records = records.map((item, itemIndex) => (itemIndex === index ? next.record : item));
    current = { ...current, residents, life: { residents: records } };
  }

  return current;
}

export function initialLife(residents: readonly { id: string }[]): GameState['life'] {
  return {
    residents: residents.map((resident) => blankLife(resident.id)),
  };
}

function decide(
  state: GameState,
  resident: Resident,
  record: ResidentLife,
  allowWander: boolean,
): { state: GameState; record: ResidentLife } | null {
  const phase = residentPhase(state, resident.id);
  const now = absoluteMinute(state);

  if (phase === 'work' && (record.kind === 'indoor-sleep' || record.kind === 'outdoor-sleep')) {
    return wake(state, resident, record);
  }

  if (record.kind === 'indoor-sleep' || record.kind === 'outdoor-sleep') {
    return holdSleep(state, resident, record);
  }

  if (isCarrying(state, resident.id) || holdsWork(state, resident.id)) {
    return record.kind === 'none'
      ? null
      : { state, record: { ...record, kind: 'none', waitUntil: null } };
  }

  if (
    hasActiveUnit(state, resident.id) ||
    state.food.tasks.some((t) => t.residentId === resident.id) ||
    state.commutes?.some((t) => t.id === resident.id) ||
    state.uniformReturns?.some((item) => item.id === resident.id)
  ) {
    return record.kind === 'none'
      ? null
      : { state, record: { ...record, kind: 'none', waitUntil: null } };
  }

  if (
    phase === 'work' &&
    record.kind === 'wander' &&
    resident.status === 'moving' &&
    canWork(state, resident.id) &&
    openWorkWaiting(state)
  ) {
    return {
      state: stopResident(state, resident),
      record: { ...record, kind: 'none', waitUntil: null },
    };
  }

  if (hungryEnoughToInterrupt(state, resident, record)) {
    return {
      state: stopResident(state, resident),
      record: { ...record, kind: 'none', waitUntil: null },
    };
  }

  // A destination set outside life (dev, test, or a haul that has not stamped a kind) keeps its path.
  if (resident.status === 'moving' && record.kind === 'none') {
    return null;
  }

  if (phase === 'sleep') {
    return enterNight(state, resident, record);
  }

  if (phase === 'rest') {
    if (record.kind !== 'return' && allowWander && state.campfires?.length) {
      const route = homeRoute(state, resident);
      if (route.length === null || state.time.minuteOfDay < departureMinute(state, route.length)) {
        const visit = visitFire(state, resident);
        if (visit === state && record.kind === 'wander') return null;
        if (visit)
          return {
            state: visit,
            record:
              record.kind === 'wander' ? record : { ...record, kind: 'wander', waitUntil: null },
          };
      }
    }
    const headed = headHome(state, resident, record, false);

    if (headed !== null) {
      return headed;
    }

    if (record.kind === 'return' || headsHome(state, resident)) {
      return null;
    }
  }

  if (!allowWander) {
    return null;
  }

  return wander(state, resident, record, now);
}

function wake(
  state: GameState,
  resident: Resident,
  record: ResidentLife,
): { state: GameState; record: ResidentLife } {
  const cell =
    record.kind === 'indoor-sleep'
      ? (record.sleepCell ?? homeApproach(state, resident.id) ?? resident.cell)
      : resident.cell;
  const stopped = place(state, resident, cell);

  return {
    state: stopped,
    record: {
      ...record,
      kind: 'none',
      waitUntil: null,
      choiceDay: null,
      earlyHome: false,
      sleepCell: null,
    },
  };
}

function holdSleep(
  state: GameState,
  resident: Resident,
  record: ResidentLife,
): { state: GameState; record: ResidentLife } | null {
  if (resident.status === 'idle' && resident.path.length === 0 && resident.nextCell === null) {
    return null;
  }

  return { state: stopResident(state, resident), record };
}

function enterNight(
  state: GameState,
  resident: Resident,
  record: ResidentLife,
): { state: GameState; record: ResidentLife } | null {
  if (resident.homeFacilityId === null) {
    return {
      state: stopResident(state, resident),
      record: {
        ...record,
        kind: 'outdoor-sleep',
        waitUntil: null,
        sleepCell: { ...resident.cell },
      },
    };
  }

  if (record.kind === 'return' && resident.status === 'moving') return null;
  const { approach } = homeRoute(state, resident);
  const door = arrivedDoor(state, resident);

  if (door !== null && resident.status === 'idle') {
    return {
      state,
      record: {
        ...record,
        kind: 'indoor-sleep',
        waitUntil: null,
        sleepCell: door,
      },
    };
  }

  return sendHome(state, resident, record, approach);
}

// A rest minute changes the clock, but rarely the route. Cache only the last
// approach and length per immutable resident, never a mutable path or GameState.
type HomeRoute = {
  stage: GameState['stage'];
  world: GameState['world'];
  construction: GameState['construction'];
  approach: GridCoord | null;
  length: number | null;
};
const homeRoutes = new WeakMap<Resident, HomeRoute>();
function homeRoute(state: GameState, resident: Resident): HomeRoute {
  const { world, construction, stage } = state;
  const entry = homeRoutes.get(resident);
  if (
    entry &&
    entry.stage === stage &&
    entry.world === world &&
    entry.construction === construction
  )
    return entry;
  const approach = homeApproach(state, resident.id);
  const length = approach ? (findPath(state, resident.cell, approach)?.length ?? null) : null;
  const result = { stage, world, construction, approach, length };
  homeRoutes.set(resident, result);
  return result;
}
function headHome(
  state: GameState,
  resident: Resident,
  record: ResidentLife,
  force: boolean,
): { state: GameState; record: ResidentLife } | null {
  if (resident.homeFacilityId === null) {
    return null;
  }

  if (record.kind === 'return' && resident.status === 'moving') return null;
  const { approach, length } = homeRoute(state, resident);
  const door = arrivedDoor(state, resident);

  if (door !== null && resident.status === 'idle') {
    return {
      state,
      record: {
        ...record,
        kind: 'indoor-sleep',
        waitUntil: null,
        sleepCell: door,
      },
    };
  }

  if (approach === null) {
    return null;
  }

  const chosen = chooseEarly(state, resident.id, record);
  const due =
    force ||
    chosen.earlyHome ||
    (length !== null && state.time.minuteOfDay >= departureMinute(state, length));

  if (!due) {
    return chosen.record === record ? null : { state, record: chosen.record };
  }

  return sendHome(state, resident, chosen.record, approach);
}

function sendHome(
  state: GameState,
  resident: Resident,
  record: ResidentLife,
  approach: GridCoord | null,
): { state: GameState; record: ResidentLife } | null {
  const nextRecord: ResidentLife = { ...record, kind: 'return', waitUntil: null };

  if (record.kind === 'return' && resident.status === 'moving') {
    return null;
  }

  if (approach === null) {
    return { state: stopResident(state, resident), record: nextRecord };
  }

  if (sameCell(resident.cell, approach) && resident.status === 'idle') {
    return {
      state,
      record: {
        ...nextRecord,
        kind: 'indoor-sleep',
        sleepCell: { x: approach.x, y: approach.y },
      },
    };
  }

  if (headsTo(resident, approach)) {
    return record.kind === 'return' ? null : { state, record: nextRecord };
  }

  const walked = setDestination(state, resident.id, approach);

  return { state: walked.ok ? walked.state : state, record: nextRecord };
}

function wander(
  state: GameState,
  resident: Resident,
  record: ResidentLife,
  now: number,
): { state: GameState; record: ResidentLife } | null {
  if (!canWander(state, resident)) {
    return record.kind === 'wander'
      ? { state, record: { ...record, kind: 'none', waitUntil: null } }
      : null;
  }

  if (resident.status === 'moving' && record.kind === 'wander') {
    return null;
  }

  if (record.kind === 'wander' && resident.status === 'idle') {
    if (record.waitUntil === null) {
      return {
        state,
        record: {
          ...record,
          waitUntil: now + lifeSettings(state.stage).wanderWaitMinutes,
        },
      };
    }

    if (now < record.waitUntil) {
      return null;
    }
  }

  const target = wanderTarget(state, resident, now);

  if (target === null) {
    return record.kind === 'wander'
      ? null
      : {
          state,
          record: {
            ...record,
            kind: 'wander',
            waitUntil: now + lifeSettings(state.stage).wanderWaitMinutes,
          },
        };
  }

  const walked = setDestination(state, resident.id, target);

  if (!walked.ok) {
    return null;
  }

  return {
    state: walked.state,
    record: { ...record, kind: 'wander', waitUntil: null },
  };
}

function canWander(state: GameState, resident: Resident): boolean {
  const phase = residentPhase(state, resident.id);

  if (phase === 'sleep' || isCarrying(state, resident.id) || holdsWork(state, resident.id)) {
    return false;
  }

  if (phase === 'work' && canWork(state, resident.id) && openWorkWaiting(state)) {
    return false;
  }

  if (mealShouldClaim(state, resident)) {
    return false;
  }

  return lifeSettings(state.stage).wanderRadius > 0;
}

function mealWindowOpen(state: GameState): boolean {
  return mealWindowOpenStage(state.stage, state.time.minuteOfDay);
}

function mealShouldClaim(state: GameState, resident: Resident): boolean {
  if (!mealWindowOpen(state)) {
    return false;
  }

  const food = state.food.residents.find((item) => item.residentId === resident.id);

  if (food === undefined || absoluteMinute(state) < food.hungryAt) {
    return false;
  }

  if (holdsWork(state, resident.id) || isCarrying(state, resident.id)) {
    return false;
  }

  const supply = edibleSupply(state);

  if (!canSearchFood(state, food, supply)) {
    return false;
  }

  return supply > 0;
}

function hungryEnoughToInterrupt(
  state: GameState,
  resident: Resident,
  record: ResidentLife,
): boolean {
  if (record.kind !== 'wander' || resident.status !== 'moving') {
    return false;
  }

  return mealShouldClaim(state, resident);
}

function chooseEarly(
  state: GameState,
  residentId: string,
  record: ResidentLife,
): { record: ResidentLife; earlyHome: boolean } {
  if (record.choiceDay === state.time.day) {
    return { record, earlyHome: record.earlyHome };
  }

  const settings = lifeSettings(state.stage);
  const roll = lifeRoll(settings.seed, residentId, state.time.day, 17) % 1000;
  const earlyHome = roll < settings.earlyReturnPermille;

  return {
    earlyHome,
    record: { ...record, choiceDay: state.time.day, earlyHome },
  };
}

function wanderTarget(state: GameState, resident: Resident, now: number): GridCoord | null {
  const radius = lifeSettings(state.stage).wanderRadius;
  const options: GridCoord[] = [];

  for (let y = resident.cell.y - radius; y <= resident.cell.y + radius; y += 1) {
    for (let x = resident.cell.x - radius; x <= resident.cell.x + radius; x += 1) {
      if (Math.max(Math.abs(x - resident.cell.x), Math.abs(y - resident.cell.y)) > radius) {
        continue;
      }

      if ((x === resident.cell.x && y === resident.cell.y) || !isWalkable(state, { x, y })) {
        continue;
      }

      const path = findPath(state, resident.cell, { x, y });

      if (path === null || path.length === 0) {
        continue;
      }

      options.push({ x, y });
    }
  }

  const approach = homeApproach(state, resident.id);
  const safe =
    approach === null
      ? options
      : options.filter((cell) => {
          const trip = findPath(state, resident.cell, cell);
          const home = findPath(state, cell, approach);

          if (trip === null || home === null) {
            return false;
          }

          const arrival = state.time.minuteOfDay + trip.length * state.stage.gameMinutesPerCell;
          return arrival < departureMinute(state, home.length);
        });

  safe.sort((left, right) => left.x - right.x || left.y - right.y);

  if (safe.length === 0) {
    return null;
  }

  const settings = lifeSettings(state.stage);
  const index = lifeRoll(settings.seed, resident.id, now, 3) % safe.length;
  return safe[index] ?? null;
}

function arrivedDoor(state: GameState, resident: Resident): GridCoord | null {
  if (resident.homeFacilityId === null) {
    return null;
  }

  const house = state.construction.facilities.find(
    (facility) => facility.id === resident.homeFacilityId,
  );

  if (house === undefined) {
    return null;
  }

  const beside = doorFrontCells(house.anchor, house.rotation, house.cells).some(
    (cell) => cell.x === resident.cell.x && cell.y === resident.cell.y,
  );

  return beside ? { x: resident.cell.x, y: resident.cell.y } : null;
}

function departureMinute(state: GameState, cells: number): number {
  const travel = cells * state.stage.gameMinutesPerCell;
  const aimed = state.stage.sleepStartMinute - travel - 1;
  return aimed < state.stage.workEndMinute ? state.stage.workEndMinute : aimed;
}

function alignLife(state: GameState): GameState {
  const ids = new Set(state.residents.map((resident) => resident.id));
  const kept = state.life.residents.filter((record) => ids.has(record.residentId));
  const known = new Set(kept.map((record) => record.residentId));
  const added = state.residents
    .filter((resident) => !known.has(resident.id))
    .map((resident) => blankLife(resident.id));

  if (added.length === 0 && kept.length === state.life.residents.length) {
    return state;
  }

  return { ...state, life: { residents: [...kept, ...added] } };
}

function blankLife(residentId: string): ResidentLife {
  return {
    residentId,
    kind: 'none',
    waitUntil: null,
    choiceDay: null,
    earlyHome: false,
    sleepCell: null,
  };
}

function stopResident(state: GameState, resident: Resident): GameState {
  if (resident.status === 'idle' && resident.nextCell === null && resident.path.length === 0) {
    return state;
  }

  return place(state, resident, resident.cell);
}

function place(state: GameState, resident: Resident, cell: GridCoord): GameState {
  return {
    ...state,
    residents: state.residents.map((item) =>
      item.id === resident.id ? stopAt(item, cell.x, cell.y) : item,
    ),
  };
}

function headsHome(state: GameState, resident: Resident): boolean {
  if (resident.status !== 'moving') return false;
  const { approach } = homeRoute(state, resident);
  return approach !== null && headsTo(resident, approach);
}

function headsTo(resident: Resident, cell: GridCoord): boolean {
  const last = resident.path[resident.path.length - 1] ?? resident.nextCell;
  return last !== null && last !== undefined && sameCell(last, cell);
}

function sameCell(left: GridCoord, right: GridCoord): boolean {
  return left.x === right.x && left.y === right.y;
}

function absoluteMinute(state: GameState): number {
  return (state.time.day - 1) * state.stage.ticksPerDay + state.time.minuteOfDay;
}

function openWorkWaiting(state: GameState): boolean {
  return (
    state.agriculture.tasks.some((task) => task.residentId === null) ||
    state.forestry.tasks.some((task) => task.residentId === null) ||
    state.production.tasks.some((task) => task.residentId === null) ||
    state.logistics.activities.some((activity) => activity.residentId === null) ||
    state.logistics.recoveryHauls.some((haul) => haul.residentId === null) ||
    state.forestry.yields.length > 0 ||
    state.agriculture.yields.length > 0 ||
    state.production.work.length > 0 ||
    state.production.outputBuffer.length > 0 ||
    state.construction.orders.length > 0
  );
}

/** Stop a wander so an assigned worker can take a task in the same step. */
export function yieldWanderToWork(state: GameState): GameState {
  if (!anyShift(state)) {
    return state;
  }

  let current = state;

  for (const resident of state.residents) {
    const record = current.life.residents.find((item) => item.residentId === resident.id);

    if (residentPhase(state, resident.id) !== 'work' || record?.kind !== 'wander') {
      continue;
    }

    if (!openWorkWaiting(current) || !canWork(current, resident.id)) {
      continue;
    }

    current = stopResident(current, resident);
    current = {
      ...current,
      life: {
        residents: current.life.residents.map((item) =>
          item.residentId === resident.id ? { ...item, kind: 'none', waitUntil: null } : item,
        ),
      },
    };
  }

  return current;
}

export function lifeKind(state: GameState, residentId: string): LifeKind {
  return state.life.residents.find((record) => record.residentId === residentId)?.kind ?? 'none';
}

export function nextHomeDeparture(state: GameState): number | null {
  let soonest: number | null = null;
  for (const resident of state.residents) {
    if (!resident.homeFacilityId || resident.status !== 'idle') continue;
    const record = state.life.residents.find((l) => l.residentId === resident.id);
    if (record?.kind === 'indoor-sleep' || record?.kind === 'outdoor-sleep') continue;
    const { length } = homeRoute(state, resident);
    if (length === null) continue;
    const delay = departureMinute(state, length) - state.time.minuteOfDay;
    if (delay > 0 && (soonest === null || delay < soonest)) soonest = delay;
  }
  return soonest;
}
