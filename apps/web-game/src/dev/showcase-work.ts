import type { GameState, GridCoord, StageDefinition } from 'game-core';
import {
  advance,
  doorFrontCells,
  MVP_STAGE,
  placeFacility,
  placeRoad,
  setDestination,
  setLaborEligibility,
  setWorkerTarget,
} from 'game-core';

/** Dev-only workplace visit. It is not a product stage. */
export const SHOWCASE_WORK_ID = 'dev-showcase-work';

export const BUILDER_ID = 'resident-builder';
export const LUMBER_ID = 'resident-lumber';
export const HOME_ID = 'house-1';
export const WORKSHOP_ID = 'workshop-1';
export const CAMP_ID = 'gather-1';
export const SITE_ANCHOR = { x: 13, y: 6 } as const;

/** Ground point the opening view looks at. The seeded layout itself stays put. */
export const WORK_VIEW_TARGET = { x: 8.5, z: 5.5 } as const;

export type WorkOutfit = 'builder' | 'lumberjack';

const outfits = new Map<string, WorkOutfit>();

export function workOutfit(residentId: string): WorkOutfit | undefined {
  return outfits.get(residentId);
}

export function workOutfits(): ReadonlyMap<string, WorkOutfit> {
  return outfits;
}

export function resetShowcaseWork(): void {
  outfits.clear();
}

/**
 * House, workshop, and lumber camp face south.
 * Both adults start on the house footprint and leave through that south door.
 */
export function showcaseWorkStage(): StageDefinition {
  const width = 16;
  const height = 10;

  return {
    ...MVP_STAGE,
    stageId: SHOWCASE_WORK_ID,
    initialMinuteOfDay: 10 * 60,
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    lifeWanderRadius: 0,
    lifeEarlyReturnPermille: 0,
    birthChancePerDay: 0,
    world: {
      width,
      height,
      cellSize: 1,
      terrain: Array.from({ length: width * height }, () => ({
        kind: 'ground',
        buildable: true,
        walkable: true,
      })),
      naturalElements: [{ id: 'tree-1', x: 1, y: 3, kind: 'timber' }],
    },
    facilityCatalog: [
      { kind: 'simple-facility', width: 2, depth: 1, rotationAllowed: false },
      { kind: 'builders-workshop', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-gather', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: HOME_ID, kind: 'simple-facility', anchor: { x: 4, y: 6 }, rotation: 0 },
      { id: WORKSHOP_ID, kind: 'builders-workshop', anchor: { x: 10, y: 6 }, rotation: 0 },
      { id: CAMP_ID, kind: 'test-gather', anchor: { x: 1, y: 6 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 6 }, rotation: 0 },
    ],
    residents: [
      { id: BUILDER_ID, x: 4, y: 6, sex: 'male' },
      { id: LUMBER_ID, x: 5, y: 6, sex: 'female' },
    ],
    resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 4 },
    ],
    laborCatalog: [
      { facilityKind: 'builders-workshop', maxWorkers: 1 },
      { facilityKind: 'test-gather', maxWorkers: 1 },
    ],
    initialLaborEligibility: [
      { residentId: BUILDER_ID, eligible: false },
      { residentId: LUMBER_ID, eligible: false },
    ],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 1, y: 3, kind: 'timber', resourceId: 'wood', quantity: 3 }],
    constructionCatalog: [{ facilityKind: 'simple-facility', resourceId: 'wood', quantity: 1 }],
    housingCatalog: [{ facilityKind: 'simple-facility', residentCapacity: 4 }],
    foodCatalog: [],
    mealQuantity: 0,
    initialFood: [],
  };
}

/** South road in front of every door. Called once, before the residents start walking. */
export function prepareShowcaseWork(state: GameState): GameState {
  resetShowcaseWork();
  let current = state;

  for (let x = 0; x < current.world.width; x += 1) {
    current = applied(placeRoad(current, { x, y: 5 }), `road ${x},5`);
  }

  return current;
}

/**
 * Until each adult is standing on the workplace door, keep that walk.
 * Arrival changes the outfit and only then starts the house order or the tree cut.
 */
export function steerShowcaseWork(state: GameState): GameState {
  let current = state;
  current = steerVisit(current, BUILDER_ID, WORKSHOP_ID, 'builder');
  current = steerVisit(current, LUMBER_ID, CAMP_ID, 'lumberjack');
  return current;
}

/** Walks the scripted visits, then keeps advancing until both jobs have happened. */
export function runShowcaseWork(state: GameState, steps: number, deltaMs: number): GameState {
  let current = state;

  for (let step = 0; step < steps; step += 1) {
    current = steerShowcaseWork(current);
    const stepped = advance(current, deltaMs);

    if (!stepped.ok) {
      throw new Error(stepped.reason);
    }

    current = stepped.state;
  }

  return current;
}

function steerVisit(
  state: GameState,
  residentId: string,
  facilityId: string,
  outfit: WorkOutfit,
): GameState {
  const resident = state.residents.find((item) => item.id === residentId);
  const facility = state.construction.facilities.find((item) => item.id === facilityId);

  if (resident === undefined || facility === undefined || outfits.has(residentId)) {
    return state;
  }

  const doors = doorFrontCells(facility.anchor, facility.rotation, facility.cells);
  const atDoor =
    resident.status === 'idle' &&
    doors.some((door) => door.x === resident.cell.x && door.y === resident.cell.y);

  if (!atDoor) {
    if (resident.status !== 'idle') {
      return state;
    }

    const door = nearestDoor(doors, resident.cell);
    const walked = setDestination(state, residentId, door);
    return walked.ok ? walked.state : state;
  }

  outfits.set(residentId, outfit);
  let current = applied(setLaborEligibility(state, residentId, true), `${residentId} eligible`);

  if (outfit === 'builder' && !siteOpened(current)) {
    current = applied(
      placeFacility(current, { kind: 'simple-facility', anchor: SITE_ANCHOR, rotation: 0 }),
      'house site',
    );
  }

  return applied(setWorkerTarget(current, facilityId, 1), `${facilityId} staff`);
}

function siteOpened(state: GameState): boolean {
  const same = (anchor: GridCoord): boolean =>
    anchor.x === SITE_ANCHOR.x && anchor.y === SITE_ANCHOR.y;

  return (
    state.construction.orders.some((order) => same(order.anchor)) ||
    state.construction.facilities.some((facility) => same(facility.anchor))
  );
}

function nearestDoor(doors: readonly GridCoord[], from: GridCoord): GridCoord {
  const ranked = [...doors].sort((left, right) => {
    const leftCost = Math.abs(left.x - from.x) + Math.abs(left.y - from.y);
    const rightCost = Math.abs(right.x - from.x) + Math.abs(right.y - from.y);

    if (leftCost !== rightCost) {
      return leftCost - rightCost;
    }

    if (left.x !== right.x) {
      return left.x - right.x;
    }

    return left.y - right.y;
  });
  const door = ranked[0];

  if (door === undefined) {
    throw new Error('A workplace has no door.');
  }

  return door;
}

function applied(
  result: { ok: boolean; state: GameState; reason?: string },
  label: string,
): GameState {
  if (!result.ok) {
    throw new Error(`${label} failed (${result.reason ?? 'unknown'})`);
  }

  return result.state;
}
