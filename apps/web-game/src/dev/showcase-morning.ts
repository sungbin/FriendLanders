import type { GameState, GridCoord, StageDefinition } from 'game-core';
import {
  doorFrontCells,
  MVP_STAGE,
  placeFacility,
  placeRoad,
  queryFacilityLabor,
  registerPlot,
  setDestination,
  setLaborEligibility,
  setWorkerTarget,
  sowCrop,
} from 'game-core';

/** Dev-only morning commute. It is not a product stage, and it does not add a forestry office. */
export const SHOWCASE_MORNING_ID = 'dev-showcase-morning';

export const MORNING_VIEW_TARGET = { x: 11, z: 5.5 } as const;

export type MorningOutfit = 'builder' | 'lumberjack' | 'sawmill' | 'farmer';

type Crew = {
  id: string;
  sex: 'male' | 'female';
  home: GridCoord;
  outfit: MorningOutfit;
  facilityId?: string;
  spot?: GridCoord;
};

const ADULT_BIRTH = -30_000;
const CHILD_BIRTH = 8 * 60;

export const MORNING_CREW: readonly Crew[] = [
  {
    id: 'builder-m',
    sex: 'male',
    home: { x: 1, y: 6 },
    outfit: 'builder',
    facilityId: 'workshop-1',
  },
  {
    id: 'builder-f',
    sex: 'female',
    home: { x: 1, y: 6 },
    outfit: 'builder',
    facilityId: 'workshop-1',
  },
  { id: 'lumber-m', sex: 'male', home: { x: 9, y: 6 }, outfit: 'lumberjack', facilityId: 'camp-1' },
  {
    id: 'lumber-f',
    sex: 'female',
    home: { x: 9, y: 6 },
    outfit: 'lumberjack',
    facilityId: 'camp-1',
  },
  { id: 'miller-m', sex: 'male', home: { x: 14, y: 6 }, outfit: 'sawmill', facilityId: 'mill-1' },
  { id: 'miller-f', sex: 'female', home: { x: 14, y: 6 }, outfit: 'sawmill', facilityId: 'mill-1' },
  { id: 'farmer-m', sex: 'male', home: { x: 3, y: 6 }, outfit: 'farmer', spot: { x: 3, y: 4 } },
  { id: 'farmer-f', sex: 'female', home: { x: 3, y: 6 }, outfit: 'farmer', spot: { x: 4, y: 4 } },
];

export const MORNING_CHILDREN = [
  { id: 'child-m', sex: 'male' as const, home: { x: 1, y: 6 } },
  { id: 'child-f', sex: 'female' as const, home: { x: 14, y: 6 } },
];

const SITE_ANCHOR = { x: 5, y: 9 } as const;

const outfits = new Map<string, MorningOutfit>();

export function morningOutfit(residentId: string): MorningOutfit | undefined {
  return outfits.get(residentId);
}

export function morningOutfits(): ReadonlyMap<string, MorningOutfit> {
  return outfits;
}

export function resetShowcaseMorning(): void {
  outfits.clear();
}

/**
 * Ten residents at 08:00. Eight adults have jobs. Two children only step out the south door.
 * Workplaces face that same south road.
 */
export function showcaseMorningStage(): StageDefinition {
  const width = 20;
  const height = 12;
  const adults = MORNING_CREW.map((person) => ({
    id: person.id,
    x: person.home.x,
    y: person.home.y,
    sex: person.sex,
    bornAtMinute: ADULT_BIRTH,
  }));
  const children = MORNING_CHILDREN.map((child) => ({
    id: child.id,
    x: child.home.x,
    y: child.home.y,
    sex: child.sex,
    bornAtMinute: CHILD_BIRTH,
  }));

  return {
    ...MVP_STAGE,
    stageId: SHOWCASE_MORNING_ID,
    initialMinuteOfDay: CHILD_BIRTH,
    adultAtMinute: 20_000,
    workStartMinute: 8 * 60,
    workEndMinute: 17 * 60,
    sleepStartMinute: 23 * 60,
    sleepEndMinute: 8 * 60,
    lifeWanderRadius: 0,
    lifeEarlyReturnPermille: 0,
    birthChancePerDay: 0,
    world: {
      width,
      height,
      cellSize: 1,
      terrain: Array.from({ length: width * height }, () => ({
        kind: 'ground' as const,
        buildable: true,
        walkable: true,
      })),
      naturalElements: [
        { id: 'tree-1', x: 11, y: 9, kind: 'timber' as const },
        { id: 'tree-2', x: 12, y: 9, kind: 'timber' as const },
      ],
    },
    facilityCatalog: [
      { kind: 'simple-facility', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'builders-workshop', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-gather', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'test-mill', width: 2, depth: 2, rotationAllowed: false },
      { kind: 'storage', width: 2, depth: 2, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'house-builders', kind: 'simple-facility', anchor: { x: 1, y: 6 }, rotation: 0 },
      { id: 'house-farmers', kind: 'simple-facility', anchor: { x: 3, y: 6 }, rotation: 0 },
      { id: 'house-lumber', kind: 'simple-facility', anchor: { x: 9, y: 6 }, rotation: 0 },
      { id: 'house-millers', kind: 'simple-facility', anchor: { x: 14, y: 6 }, rotation: 0 },
      { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 5, y: 6 }, rotation: 0 },
      { id: 'camp-1', kind: 'test-gather', anchor: { x: 11, y: 6 }, rotation: 0 },
      { id: 'mill-1', kind: 'test-mill', anchor: { x: 16, y: 6 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 16, y: 2 }, rotation: 0 },
    ],
    residents: [...adults, ...children],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'plank', unitVolume: 1 },
      { id: 'food', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 2,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood', 'plank'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 12 },
    ],
    laborCatalog: [
      { facilityKind: 'builders-workshop', maxWorkers: 2 },
      { facilityKind: 'test-gather', maxWorkers: 2 },
      { facilityKind: 'test-mill', maxWorkers: 2 },
    ],
    initialLaborEligibility: [...adults, ...children].map((person) => ({
      residentId: person.id,
      eligible: false,
    })),
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [
      { id: 'tree-1', x: 11, y: 9, kind: 'timber' as const, resourceId: 'wood', quantity: 3 },
      { id: 'tree-2', x: 12, y: 9, kind: 'timber' as const, resourceId: 'wood', quantity: 3 },
    ],
    constructionCatalog: [{ facilityKind: 'simple-facility', resourceId: 'wood', quantity: 1 }],
    productionCatalog: [
      {
        facilityKind: 'test-mill',
        jobId: 'morning-saw',
        inputs: [{ resourceId: 'wood', quantity: 1 }],
        outputs: [{ resourceId: 'plank', quantity: 1 }],
        outputCapacity: 4,
      },
    ],
    housingCatalog: [{ facilityKind: 'simple-facility', residentCapacity: 4 }],
    cropCatalog: [{ cropId: 'grain', resourceId: 'food', growthGameMinutes: 60, yieldQuantity: 1 }],
    foodCatalog: [],
    mealQuantity: 0,
    initialFood: [],
  };
}

/** South road in front of every door, plus the two fields the farmers will sow. */
export function prepareShowcaseMorning(state: GameState): GameState {
  resetShowcaseMorning();
  let current = state;

  for (let x = 0; x < current.world.width; x += 1) {
    current = applied(placeRoad(current, { x, y: 5 }), `road ${x},5`);
  }

  current = applied(registerPlot(current, { plotId: 'plot-1', x: 3, y: 3 }), 'plot-1');
  current = applied(registerPlot(current, { plotId: 'plot-2', x: 4, y: 3 }), 'plot-2');
  return current;
}

/**
 * Adults walk to their own workplace. Clothes change on arrival, and only then does that job open.
 * One labor seat opens per call so the person at that door is the person who is hired.
 */
export function steerShowcaseMorning(state: GameState): GameState {
  let current = sendPending(state);
  const arrival = MORNING_CREW.find(
    (person) =>
      person.facilityId !== undefined && !outfits.has(person.id) && atGoal(current, person),
  );

  if (arrival?.facilityId !== undefined) {
    outfits.set(arrival.id, arrival.outfit);
    current = applied(setLaborEligibility(current, arrival.id, true), `${arrival.id} eligible`);
    const staffed = queryFacilityLabor(current, arrival.facilityId)?.generalTarget ?? 0;
    current = applied(
      setWorkerTarget(current, arrival.facilityId, staffed + 1),
      `${arrival.facilityId} staff`,
    );

    if (arrival.outfit === 'builder' && !siteOpened(current)) {
      current = applied(
        placeFacility(current, { kind: 'simple-facility', anchor: SITE_ANCHOR, rotation: 0 }),
        'house site',
      );
    }

    return current;
  }

  for (const farmer of MORNING_CREW) {
    if (farmer.spot !== undefined && !outfits.has(farmer.id) && atGoal(current, farmer)) {
      outfits.set(farmer.id, farmer.outfit);
    }
  }

  const farmersDressed = MORNING_CREW.filter((person) => person.outfit === 'farmer').every(
    (person) => outfits.has(person.id),
  );
  const hired = current.labor.facilities.reduce(
    (count, facility) => count + facility.generalAssignedIds.length,
    0,
  );

  const fieldsReady = current.agriculture.plots.every(
    (plot) => plot.phase === 'empty' && plot.cropId === null,
  );

  if (farmersDressed && hired === 6 && fieldsReady && current.agriculture.tasks.length === 0) {
    current = applied(sowCrop(current, { plotId: 'plot-1', cropId: 'grain' }), 'sow plot-1');
    current = applied(sowCrop(current, { plotId: 'plot-2', cropId: 'grain' }), 'sow plot-2');
  }

  return current;
}

function sendPending(state: GameState): GameState {
  let current = state;

  for (const person of MORNING_CREW) {
    if (outfits.has(person.id)) {
      continue;
    }

    current = sendTo(current, person.id, goalCells(current, person));
  }

  for (const child of MORNING_CHILDREN) {
    const house = current.construction.facilities.find(
      (facility) => facility.anchor.x === child.home.x && facility.anchor.y === child.home.y,
    );

    if (house === undefined) {
      continue;
    }

    current = sendTo(current, child.id, doorFrontCells(house.anchor, house.rotation, house.cells));
  }

  return current;
}

function sendTo(state: GameState, residentId: string, goals: readonly GridCoord[]): GameState {
  const resident = state.residents.find((item) => item.id === residentId);

  if (resident === undefined || resident.status !== 'idle' || goals.length === 0) {
    return state;
  }

  if (goals.some((goal) => goal.x === resident.cell.x && goal.y === resident.cell.y)) {
    return state;
  }

  const walked = setDestination(state, residentId, nearest(goals, resident.cell));
  return walked.ok ? walked.state : state;
}

function atGoal(state: GameState, person: Crew): boolean {
  const resident = state.residents.find((item) => item.id === person.id);
  return (
    resident !== undefined &&
    resident.status === 'idle' &&
    goalCells(state, person).some(
      (goal) => goal.x === resident.cell.x && goal.y === resident.cell.y,
    )
  );
}

function goalCells(state: GameState, person: Crew): GridCoord[] {
  if (person.spot !== undefined) {
    return [person.spot];
  }

  const facility = state.construction.facilities.find((item) => item.id === person.facilityId);

  if (facility === undefined) {
    return [];
  }

  return doorFrontCells(facility.anchor, facility.rotation, facility.cells);
}

function siteOpened(state: GameState): boolean {
  const same = (anchor: GridCoord): boolean =>
    anchor.x === SITE_ANCHOR.x && anchor.y === SITE_ANCHOR.y;

  return (
    state.construction.orders.some((order) => same(order.anchor)) ||
    state.construction.facilities.some((facility) => same(facility.anchor))
  );
}

function nearest(goals: readonly GridCoord[], from: GridCoord): GridCoord {
  const ranked = [...goals].sort((left, right) => {
    const leftCost = Math.abs(left.x - from.x) + Math.abs(left.y - from.y);
    const rightCost = Math.abs(right.x - from.x) + Math.abs(right.y - from.y);
    return leftCost - rightCost || left.x - right.x || left.y - right.y;
  });
  const goal = ranked[0];

  if (goal === undefined) {
    throw new Error('A workplace has no door.');
  }

  return goal;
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
