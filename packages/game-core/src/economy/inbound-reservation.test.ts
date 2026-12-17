import { describe, expect, it } from 'vitest';

import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import {
  commitInboundStorage,
  consumeStored,
  inboundCapacity,
  releaseInboundStorageReservation,
  reserveInboundStorage,
  storeResource,
} from './commands';
import { availableForNewSupply, storedQuantity, totalQuantity } from './query';

function ground(): WorldDefinition {
  return {
    width: 8,
    height: 8,
    cellSize: 1,
    terrain: Array.from({ length: 64 }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function stage(): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'inbound-fixture',
    world: ground(),
    facilityCatalog: [{ kind: 'test-storage', width: 1, depth: 1, rotationAllowed: false }],
    initialFacilities: [
      { id: 'store-1', kind: 'test-storage', anchor: { x: 0, y: 0 }, rotation: 0 },
    ],
    residents: [],
    cityId: 'fixture-city',
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'food', unitVolume: 2 },
    ],
    storageCatalog: [
      {
        facilityKind: 'test-storage',
        slotCount: 2,
        slotCapacityVolume: 4,
        allowedResourceIds: ['wood', 'food'],
      },
    ],
    initialStorage: [],
  };
}

function play(): GameState {
  return createPlay(stage(), { playId: 'play-1' });
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function reserve(
  state: GameState,
  haulTaskId: string,
  resourceId: string,
  quantity: number,
  slotId = 'store-1:slot-1',
) {
  return reserveInboundStorage(state, {
    haulTaskId,
    facilityId: 'store-1',
    slotId,
    resourceId,
    quantity,
  });
}

describe('inbound storage reservation', () => {
  it('reserves space without changing stored or total quantity', () => {
    const start = play();
    const held = accepted(reserve(start, 'haul-1', 'wood', 2));
    expect(storedQuantity(held, 'wood')).toBe(0);
    expect(totalQuantity(held, 'wood')).toBe(0);
    expect(availableForNewSupply(held, 'wood')).toBe(0);
    expect(held.economy.storage[0]?.slots[0]).toMatchObject({
      resourceId: 'wood',
      quantity: 0,
    });
    expect(inboundCapacity(held, 'store-1', 'store-1:slot-1')).toEqual({
      storedVolume: 0,
      reservedIncomingVolume: 2,
      availableIncomingVolume: 2,
    });
  });

  it('counts stored volume before accepting another reservation', () => {
    const stored = accepted(
      storeResource(play(), {
        facilityId: 'store-1',
        slotId: 'store-1:slot-1',
        resourceId: 'wood',
        quantity: 3,
      }),
    );
    const tooMuch = reserve(stored, 'haul-1', 'wood', 2);
    expect(tooMuch.ok).toBe(false);
    if (!tooMuch.ok) {
      expect(tooMuch.state).toBe(stored);
    }

    const fitted = accepted(reserve(stored, 'haul-1', 'wood', 1));
    expect(inboundCapacity(fitted, 'store-1', 'store-1:slot-1')).toEqual({
      storedVolume: 3,
      reservedIncomingVolume: 1,
      availableIncomingVolume: 0,
    });
  });

  it('rejects a reservation that does not fit', () => {
    const start = play();
    const rejected = reserve(start, 'haul-1', 'wood', 5);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.reason).toBe('capacity-exceeded');
      expect(rejected.state).toBe(start);
    }
  });

  it('lets two hauls of the same resource share the remaining volume', () => {
    const first = accepted(reserve(play(), 'haul-1', 'wood', 2));
    const second = accepted(reserve(first, 'haul-2', 'wood', 2));
    expect(second.economy.inboundReservations).toHaveLength(2);
    expect(inboundCapacity(second, 'store-1', 'store-1:slot-1')?.availableIncomingVolume).toBe(0);
    expect(storedQuantity(second, 'wood')).toBe(0);
  });

  it('rejects a different resource on a slot that is stored or reserved', () => {
    const stored = accepted(
      storeResource(play(), {
        facilityId: 'store-1',
        slotId: 'store-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    const mixedStore = reserve(stored, 'haul-1', 'food', 1);
    expect(mixedStore.ok).toBe(false);
    if (!mixedStore.ok) {
      expect(mixedStore.state).toBe(stored);
    }

    const held = accepted(reserve(play(), 'haul-1', 'wood', 1));
    const mixedHold = reserve(held, 'haul-2', 'food', 1);
    expect(mixedHold.ok).toBe(false);
    if (!mixedHold.ok) {
      expect(mixedHold.reason).toBe('mixed-resource');
      expect(mixedHold.state).toBe(held);
    }
  });

  it('keeps the resource kind while a reservation remains on an empty slot', () => {
    const held = accepted(reserve(play(), 'haul-1', 'wood', 1));
    const released = accepted(
      releaseInboundStorageReservation(
        held,
        held.economy.inboundReservations[0]?.reservationId ?? '',
      ),
    );
    expect(released.economy.storage[0]?.slots[0]?.resourceId).toBeNull();
    expect(released.economy.inboundReservations).toEqual([]);
    const reused = accepted(reserve(released, 'haul-9', 'food', 1));
    expect(reused.economy.storage[0]?.slots[0]).toMatchObject({
      resourceId: 'food',
      quantity: 0,
    });

    const both = accepted(
      reserve(accepted(reserve(play(), 'haul-1', 'wood', 1)), 'haul-2', 'wood', 1),
    );
    const one = accepted(
      releaseInboundStorageReservation(
        both,
        both.economy.inboundReservations[0]?.reservationId ?? '',
      ),
    );
    expect(one.economy.storage[0]?.slots[0]).toMatchObject({ resourceId: 'wood', quantity: 0 });
    expect(one.economy.inboundReservations).toHaveLength(1);
  });

  it('stores and releases the hold together, and a second commit does not add quantity', () => {
    const held = accepted(reserve(play(), 'haul-1', 'wood', 2));
    const reservation = held.economy.inboundReservations[0];
    if (reservation === undefined) {
      throw new Error('missing reservation');
    }

    const committed = accepted(
      commitInboundStorage(held, {
        reservationId: reservation.reservationId,
        haulTaskId: 'haul-1',
        quantity: 2,
      }),
    );
    expect(storedQuantity(committed, 'wood')).toBe(2);
    expect(totalQuantity(committed, 'wood')).toBe(2);
    expect(committed.economy.inboundReservations).toEqual([]);
    expect(inboundCapacity(committed, 'store-1', 'store-1:slot-1')?.reservedIncomingVolume).toBe(0);

    const again = commitInboundStorage(committed, {
      reservationId: reservation.reservationId,
      haulTaskId: 'haul-1',
      quantity: 2,
    });
    expect(again.ok).toBe(false);
    if (!again.ok) {
      expect(again.state).toBe(committed);
    }
    expect(storedQuantity(committed, 'wood')).toBe(2);
  });

  it('does not let a plain store use reserved volume', () => {
    const held = accepted(reserve(play(), 'haul-1', 'wood', 3));
    const blocked = storeResource(held, {
      facilityId: 'store-1',
      slotId: 'store-1:slot-1',
      resourceId: 'wood',
      quantity: 2,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.state).toBe(held);
    }

    const fitted = accepted(
      storeResource(held, {
        facilityId: 'store-1',
        slotId: 'store-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    expect(fitted.economy.storage[0]?.slots[0]?.quantity).toBe(1);
    expect(fitted.economy.inboundReservations).toHaveLength(1);
    expect(inboundCapacity(fitted, 'store-1', 'store-1:slot-1')?.availableIncomingVolume).toBe(0);
  });

  it('releases only the named hold', () => {
    const both = accepted(
      reserve(accepted(reserve(play(), 'haul-1', 'wood', 1)), 'haul-2', 'wood', 1),
    );
    const first = both.economy.inboundReservations[0];
    const second = both.economy.inboundReservations[1];
    if (first === undefined || second === undefined) {
      throw new Error('missing reservation');
    }

    const released = accepted(releaseInboundStorageReservation(both, first.reservationId));
    expect(released.economy.inboundReservations).toEqual([second]);
    const missing = releaseInboundStorageReservation(released, first.reservationId);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.state).toBe(released);
    }
  });

  it('keeps the slot kind when stored goods are consumed under a remaining hold', () => {
    const stored = accepted(
      storeResource(play(), {
        facilityId: 'store-1',
        slotId: 'store-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    const held = accepted(reserve(stored, 'haul-1', 'wood', 1));
    const emptied = accepted(
      consumeStored(held, {
        facilityId: 'store-1',
        slotId: 'store-1:slot-1',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    expect(emptied.economy.storage[0]?.slots[0]).toMatchObject({ resourceId: 'wood', quantity: 0 });
    expect(availableForNewSupply(emptied, 'wood')).toBe(0);
    expect(totalQuantity(emptied, 'wood')).toBe(0);
  });

  it('rejects a commit whose quantity or haul does not match the hold', () => {
    const held = accepted(reserve(play(), 'haul-1', 'wood', 2));
    const reservation = held.economy.inboundReservations[0];
    if (reservation === undefined) {
      throw new Error('missing reservation');
    }

    const wrongQuantity = commitInboundStorage(held, {
      reservationId: reservation.reservationId,
      haulTaskId: 'haul-1',
      quantity: 1,
    });
    const wrongHaul = commitInboundStorage(held, {
      reservationId: reservation.reservationId,
      haulTaskId: 'haul-2',
      quantity: 2,
    });
    const unknown = commitInboundStorage(held, {
      reservationId: 'missing',
      haulTaskId: 'haul-1',
      quantity: 2,
    });
    expect(wrongQuantity.ok).toBe(false);
    expect(wrongHaul.ok).toBe(false);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.reason).toBe('unknown-reservation');
      expect(unknown.state).toBe(held);
    }
    if (!wrongQuantity.ok) {
      expect(wrongQuantity.state).toBe(held);
    }
    expect(storedQuantity(held, 'wood')).toBe(0);
    expect(held.economy.inboundReservations).toHaveLength(1);
  });
});
