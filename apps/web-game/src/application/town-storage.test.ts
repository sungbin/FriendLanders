import { buildingStock } from '../presentation/stock/building-stock';
import { expect, it } from 'vitest';
import {
  consumeStored,
  createPlay,
  inboundCapacity,
  MVP_STAGE,
  releaseInboundStorageReservation,
  reserveInboundStorage,
  sharedAvailableVolume,
  storageCapacityVolume,
  storeResource,
  storedQuantity,
} from 'game-core';

import { townStage } from './town';

function townPlay() {
  return createPlay(townStage(MVP_STAGE, false), { playId: 'town-storage' });
}

it('gives the town warehouse one shared capacity of 240', () => {
  const stage = townStage(MVP_STAGE, false);
  expect(stage.storageCatalog[0]).toMatchObject({
    facilityKind: 'storage',
    slotCount: 7,
    sharedCapacityVolume: 240,
  });
  expect(MVP_STAGE.storageCatalog[0]?.sharedCapacityVolume).toBeUndefined();
  expect(MVP_STAGE.storageCatalog[0]?.slotCount).toBe(3);

  const play = townPlay();
  expect(storageCapacityVolume(play, 'storage-1')).toBe(240);
  expect(play.economy.storage[0]?.slots).toHaveLength(7);
  expect(storedQuantity(play, 'wood')).toBe(24);
  expect(storedQuantity(play, 'stone')).toBe(16);
  expect(storedQuantity(play, 'wheat')).toBe(8);
  expect(sharedAvailableVolume(play, 'storage-1')).toBe(192);
});

it('accepts 240 wood in the town warehouse and rejects 241', () => {
  let state = townPlay();
  for (const slot of state.economy.storage[0]!.slots) {
    if (slot.resourceId !== null && slot.quantity > 0) {
      const cleared = consumeStored(state, {
        facilityId: 'storage-1',
        slotId: slot.id,
        resourceId: slot.resourceId,
        quantity: slot.quantity,
      });
      if (!cleared.ok) throw new Error(cleared.reason);
      state = cleared.state;
    }
  }

  const full = storeResource(state, {
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-1',
    resourceId: 'wood',
    quantity: 240,
  });
  expect(full.ok).toBe(true);
  if (!full.ok) throw new Error(full.reason);
  expect(storedQuantity(full.state, 'wood')).toBe(240);
  expect(
    inboundCapacity(full.state, 'storage-1', 'storage-1:slot-2')?.availableIncomingVolume,
  ).toBe(0);

  const overflow = storeResource(full.state, {
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-1',
    resourceId: 'wood',
    quantity: 1,
  });
  expect(overflow.ok).toBe(false);

  const tooMany = storeResource(state, {
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-1',
    resourceId: 'wood',
    quantity: 241,
  });
  expect(tooMany.ok).toBe(false);
});

it('stores mixed town goods and holds the last shared unit once', () => {
  let state = townPlay();
  const carrot = storeResource(state, {
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-5',
    resourceId: 'carrot',
    quantity: 5,
  });
  expect(carrot.ok).toBe(true);
  if (!carrot.ok) throw new Error(carrot.reason);
  state = carrot.state;
  expect(storedQuantity(state, 'carrot')).toBe(5);
  expect(storedQuantity(state, 'wheat')).toBe(8);

  const nearly = storeResource(state, {
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-1',
    resourceId: 'wood',
    quantity: 240 - 24 - 16 - 8 - 5 - 1,
  });
  expect(nearly.ok).toBe(true);
  if (!nearly.ok) throw new Error(nearly.reason);
  expect(sharedAvailableVolume(nearly.state, 'storage-1')).toBe(1);

  const first = reserveInboundStorage(nearly.state, {
    haulTaskId: 'town-a',
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-6',
    resourceId: 'apple',
    quantity: 1,
  });
  expect(first.ok).toBe(true);
  if (!first.ok) throw new Error(first.reason);

  const second = reserveInboundStorage(first.state, {
    haulTaskId: 'town-b',
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-4',
    resourceId: 'wheat',
    quantity: 1,
  });
  expect(second.ok).toBe(false);

  const released = releaseInboundStorageReservation(first.state, 'inbound-town-a');
  expect(released.ok).toBe(true);
  if (!released.ok) throw new Error(released.reason);
  expect(sharedAvailableVolume(released.state, 'storage-1')).toBe(1);
});

it('uses a per-stage override once across shared stock and reservations', () => {
  const stage = townStage(
    {
      ...MVP_STAGE,
      storageCatalog: MVP_STAGE.storageCatalog.map((s) => ({ ...s, sharedCapacityVolume: 301 })),
    },
    false,
  );
  const state = createPlay(stage, { playId: 'variable-capacity' });
  const stock = buildingStock(state, 'storage-1')!;
  expect(stock.capacityVolume).toBe(301);
  expect(stock.usedVolume).toBe(48);
  expect(stock.sharedFreeVolume).toBe(253);
  expect(stock.lines.every((l) => l.capacity === null)).toBe(true);
  const added = storeResource(state, {
    facilityId: 'storage-1',
    slotId: 'storage-1:slot-1',
    resourceId: 'wood',
    quantity: 253,
  });
  if (!added.ok) throw Error(added.reason);
  expect(buildingStock(added.state, 'storage-1')).toMatchObject({
    usedVolume: 301,
    capacityVolume: 301,
    sharedFreeVolume: 0,
  });
});
