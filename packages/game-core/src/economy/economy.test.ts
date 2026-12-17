import { describe, expect, it } from 'vitest';

import { placeFacility } from '../construction/commands';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { consumeStored, storeResource } from './commands';
import { availableForNewSupply, storedQuantity, totalQuantity } from './query';
import type { StockChange } from './types';

function ground(width: number, height: number): WorldDefinition {
  return {
    width,
    height,
    cellSize: 1,
    terrain: Array.from({ length: width * height }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function storageStage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'economy-fixture',
    world: ground(8, 8),
    facilityCatalog: [
      { kind: 'builders-workshop', width: 2, depth: 2, rotationAllowed: true },
      { kind: 'test-storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'store-1', kind: 'test-storage', anchor: { x: 0, y: 0 }, rotation: 0 },
    ],
    residents: [],
    cityId: 'fixture-city',
    resourceCatalog: [
      { id: 'test-resource-a', unitVolume: 1 },
      { id: 'test-resource-b', unitVolume: 2 },
    ],
    storageCatalog: [
      {
        facilityKind: 'test-storage',
        slotCount: 2,
        slotCapacityVolume: 10,
        allowedResourceIds: ['test-resource-a', 'test-resource-b'],
      },
    ],
    initialStorage: [],
    ...overrides,
  };
}

function play(definition: StageDefinition = storageStage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function change(
  slotId: string,
  resourceId: string,
  quantity: number,
  facilityId = 'store-1',
): StockChange {
  return { facilityId, slotId, resourceId, quantity };
}

function accepted(result: CommandResult): GameState {
  expect(result.ok).toBe(true);

  if (!result.ok) {
    throw new Error('Expected the stock command to succeed.');
  }

  return result.state;
}

function rejected(result: CommandResult, reason: string, state: GameState): void {
  expect(result.ok).toBe(false);

  if (result.ok) {
    throw new Error('Expected the stock command to fail.');
  }

  expect(result.reason).toBe(reason);
  expect(result.state).toBe(state);
}

describe('resource and storage foundation', () => {
  it('starts the MVP city from the provisional resource content', () => {
    const state = createPlay(MVP_STAGE, { playId: 'mvp' });

    expect(state.economy.cityId).toBe('mvp-city');
    expect(state.economy.reservations).toEqual([]);
    expect(totalQuantity(state, 'wood')).toBe(24);
    expect(totalQuantity(state, 'missing')).toBe(0);
  });

  it('gives finished storage facilities deterministic empty slots', () => {
    const state = play();
    const facility = state.economy.storage[0];

    expect(facility?.facilityId).toBe('store-1');
    expect(facility?.slots.map((slot) => slot.id)).toEqual(['store-1:slot-1', 'store-1:slot-2']);
    expect(facility?.slots.every((slot) => slot.resourceId === null && slot.quantity === 0)).toBe(
      true,
    );
  });

  it('keeps two plays and their stage catalogs independent', () => {
    const resources = [
      { id: 'test-resource-a', unitVolume: 1 },
      { id: 'test-resource-b', unitVolume: 2 },
    ];
    const allowed = ['test-resource-a', 'test-resource-b'];
    const initial = [
      {
        facilityId: 'store-1',
        slotId: 'store-1:slot-1',
        resourceId: 'test-resource-a',
        quantity: 2,
      },
    ];
    const source = storageStage({
      resourceCatalog: resources,
      storageCatalog: [
        {
          facilityKind: 'test-storage',
          slotCount: 2,
          slotCapacityVolume: 10,
          allowedResourceIds: allowed,
        },
      ],
      initialStorage: initial,
    });
    const first = createPlay(source, { playId: 'a' });
    const second = createPlay(source, { playId: 'b' });

    expect(first.stage.resourceCatalog).not.toBe(second.stage.resourceCatalog);
    expect(first.stage.storageCatalog[0]?.allowedResourceIds).not.toBe(
      second.stage.storageCatalog[0]?.allowedResourceIds,
    );
    expect(first.stage.initialStorage[0]).not.toBe(second.stage.initialStorage[0]);
    expect(first.economy).not.toBe(second.economy);

    const resource = resources[0];

    if (resource === undefined) {
      throw new Error('Missing fixture resource.');
    }

    resource.unitVolume = 9;
    allowed.push('test-resource-c');
    const stock = initial[0];

    if (stock === undefined) {
      throw new Error('Missing fixture stock.');
    }

    stock.quantity = 99;

    expect(first.stage.resourceCatalog[0]?.unitVolume).toBe(1);
    expect(first.stage.storageCatalog[0]?.allowedResourceIds).toEqual([
      'test-resource-a',
      'test-resource-b',
    ]);
    expect(first.stage.initialStorage[0]?.quantity).toBe(2);
    expect(storedQuantity(first, 'test-resource-a')).toBe(2);
    expect(storedQuantity(second, 'test-resource-a')).toBe(2);
  });

  it('stores and consumes one slot without counting that quantity twice', () => {
    const start = play();
    const stored = accepted(storeResource(start, change('store-1:slot-1', 'test-resource-a', 4)));
    const added = accepted(storeResource(stored, change('store-1:slot-1', 'test-resource-a', 1)));

    expect(storedQuantity(added, 'test-resource-a')).toBe(5);
    expect(totalQuantity(added, 'test-resource-a')).toBe(5);
    expect(added.economy.storage[0]?.slots[0]?.quantity).toBe(5);
    expect(added.economy.storage[0]?.slots[1]?.quantity).toBe(0);

    const consumed = accepted(consumeStored(added, change('store-1:slot-1', 'test-resource-a', 2)));

    expect(storedQuantity(consumed, 'test-resource-a')).toBe(3);
    expect(totalQuantity(consumed, 'test-resource-a')).toBe(3);
  });

  it('sums each slot of each storage facility once', () => {
    const start = play(
      storageStage({
        initialFacilities: [
          { id: 'store-1', kind: 'test-storage', anchor: { x: 0, y: 0 }, rotation: 0 },
          { id: 'store-2', kind: 'test-storage', anchor: { x: 2, y: 0 }, rotation: 0 },
        ],
      }),
    );
    const first = accepted(storeResource(start, change('store-1:slot-1', 'test-resource-a', 4)));
    const second = accepted(storeResource(first, change('store-1:slot-2', 'test-resource-a', 6)));
    const third = accepted(
      storeResource(second, change('store-2:slot-1', 'test-resource-a', 3, 'store-2')),
    );

    expect(storedQuantity(third, 'test-resource-a')).toBe(13);
    expect(totalQuantity(third, 'test-resource-a')).toBe(13);
    expect(third.economy.storage.map((facility) => facility.facilityId)).toEqual([
      'store-1',
      'store-2',
    ]);
  });

  it('uses the same unit volume for every deposit of one resource', () => {
    const start = play();
    const first = accepted(storeResource(start, change('store-1:slot-1', 'test-resource-b', 2)));
    const second = accepted(storeResource(first, change('store-1:slot-1', 'test-resource-b', 3)));

    expect(second.economy.storage[0]?.slots[0]?.quantity).toBe(5);
    rejected(
      storeResource(second, change('store-1:slot-1', 'test-resource-b', 1)),
      'capacity-exceeded',
      second,
    );
  });

  it('rejects an unknown resource, a mixed slot, and a deposit past the slot capacity', () => {
    const start = play();

    rejected(
      storeResource(start, change('store-1:slot-1', 'missing', 1)),
      'unknown-resource',
      start,
    );

    const stored = accepted(storeResource(start, change('store-1:slot-1', 'test-resource-a', 1)));
    rejected(
      storeResource(stored, change('store-1:slot-1', 'test-resource-b', 1)),
      'mixed-resource',
      stored,
    );
    rejected(
      storeResource(start, change('store-1:slot-1', 'test-resource-b', 6)),
      'capacity-exceeded',
      start,
    );
  });

  it('rejects a quantity that is not a positive safe integer', () => {
    const start = play();

    rejected(
      storeResource(start, change('store-1:slot-1', 'test-resource-a', 0)),
      'invalid-quantity',
      start,
    );
    rejected(
      storeResource(start, change('store-1:slot-1', 'test-resource-a', 1.5)),
      'invalid-quantity',
      start,
    );
    rejected(
      consumeStored(start, change('store-1:slot-1', 'test-resource-a', -1)),
      'invalid-quantity',
      start,
    );
  });

  it('rejects a volume product that is not a safe integer', () => {
    const start = play(
      storageStage({
        resourceCatalog: [{ id: 'test-resource-a', unitVolume: Number.MAX_SAFE_INTEGER }],
        storageCatalog: [
          {
            facilityKind: 'test-storage',
            slotCount: 1,
            slotCapacityVolume: Number.MAX_SAFE_INTEGER,
            allowedResourceIds: ['test-resource-a'],
          },
        ],
      }),
    );

    rejected(
      storeResource(start, change('store-1:slot-1', 'test-resource-a', 2)),
      'invalid-quantity',
      start,
    );
    expect(storedQuantity(start, 'test-resource-a')).toBe(0);
  });

  it('rejects consumption beyond the slot and clears an empty slot for another resource', () => {
    const start = play();
    const stored = accepted(storeResource(start, change('store-1:slot-1', 'test-resource-a', 2)));

    rejected(
      consumeStored(stored, change('store-1:slot-1', 'test-resource-a', 3)),
      'insufficient-quantity',
      stored,
    );
    rejected(
      consumeStored(stored, change('store-1:slot-1', 'test-resource-b', 1)),
      'insufficient-quantity',
      stored,
    );

    const emptied = accepted(consumeStored(stored, change('store-1:slot-1', 'test-resource-a', 2)));

    expect(emptied.economy.storage[0]?.slots[0]).toMatchObject({
      resourceId: null,
      quantity: 0,
    });

    const rebound = accepted(
      storeResource(emptied, change('store-1:slot-1', 'test-resource-b', 1)),
    );

    expect(rebound.economy.storage[0]?.slots[0]?.resourceId).toBe('test-resource-b');
  });

  it('does not treat a construction order or a workshop as storage', () => {
    const start = play(
      storageStage({
        initialFacilities: [
          { id: 'store-1', kind: 'test-storage', anchor: { x: 0, y: 0 }, rotation: 0 },
          { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 2, y: 0 }, rotation: 0 },
        ],
      }),
    );
    const placed = accepted(
      placeFacility(start, { kind: 'test-storage', anchor: { x: 5, y: 0 }, rotation: 0 }),
    );

    expect(placed.economy.storage).toBe(start.economy.storage);
    expect(placed.construction.orders.map((order) => order.id)).toEqual(['order-1']);
    rejected(
      storeResource(placed, change('order-1:slot-1', 'test-resource-a', 1, 'order-1')),
      'not-storage',
      placed,
    );
    rejected(
      storeResource(start, change('workshop-1:slot-1', 'test-resource-a', 1, 'workshop-1')),
      'not-storage',
      start,
    );
    rejected(
      storeResource(start, change('store-1:slot-1', 'test-resource-a', 1, 'missing')),
      'unknown-facility',
      start,
    );
    rejected(
      storeResource(start, change('store-1:slot-9', 'test-resource-a', 1)),
      'unknown-slot',
      start,
    );
  });

  it('rejects a resource the storage definition does not allow', () => {
    const start = play(
      storageStage({
        resourceCatalog: [
          { id: 'test-resource-a', unitVolume: 1 },
          { id: 'test-resource-b', unitVolume: 2 },
          { id: 'test-resource-c', unitVolume: 1 },
        ],
      }),
    );

    rejected(
      storeResource(start, change('store-1:slot-1', 'test-resource-c', 1)),
      'resource-not-allowed',
      start,
    );
  });

  it('keeps stock unchanged when only time advances', () => {
    const stored = accepted(storeResource(play(), change('store-1:slot-1', 'test-resource-a', 4)));
    const moved = advance(stored, 60_000);

    expect(moved.ok).toBe(true);

    if (!moved.ok) {
      throw new Error('Expected time to advance.');
    }

    expect(moved.state.economy).toBe(stored.economy);
    expect(storedQuantity(moved.state, 'test-resource-a')).toBe(4);
    expect(stored.stage.resourceCatalog[0]).toEqual({ id: 'test-resource-a', unitVolume: 1 });
  });

  it('separates stored quantity from a directly supplied reservation record', () => {
    const stored = accepted(storeResource(play(), change('store-1:slot-1', 'test-resource-a', 10)));
    const reservation = { id: 'reservation-1', resourceId: 'test-resource-a', quantity: 4 };
    const reserved: GameState = {
      ...stored,
      economy: {
        ...stored.economy,
        reservations: [reservation],
      },
    };

    expect(storedQuantity(reserved, 'test-resource-a')).toBe(10);
    expect(totalQuantity(reserved, 'test-resource-a')).toBe(10);
    expect(availableForNewSupply(reserved, 'test-resource-a')).toBe(6);

    const consumed = accepted(
      consumeStored(reserved, change('store-1:slot-1', 'test-resource-a', 1)),
    );

    expect(consumed.economy.reservations).toEqual([reservation]);
    expect(consumed.economy.reservations[0]).toBe(reservation);
    expect(consumed.economy.storage[0]?.slots[0]?.quantity).toBe(9);
  });

  it('keeps one city play from changing another city play', () => {
    const first = play(storageStage({ cityId: 'city-a' }));
    const second = play(storageStage({ cityId: 'city-b' }));
    const stored = accepted(storeResource(first, change('store-1:slot-1', 'test-resource-a', 3)));

    expect(first.economy.cityId).toBe('city-a');
    expect(second.economy.cityId).toBe('city-b');
    expect(storedQuantity(stored, 'test-resource-a')).toBe(3);
    expect(storedQuantity(second, 'test-resource-a')).toBe(0);
  });

  it('rejects duplicate, unknown, and non-integer economy definitions', () => {
    expect(() =>
      play(
        storageStage({
          resourceCatalog: [
            { id: 'test-resource-a', unitVolume: 1 },
            { id: 'test-resource-a', unitVolume: 2 },
          ],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          storageCatalog: [
            {
              facilityKind: 'test-storage',
              slotCount: 1,
              slotCapacityVolume: 10,
              allowedResourceIds: ['test-resource-a'],
            },
            {
              facilityKind: 'test-storage',
              slotCount: 2,
              slotCapacityVolume: 4,
              allowedResourceIds: ['test-resource-b'],
            },
          ],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          storageCatalog: [
            {
              facilityKind: 'test-storage',
              slotCount: 1,
              slotCapacityVolume: 10,
              allowedResourceIds: ['missing'],
            },
          ],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          resourceCatalog: [{ id: 'test-resource-a', unitVolume: 0 }],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          resourceCatalog: [{ id: 'test-resource-a', unitVolume: 1.5 }],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          resourceCatalog: [{ id: 'test-resource-a', unitVolume: Number.MAX_SAFE_INTEGER + 1 }],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          storageCatalog: [
            {
              facilityKind: 'test-storage',
              slotCount: 0,
              slotCapacityVolume: 10,
              allowedResourceIds: ['test-resource-a'],
            },
          ],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          initialStorage: [
            {
              facilityId: 'store-1',
              slotId: 'store-1:slot-1',
              resourceId: 'missing',
              quantity: 1,
            },
          ],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          initialStorage: [
            {
              facilityId: 'store-1',
              slotId: 'store-1:slot-9',
              resourceId: 'test-resource-a',
              quantity: 1,
            },
          ],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          initialFacilities: [
            { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
          ],
          initialStorage: [
            {
              facilityId: 'workshop-1',
              slotId: 'workshop-1:slot-1',
              resourceId: 'test-resource-a',
              quantity: 1,
            },
          ],
        }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      play(
        storageStage({
          initialStorage: [
            {
              facilityId: 'store-1',
              slotId: 'store-1:slot-1',
              resourceId: 'test-resource-a',
              quantity: 100,
            },
          ],
        }),
      ),
    ).toThrow(RangeError);
  });
});
