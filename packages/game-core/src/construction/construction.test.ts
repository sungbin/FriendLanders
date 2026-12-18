import { until } from '../behavior/test-until';
import { describe, expect, it } from 'vitest';

import { availableForNewSupply, storedQuantity, totalQuantity } from '../economy/query';
import { setWorkerTarget } from '../labor/commands';
import { queryFacilityLabor } from '../labor/query';
import { advance } from '../time/advance';
import { pause, setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { placeFacility } from './commands';
import { storeResource } from '../economy/commands';
import { activeOrder, queryConstructionOrders, unmetQuantity } from './requirements';

function world(blocked: readonly { x: number; y: number }[] = []): WorldDefinition {
  const width = 10;
  const height = 10;
  const terrain = Array.from({ length: width * height }, () => ({
    kind: 'ground',
    buildable: true,
    walkable: true,
  }));

  for (const cell of blocked) {
    terrain[cell.y * width + cell.x] = { kind: 'water', buildable: false, walkable: false };
  }

  return { width, height, cellSize: 1, terrain, naturalElements: [] };
}

function stage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    // These fixtures stay on duty. The shift itself is covered in labor/schedule.test.ts.
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'construction-fixture',
    world: world(),
    facilityCatalog: [
      { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-small', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 3 }],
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
      {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: 4,
      },
    ],
    laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 2 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 1 }],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

function staffed(definition: StageDefinition = stage()): GameState {
  return accepted(setWorkerTarget(play(definition), 'workshop-1', 1));
}

function ordered(state: GameState, kind = 'test-build', x = 4, y = 6): GameState {
  return accepted(placeFacility(state, { kind, anchor: { x, y }, rotation: 0 }));
}

describe('demolition', () => {
  it('walks a builder to the building and leaves its materials on that cell', () => {
    const state = staffed(
      stage({
        initialFacilities: [
          { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
          { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
          { id: 'house-1', kind: 'test-build', anchor: { x: 6, y: 6 }, rotation: 0 },
        ],
        constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 2 }],
      }),
    );
    const before = totalQuantity(state, 'wood');
    let current: GameState = {
      ...state,
      constructionProgress: {
        ...state.constructionProgress,
        demolitions: [
          {
            id: 'demolish:facility:house-1',
            targetType: 'facility',
            targetId: 'house-1',
            x: 6,
            y: 6,
            residentId: null,
          },
        ],
      },
    };
    const seen = new Set<string>();

    for (
      let step = 0;
      step < 40 && current.construction.facilities.some((facility) => facility.id === 'house-1');
      step += 1
    ) {
      const resident = current.residents[0];
      if (resident) seen.add(`${resident.cell.x},${resident.cell.y}`);
      current = tick(current, 1000);
    }

    expect(current.construction.facilities.some((facility) => facility.id === 'house-1')).toBe(
      false,
    );
    expect(current.economy.recoveries).toEqual([
      expect.objectContaining({ resourceId: 'wood', quantity: 2, x: 6, y: 6 }),
    ]);
    expect(totalQuantity(current, 'wood')).toBe(before + 2);
    expect(seen.size).toBeGreaterThan(1);
  });

  it('drops only the materials already at an unfinished site', () => {
    const placed = ordered(
      staffed(
        stage({
          constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 2 }],
        }),
      ),
    );
    const order = placed.construction.orders[0]!;
    let current: GameState = {
      ...placed,
      constructionProgress: {
        ...placed.constructionProgress,
        siteStock: [{ orderId: order.id, resourceId: 'wood', quantity: 1 }],
        demolitions: [
          {
            id: 'demolish:order:' + order.id,
            targetType: 'order',
            targetId: order.id,
            x: order.anchor.x,
            y: order.anchor.y,
            residentId: null,
          },
        ],
      },
    };

    for (
      let step = 0;
      step < 40 && current.construction.orders.some((item) => item.id === order.id);
      step += 1
    ) {
      current = tick(current, 1000);
    }

    expect(current.construction.orders).toEqual([]);
    expect(current.economy.recoveries).toEqual([
      expect.objectContaining({
        resourceId: 'wood',
        quantity: 1,
        x: order.anchor.x,
        y: order.anchor.y,
      }),
    ]);
    expect(totalQuantity(current, 'wood')).toBe(totalQuantity(placed, 'wood') + 1);
  });
});

describe('construction placement and priority', () => {
  it('registers an order with no materials and still rejects a blocked cell', () => {
    const empty = staffed(
      stage({
        initialStorage: [],
      }),
    );
    const placed = ordered(empty);
    expect(placed.construction.orders).toHaveLength(1);
    expect(placed.construction.facilities.some((facility) => facility.kind === 'test-build')).toBe(
      false,
    );
    expect(queryConstructionOrders(placed)[0]?.status).toBe('short');

    const blocked = placeFacility(empty, {
      kind: 'test-build',
      anchor: { x: 0, y: 0 },
      rotation: 0,
    });
    expect(blocked.ok).toBe(false);
    if (blocked.ok) {
      return;
    }
    expect(blocked.reason).toBe('occupied');
    expect(blocked.state).toBe(empty);

    const water = placeFacility(staffed(stage({ world: world([{ x: 2, y: 2 }]) })), {
      kind: 'test-build',
      anchor: { x: 2, y: 2 },
      rotation: 0,
    });
    expect(water.ok).toBe(false);
    if (!water.ok) {
      expect(water.reason).not.toBe('occupied');
    }
  });

  it('keeps a short order and selects the next one that fits available supply', () => {
    const state = ordered(
      ordered(
        staffed(
          stage({
            initialStorage: [
              {
                facilityId: 'storage-1',
                slotId: 'storage-1:slot-1',
                resourceId: 'wood',
                quantity: 1,
              },
            ],
            constructionCatalog: [
              { facilityKind: 'test-build', resourceId: 'wood', quantity: 2 },
              { facilityKind: 'test-small', resourceId: 'wood', quantity: 1 },
            ],
          }),
        ),
        'test-build',
        2,
        6,
      ),
      'test-small',
      3,
      6,
    );
    const views = queryConstructionOrders(state);
    expect(views.map((view) => view.kind)).toEqual(['test-build', 'test-small']);
    expect(views[0]?.status).toBe('short');
    expect(views[1]?.status).toBe('selected');
    expect(activeOrder(state)?.kind).toBe('test-small');
    expect(state.construction.orders.map((order) => order.sequence)).toEqual([1, 2]);
  });

  it('does not ask for supply already committed to the same order', () => {
    const placed = ordered(
      staffed(
        stage({
          constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 2 }],
        }),
      ),
    );
    const orderId = placed.construction.orders[0]?.id ?? '';
    const partial = {
      ...placed,
      constructionProgress: {
        ...placed.constructionProgress,
        siteStock: [{ orderId, resourceId: 'wood', quantity: 1 }],
        carries: [{ residentId: 'resident-1', orderId, resourceId: 'wood', quantity: 1 }],
      },
    };
    expect(unmetQuantity(partial, orderId, 'wood')).toBe(0);
    expect(queryConstructionOrders(partial)[0]?.status).not.toBe('short');
    expect(availableForNewSupply(partial, 'wood')).toBe(storedQuantity(partial, 'wood'));
    expect(totalQuantity(partial, 'wood')).toBe(storedQuantity(partial, 'wood') + 2);
  });
});

describe('construction haul and completion', () => {
  it('carries stored wood onto the site without changing the total, then consumes it on completion', () => {
    const placed = ordered(staffed());
    const workshop = placed.construction.facilities.find(
      (facility) => facility.id === 'workshop-1',
    );
    const picked = until(
      placed,
      (s) =>
        s.constructionProgress.carries.length ===
        placed.labor.facilities[0]!.generalAssignedIds.length,
    );
    expect(picked.constructionProgress.carries).toEqual([
      {
        residentId: 'resident-1',
        orderId: placed.construction.orders[0]?.id,
        resourceId: 'wood',
        quantity: 1,
      },
    ]);
    expect(totalQuantity(picked, 'wood')).toBe(4);
    expect(availableForNewSupply(picked, 'wood')).toBe(3);
    expect(unmetQuantity(picked, placed.construction.orders[0]?.id ?? '', 'wood')).toBe(0);

    const delivered = until(picked, (s) => s.constructionProgress.siteStock.length > 0);
    expect(delivered.constructionProgress.carries).toEqual([]);
    expect(delivered.constructionProgress.siteStock).toEqual([
      { orderId: placed.construction.orders[0]?.id, resourceId: 'wood', quantity: 1 },
    ]);
    expect(totalQuantity(delivered, 'wood')).toBe(4);
    expect(availableForNewSupply(delivered, 'wood')).toBe(3);
    expect(
      storeResource(delivered, {
        facilityId: placed.construction.orders[0]?.id ?? '',
        slotId: 'missing',
        resourceId: 'wood',
        quantity: 1,
      }).ok,
    ).toBe(false);

    const storedBeforeFinish = delivered.economy.storage[0];
    const finished = tick(delivered, 42);
    const built = finished.construction.facilities.find(
      (facility) => facility.kind === 'test-build',
    );
    expect(built?.id).toBe(placed.construction.orders[0]?.id);
    expect(built?.cells).toEqual(placed.construction.orders[0]?.cells);
    expect(finished.construction.orders).toEqual([]);
    expect(totalQuantity(finished, 'wood')).toBe(3);
    expect(finished.constructionProgress.siteStock).toEqual([]);
    expect(finished.construction.facilities.find((facility) => facility.id === 'workshop-1')).toBe(
      workshop,
    );
    expect(finished.economy.storage[0]).toBe(storedBeforeFinish);
    expect(queryFacilityLabor(finished, 'workshop-1')?.generalAssignedIds).toEqual(['resident-1']);
  });

  it('lets two builders split one order and refuses a third unit', () => {
    const definition = stage({
      residents: [
        { id: 'resident-2', x: 5, y: 2 },
        { id: 'resident-1', x: 4, y: 3 },
      ],
      initialLaborEligibility: [
        { residentId: 'resident-1', eligible: true },
        { residentId: 'resident-2', eligible: true },
      ],
      constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 2 }],
    });
    const placed = ordered(accepted(setWorkerTarget(play(definition), 'workshop-1', 2)));
    const picked = until(
      placed,
      (s) =>
        s.constructionProgress.carries.length ===
        placed.labor.facilities[0]!.generalAssignedIds.length,
    );
    expect(picked.constructionProgress.carries.map((carry) => carry.residentId).sort()).toEqual([
      'resident-1',
      'resident-2',
    ]);
    expect(storedQuantity(picked, 'wood')).toBe(2);
    expect(unmetQuantity(picked, placed.construction.orders[0]?.id ?? '', 'wood')).toBe(0);

    const contested = ordered(
      accepted(
        setWorkerTarget(
          play(
            stage({
              residents: [
                { id: 'resident-2', x: 5, y: 1 },
                { id: 'resident-1', x: 4, y: 1 },
              ],
              initialLaborEligibility: [
                { residentId: 'resident-1', eligible: true },
                { residentId: 'resident-2', eligible: true },
              ],
              initialStorage: [
                {
                  facilityId: 'storage-1',
                  slotId: 'storage-1:slot-1',
                  resourceId: 'wood',
                  quantity: 1,
                },
              ],
            }),
          ),
          'workshop-1',
          2,
        ),
      ),
    );
    const once = tick(contested, 1);
    expect(once.constructionProgress.carries).toEqual([
      {
        residentId: 'resident-1',
        orderId: contested.construction.orders[0]?.id,
        resourceId: 'wood',
        quantity: 1,
      },
    ]);
  });

  it('activates storage only after the storage order is completed', () => {
    const placed = ordered(
      staffed(
        stage({
          constructionCatalog: [{ facilityKind: 'storage', resourceId: 'wood', quantity: 1 }],
        }),
      ),
      'storage',
      7,
      7,
    );
    const orderId = placed.construction.orders[0]?.id ?? '';
    expect(
      storeResource(placed, {
        facilityId: orderId,
        slotId: `${orderId}:slot-1`,
        resourceId: 'wood',
        quantity: 1,
      }).ok,
    ).toBe(false);
    const delivered = tick(tick(tick(placed, 1), 20_000), 20_000);
    const held = delivered.economy.storage.find((facility) => facility.facilityId === 'storage-1');
    const finished = tick(delivered, 42);
    const built = finished.construction.facilities.find((facility) => facility.id === orderId);
    expect(built?.kind).toBe('storage');
    expect(built?.cells).toEqual(placed.construction.orders[0]?.cells);
    expect(finished.economy.storage.some((facility) => facility.facilityId === orderId)).toBe(true);
    expect(finished.economy.storage.find((facility) => facility.facilityId === 'storage-1')).toBe(
      held,
    );
  });

  it('cancels a haul before pickup and still delivers a load already taken', () => {
    const walking = ordered(staffed(stage({ residents: [{ id: 'resident-1', x: 1, y: 1 }] })));
    const started = tick(walking, 1);
    expect(started.constructionProgress.tasks[0]?.phase).toBe('to-storage');
    expect(started.constructionProgress.carries).toEqual([]);
    const released = tick(accepted(setWorkerTarget(started, 'workshop-1', 0)), 5_000);
    // FL-REQ-WORK-UNIT v0.2 I1. Clearing the seat does not cancel the open haul.
    expect(queryFacilityLabor(released, 'workshop-1')?.generalAssignedIds).toEqual([]);
    expect(totalQuantity(released, 'wood')).toBe(4);

    const carrying = until(ordered(staffed()), (s) => s.constructionProgress.carries.length > 0);
    const unstaffed = accepted(setWorkerTarget(carrying, 'workshop-1', 0));
    const delivered = tick(unstaffed, 20_000);
    expect(delivered.constructionProgress.siteStock).toHaveLength(1);
    expect(delivered.constructionProgress.carries).toEqual([]);
    expect(delivered.constructionProgress.work).toEqual([]);
  });

  it('builds with an assigned resident and ignores an unassigned one', () => {
    const definition = stage({
      residents: [
        { id: 'hero-1', x: 4, y: 3 },
        { id: 'resident-1', x: 1, y: 1 },
      ],
      initialLaborEligibility: [{ residentId: 'hero-1', eligible: true }],
    });
    const idle = ordered(play(definition));
    expect(tick(idle, 1).constructionProgress.tasks).toEqual([]);
    const assigned = ordered(accepted(setWorkerTarget(play(definition), 'workshop-1', 1)));
    const picked = until(assigned, (s) => s.constructionProgress.carries.length > 0);
    expect(picked.constructionProgress.carries[0]?.residentId).toBe('hero-1');
    expect(queryFacilityLabor(picked, 'workshop-1')?.generalAssignedIds).toEqual(['hero-1']);
  });

  it('holds the build timer while paused and follows game time at a new speed', () => {
    const delivered = until(ordered(staffed()), (s) => s.constructionProgress.work.length > 0);
    expect(delivered.constructionProgress.work[0]?.remainingUnits).toBeGreaterThan(0n);
    const duration = delivered.constructionProgress.work[0]?.remainingUnits;
    const held = tick(accepted(pause(delivered)), 10_000);
    expect(held.constructionProgress.work[0]?.remainingUnits).toBe(duration);

    const slow = tick(delivered, 20);
    const fast = tick(accepted(setSpeed(delivered, 2)), 10);
    expect(fast.constructionProgress.work[0]?.remainingUnits).toBe(
      slow.constructionProgress.work[0]?.remainingUnits,
    );
  });

  it('does not start a construction haul while the resident is already gathering', () => {
    const definition = stage({
      initialFacilities: [
        { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 8, y: 2 }, rotation: 0 },
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 8, y: 8 }, rotation: 0 },
      ],
      facilityCatalog: [
        { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      ],
      laborCatalog: [
        { facilityKind: 'builders-workshop', maxWorkers: 1 },
        { facilityKind: 'test-gather', maxWorkers: 1 },
      ],
      gatheringCatalog: [
        { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
      ],
      initialSources: [
        { id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 2 },
      ],
    });
    const gathering = ordered(accepted(setWorkerTarget(play(definition), 'gather-1', 1)));
    const carrying = tick(tick(gathering, 1), 42);
    expect(carrying.logistics.carries).toHaveLength(1);
    expect(carrying.constructionProgress.carries).toEqual([]);
    expect(carrying.constructionProgress.tasks).toEqual([]);
  });

  it('does not build orders on the MVP stage', () => {
    const state = accepted(
      placeFacility(play(MVP_STAGE), {
        kind: 'simple-facility',
        anchor: { x: 6, y: 6 },
        rotation: 0,
      }),
    );
    const later = tick(state, 20_000);
    expect(later.construction.orders).toHaveLength(1);
    expect(
      later.construction.facilities.some((facility) => facility.kind === 'simple-facility'),
    ).toBe(false);
    expect(later.stage.constructionCatalog).toEqual([]);
  });
});
