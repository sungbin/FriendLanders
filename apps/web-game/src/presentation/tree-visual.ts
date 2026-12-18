import type { TransformNode } from '@babylonjs/core';

import { TERRAIN_TOP } from './world-layout';
import { attachProp, hasProp } from './models/scenery-props';
import { attachResourceToken } from './models/stored-piles';
import { addBox, type ModelContext } from './models/parts';
import { PALETTE } from './palette';

export type TreeVisual = {
  phase: 'growing' | 'mature';
  progress: number;
  fruitReady: boolean;
  fruitResourceId: string | null;
  /** Omitted visuals keep the old pine or fruit mesh. */
  speciesId?: string;
};

export type TreePart =
  | { kind: 'trunk'; height: number }
  | { kind: 'canopy'; mature: boolean; fruitSpecies: boolean }
  | { kind: 'fruit'; resourceId: string; index: number };

/** Hanging outside the canopy so leaves do not hide the fruit. */
const FRUIT_SLOTS = [
  { x: 0.34, y: -0.18, z: 0.06 },
  { x: -0.32, y: -0.14, z: -0.08 },
  { x: 0.04, y: -0.2, z: 0.34 },
] as const;

/** Parts follow the query. Growth and harvestability are not decided here. */
export function treeParts(tree: TreeVisual): TreePart[] {
  const mature = tree.phase === 'mature';
  const fruitSpecies = tree.fruitResourceId !== null;
  const parts: TreePart[] = [
    { kind: 'trunk', height: trunkHeight(tree.progress, mature) },
    { kind: 'canopy', mature, fruitSpecies },
  ];

  if (tree.fruitReady && tree.fruitResourceId !== null) {
    for (let index = 0; index < FRUIT_SLOTS.length; index += 1) {
      parts.push({ kind: 'fruit', resourceId: tree.fruitResourceId, index });
    }
  }

  return parts;
}

export function treeSignature(tree: TreeVisual): string {
  return `${tree.speciesId ?? ''}:${tree.phase}:${tree.progress.toFixed(3)}:${tree.fruitReady}:${tree.fruitResourceId ?? ''}`;
}

/** Progress 0 is a short sapling. A mature trunk does not follow progress. */
export function trunkHeight(progress: number, mature: boolean): number {
  if (mature) {
    return 0.72;
  }

  const clamped = Math.max(0, Math.min(1, progress));
  return 0.18 + 0.36 * clamped;
}

/** Ground mark for a planting reservation. The real sapling replaces it on arrival. */
export function syncPlantReservation(
  ctx: ModelContext,
  parent: TransformNode,
  speciesId: string | null = null,
): void {
  addBox(
    ctx,
    'plant-reservation',
    parent,
    0.84,
    0.04,
    0.84,
    0,
    TERRAIN_TOP + 0.02,
    0,
    PALETTE.soil,
    0.9,
  );
  addBox(
    ctx,
    'plant-reservation-edge',
    parent,
    0.9,
    0.02,
    0.9,
    0,
    TERRAIN_TOP + 0.045,
    0,
    PALETTE.sprout,
    0.45,
  );

  const sapling = `${speciesId ?? 'pine'}-sapling`;

  if (hasProp(sapling) && attachProp(ctx, parent, sapling, 0.36, TERRAIN_TOP)) {
    for (const mesh of parent.getChildMeshes(false)) {
      if (!mesh.name.includes('plant-reservation')) {
        mesh.visibility = 0.55;
      }
    }

    return;
  }

  addBox(
    ctx,
    'plant-sprout',
    parent,
    0.08,
    0.24,
    0.08,
    0,
    TERRAIN_TOP + 0.16,
    0,
    PALETTE.leaf,
    0.7,
  );
}

export function syncTreeModel(ctx: ModelContext, parent: TransformNode, tree: TreeVisual): void {
  const model = treeProp(tree);

  if (model !== null && attachProp(ctx, parent, model.id, model.width, TERRAIN_TOP)) {
    return;
  }

  const mature = tree.phase === 'mature';
  const fruitSpecies = tree.fruitResourceId !== null;
  const height = trunkHeight(tree.progress, mature);
  const base = TERRAIN_TOP;
  const canopy = fruitSpecies
    ? mature
      ? PALETTE.fruitLeafMature
      : PALETTE.fruitLeaf
    : mature
      ? PALETTE.leafMature
      : PALETTE.leaf;
  addBox(ctx, 'tree-trunk', parent, 0.1, height, 0.1, 0, base + height / 2, 0, PALETTE.trunk);
  addBox(
    ctx,
    'tree-canopy',
    parent,
    mature ? 0.46 : 0.22 + 0.2 * Math.max(0, Math.min(1, tree.progress)),
    mature ? 0.28 : 0.16,
    mature ? 0.46 : 0.22 + 0.2 * Math.max(0, Math.min(1, tree.progress)),
    0,
    base + height + (mature ? 0.1 : 0.06),
    0,
    canopy,
  );

  if (tree.fruitReady && tree.fruitResourceId !== null) {
    for (const [index, slot] of FRUIT_SLOTS.entries()) {
      addBox(
        ctx,
        `tree-fruit-${index}`,
        parent,
        0.24,
        0.24,
        0.24,
        slot.x,
        base + height + slot.y,
        slot.z,
        PALETTE.fruit,
      );
    }
  }
}

/** Growing uses that species' sapling. A mature fruit tree swaps to the ripe mesh while fruit can be picked. */
function treeProp(tree: TreeVisual): { id: string; width: number } | null {
  const species = tree.speciesId ?? (tree.fruitResourceId !== null ? 'fruit' : 'pine');
  const growing = Math.max(0, Math.min(1, tree.progress));

  if (tree.phase !== 'mature') {
    return {
      id: `${species}-sapling`,
      width: 0.28 + 0.22 * growing,
    };
  }

  if (species === 'fruit') {
    return { id: tree.fruitReady ? 'fruit-ripe' : 'fruit', width: 0.9 };
  }

  return { id: species, width: 0.9 };
}

export function syncYieldModel(
  ctx: ModelContext,
  parent: TransformNode,
  resourceId: string,
  quantity: number,
): void {
  if (quantity > 0 && resourceId === 'wood' && hasProp('log-pile')) {
    attachProp(ctx, parent, 'log-pile', 0.72, TERRAIN_TOP);
    return;
  }

  for (let index = 0; index < quantity; index += 1) {
    const column = index % 3;
    attachResourceToken(ctx, parent, `forestry-yield-${index}`, resourceId, {
      x: (column - 1) * 0.2,
      y: TERRAIN_TOP + 0.16,
      z: 0.34,
      scale: 1.3,
    });
  }
}
