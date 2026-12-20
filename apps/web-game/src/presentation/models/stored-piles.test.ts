import { NullEngine, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { createPlay, MVP_STAGE, totalQuantity } from 'game-core';

import { syncSlotPiles, type LivePile } from './stored-piles';

import { resourceHudEntries } from '../resource-hud';
import {
  hasResourceVisual,
  horizontalReach,
  INTERIOR_LIMIT,
  resourceVisual,
  slotStacks,
  unitPlacements,
  type ResourceVisual,
  type UnitPlacement,
} from '../resource-visual';

const mvpSlots = [
  { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 24 },
  { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'stone', quantity: 16 },
  { facilityId: 'storage-1', slotId: 'storage-1:slot-3', resourceId: 'food', quantity: 8 },
] as const;

const modelByResource = {
  wood: 'log',
  stone: 'rock',
  food: 'sack',
} as const;

describe('resource visual mapping', () => {
  it('gives every MVP resource an icon and a world model', () => {
    expect(MVP_STAGE.resourceCatalog.map((resource) => resource.id)).toEqual([
      'wood',
      'stone',
      'food',
    ]);

    for (const resource of MVP_STAGE.resourceCatalog) {
      expect(hasResourceVisual(resource.id)).toBe(true);
      const visual = resourceVisual(resource.id);
      expect(visual.hudIcon).toBe(resource.id);
      expect(visual.worldModelType).toBe(
        modelByResource[resource.id as keyof typeof modelByResource],
      );
      expect(visual.displayName.length).toBeGreaterThan(0);
    }
  });

  it('uses that same record for the HUD label', () => {
    expect(
      resourceHudEntries(
        mvpSlots.map((slot) => ({ id: slot.resourceId, quantity: slot.quantity })),
      ),
    ).toEqual(
      mvpSlots.map((slot) => ({
        id: slot.resourceId,
        label: resourceVisual(slot.resourceId).displayName,
        quantity: slot.quantity,
      })),
    );
  });

  it('keeps an unknown id visible without inventing a resource', () => {
    expect(hasResourceVisual('unknown-good')).toBe(false);
    expect(resourceVisual('unknown-good')).toMatchObject({
      displayName: 'unknown-good',
      hudIcon: 'neutral',
      worldModelType: 'box',
    });
  });
});

describe('physical slot piles', () => {
  it('draws one visual unit for each stored unit', () => {
    const stacks = slotStacks(mvpSlots);
    expect(stacks.find((stack) => stack.resourceId === 'wood')?.units).toHaveLength(24);
    expect(stacks.find((stack) => stack.resourceId === 'stone')?.units).toHaveLength(16);
    expect(stacks.find((stack) => stack.resourceId === 'food')?.units).toHaveLength(8);
  });

  it('drops a pile at zero and grows or shrinks with the slot quantity', () => {
    expect(unitPlacements(resourceVisual('wood'), 0)).toEqual([]);
    expect(
      slotStacks([
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 0 },
      ]),
    ).toEqual([]);
    expect(
      slotStacks([
        { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: null, quantity: 4 },
      ]),
    ).toEqual([]);

    expect(keptPrefix('wood', 24, 12)).toBe(true);
    expect(keptPrefix('wood', 12, 0)).toBe(true);
    expect(keptPrefix('stone', 16, 8)).toBe(true);
    expect(keptPrefix('stone', 8, 0)).toBe(true);
    expect(keptPrefix('food', 8, 4)).toBe(true);
    expect(keptPrefix('food', 4, 0)).toBe(true);
    expect(unitPlacements(resourceVisual('wood'), 13)).toHaveLength(13);
    expect(unitPlacements(resourceVisual('stone'), 15)).toHaveLength(15);
  });

  it('repeats the same arrangement for the same quantity', () => {
    const visual = resourceVisual('stone');
    expect(unitPlacements(visual, 16)).toEqual(unitPlacements(visual, 16));
    expect(slotStacks(mvpSlots)).toEqual(slotStacks(mvpSlots));
  });

  it('keeps each resource inside the shed and clear of the others', () => {
    const stacks = slotStacks(mvpSlots);
    const boxes = stacks.map((stack) => ({
      resourceId: stack.resourceId,
      bounds: boundsOf(resourceVisual(stack.resourceId), stack.units),
    }));

    for (const box of boxes) {
      for (const bound of box.bounds) {
        expect(Math.abs(bound.minX)).toBeLessThanOrEqual(INTERIOR_LIMIT);
        expect(Math.abs(bound.maxX)).toBeLessThanOrEqual(INTERIOR_LIMIT);
        expect(Math.abs(bound.minZ)).toBeLessThanOrEqual(INTERIOR_LIMIT);
        expect(Math.abs(bound.maxZ)).toBeLessThanOrEqual(INTERIOR_LIMIT);
      }
    }

    expect(separated(boxes[0]?.bounds ?? [], boxes[1]?.bounds ?? [])).toBe(true);
    expect(separated(boxes[0]?.bounds ?? [], boxes[2]?.bounds ?? [])).toBe(true);
    expect(separated(boxes[1]?.bounds ?? [], boxes[2]?.bounds ?? [])).toBe(true);
  });

  it('places two storehouses on different facility piles', () => {
    const stacks = slotStacks([
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 24 },
      { facilityId: 'storage-2', slotId: 'storage-2:slot-1', resourceId: 'wood', quantity: 10 },
    ]);

    expect(stacks.map((stack) => stack.facilityId)).toEqual(['storage-1', 'storage-2']);
    expect(stacks.map((stack) => stack.units.length)).toEqual([24, 10]);
    expect(stacks[0]?.slotId).not.toBe(stacks[1]?.slotId);
  });

  it('matches the city total and leaves the core state unchanged', () => {
    const state = createPlay(MVP_STAGE, { playId: 'visual-stock' });
    const economy = state.economy;
    const slots = economy.storage.flatMap((facility) =>
      facility.slots.map((slot) => ({
        facilityId: facility.facilityId,
        slotId: slot.id,
        resourceId: slot.resourceId,
        quantity: slot.quantity,
      })),
    );
    const stacks = slotStacks(slots);

    expect(state.economy).toBe(economy);

    for (const resourceId of ['wood', 'stone', 'food']) {
      const stored = slots
        .filter((slot) => slot.resourceId === resourceId)
        .reduce((total, slot) => total + slot.quantity, 0);
      const drawn = stacks
        .filter((stack) => stack.resourceId === resourceId)
        .reduce((total, stack) => total + stack.units.length, 0);
      expect(stored).toBe(totalQuantity(state, resourceId));
      expect(drawn).toBe(stored);
    }

    expect(economy.storage[0]?.slots.map((slot) => slot.quantity)).toEqual([24, 16, 8]);
  });

  it('reuses the pile mesh when only the count changes', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const piles = new Map<string, LivePile>();
    const ctx = {
      scene,
      material: (color: string) => new StandardMaterial(color, scene),
      cast: () => undefined,
      receive: false,
    };
    const first = new TransformNode('facility:storage-1', scene);
    const second = new TransformNode('facility:storage-2', scene);
    first.position.set(10, 0, 2);
    second.position.set(4, 0, 8);
    const wood = slotStacks([
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 24 },
    ]);
    const half = slotStacks([
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 12 },
    ]);
    const other = slotStacks([
      { facilityId: 'storage-2', slotId: 'storage-2:slot-1', resourceId: 'stone', quantity: 16 },
    ]);

    syncSlotPiles(ctx, first, 'facility:storage-1', wood, piles, () => undefined);
    syncSlotPiles(ctx, second, 'facility:storage-2', other, piles, () => undefined);
    const body = piles.get('storage-1:slot-1')?.meshes[0];
    expect(body?.thinInstanceCount).toBe(24);
    expect(piles.get('storage-2:slot-1')?.meshes[0]?.thinInstanceCount).toBe(16);
    expect(first.position.x).not.toBe(second.position.x);

    syncSlotPiles(ctx, first, 'facility:storage-1', half, piles, () => undefined);
    expect(piles.get('storage-1:slot-1')?.meshes[0]).toBe(body);
    expect(body?.thinInstanceCount).toBe(12);

    syncSlotPiles(ctx, first, 'facility:storage-1', [], piles, () => undefined);
    expect(piles.has('storage-1:slot-1')).toBe(false);
    expect(piles.has('storage-2:slot-1')).toBe(true);

    scene.dispose();
    engine.dispose();
  });
});

function keptPrefix(
  resourceId: 'wood' | 'stone' | 'food',
  larger: number,
  smaller: number,
): boolean {
  const visual = resourceVisual(resourceId);
  const full = unitPlacements(visual, larger);
  const reduced = unitPlacements(visual, smaller);
  return JSON.stringify(full.slice(0, smaller)) === JSON.stringify(reduced);
}

type Bound = { minX: number; maxX: number; minZ: number; maxZ: number };

function boundsOf(visual: ResourceVisual, units: readonly UnitPlacement[]): Bound[] {
  return units.map((unit) => {
    const reach = horizontalReach(visual, unit);
    return {
      minX: unit.x - reach.x,
      maxX: unit.x + reach.x,
      minZ: unit.z - reach.z,
      maxZ: unit.z + reach.z,
    };
  });
}

function separated(left: readonly Bound[], right: readonly Bound[]): boolean {
  for (const a of left) {
    for (const b of right) {
      const overlaps = a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

      if (overlaps) {
        return false;
      }
    }
  }

  return true;
}
