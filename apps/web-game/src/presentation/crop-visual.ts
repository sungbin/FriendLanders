import { TransformNode } from '@babylonjs/core';

import { TERRAIN_TOP } from './world-layout';
import { attachProp, hasProp } from './models/scenery-props';
import { attachResourceToken } from './models/stored-piles';
import { addBox, type ModelContext } from './models/parts';
import { PALETTE } from './palette';

export type CropVisual = {
  phase: 'empty' | 'growing' | 'mature';
  progress: number;
  yieldQuantity: number;
  yieldResourceId: string | null;
  /** Catalog id. Grain and omitted ids use the wheat meshes. */
  cropId?: string | null;
  /** Empty plot waiting for a farmer to till it. Not a growth rule. */
  pending?: boolean;
};

export type CropPart =
  | { kind: 'reserve' }
  | { kind: 'soil' }
  | { kind: 'furrow' }
  | { kind: 'stalk'; height: number; mature: boolean }
  | { kind: 'yield'; resourceId: string; index: number };

const STALK_SLOTS = [
  [-0.18, -0.12],
  [0, 0.02],
  [0.16, 0.14],
  [-0.08, 0.16],
  [0.12, -0.16],
] as const;

const FURROW_Z = [-0.18, 0, 0.18] as const;

/** Parts follow the query. Growth and harvestability are not decided here. */
export function cropParts(plot: CropVisual): CropPart[] {
  if (plot.pending) return [{ kind: 'reserve' }];

  const parts: CropPart[] = [{ kind: 'soil' }];

  for (let index = 0; index < FURROW_Z.length; index += 1) {
    parts.push({ kind: 'furrow' });
  }

  if (plot.phase === 'growing' || plot.phase === 'mature') {
    const mature = plot.phase === 'mature';
    const height = stalkHeight(plot.progress, mature);

    for (let index = 0; index < STALK_SLOTS.length; index += 1) {
      parts.push({ kind: 'stalk', height, mature });
    }
  }

  if (plot.yieldQuantity > 0 && plot.yieldResourceId !== null) {
    for (let index = 0; index < plot.yieldQuantity; index += 1) {
      parts.push({ kind: 'yield', resourceId: plot.yieldResourceId, index });
    }
  }

  return parts;
}

export function cropSignature(plot: CropVisual): string {
  return `${plot.cropId ?? ''}:${plot.pending ? 'reserve' : plot.phase}:${plot.progress.toFixed(3)}:${plot.yieldQuantity}:${plot.yieldResourceId ?? ''}`;
}

function cropProp(plot: CropVisual): { id: string; width: number } | null {
  const kind = plot.cropId === 'carrot' ? 'carrot' : 'wheat';

  if (plot.phase === 'mature') {
    return { id: `${kind}-mature`, width: kind === 'carrot' ? 0.62 : 0.58 };
  }

  if (plot.phase !== 'growing') {
    return null;
  }

  const progress = Math.max(0, Math.min(1, plot.progress));
  return progress < 0.5
    ? { id: `${kind}-sprout`, width: kind === 'carrot' ? 0.28 : 0.22 }
    : { id: `${kind}-growing`, width: kind === 'carrot' ? 0.46 : 0.48 };
}

/** Grain on the soil uses the wheat sheaf. Other yields keep the resource token. */
function placeFieldYield(ctx: ModelContext, parent: TransformNode, plot: CropVisual): void {
  if (plot.yieldQuantity <= 0 || plot.yieldResourceId === null) {
    return;
  }

  for (let index = 0; index < plot.yieldQuantity; index += 1) {
    const column = index % 3;
    const row = Math.floor(index / 3);
    const holder = new TransformNode(`${parent.name}:yield-${index}`, parent.getScene());
    holder.parent = parent;
    holder.position.set((column - 1) * 0.22, 0, 0.16 + row * 0.16);

    if (plot.cropId === 'carrot' && hasProp('carrot')) {
      attachProp(ctx, holder, 'carrot', 0.28, TERRAIN_TOP + 0.08);
      continue;
    }

    if (
      (plot.yieldResourceId === 'food' || plot.yieldResourceId === 'wheat') &&
      hasProp('wheat')
    ) {
      attachProp(ctx, holder, 'wheat', 0.28, TERRAIN_TOP + 0.08);
      continue;
    }

    attachResourceToken(ctx, holder, `crop-yield-${index}`, plot.yieldResourceId, {
      x: 0,
      y: TERRAIN_TOP + 0.16,
      z: 0,
      scale: 0.7,
    });
  }
}

/** Mature stalks are full height. Growing stalks follow the query progress. */
export function stalkHeight(progress: number, mature: boolean): number {
  if (mature) {
    return 0.42;
  }

  const clamped = Math.max(0, Math.min(1, progress));
  return 0.08 + 0.28 * clamped;
}

export function syncCropModel(ctx: ModelContext, parent: TransformNode, plot: CropVisual): void {
  if (plot.pending) {
    addBox(
      ctx,
      'crop-reserve',
      parent,
      0.92,
      0.045,
      0.92,
      0,
      TERRAIN_TOP + 0.02,
      0,
      PALETTE.restricted,
    );
    return;
  }

  if (hasProp('field-tilled') && attachProp(ctx, parent, 'field-tilled', 0.9, TERRAIN_TOP)) {
    const crop = cropProp(plot);

    if (crop !== null) {
      attachProp(ctx, parent, crop.id, crop.width, TERRAIN_TOP + 0.06);
    }

    placeFieldYield(ctx, parent, plot);
    return;
  }

  const soilTop = TERRAIN_TOP + 0.04;
  addBox(ctx, 'crop-soil', parent, 0.78, 0.04, 0.78, 0, TERRAIN_TOP + 0.02, 0, PALETTE.soil);

  for (const [index, z] of FURROW_Z.entries()) {
    addBox(
      ctx,
      `crop-furrow-${index}`,
      parent,
      0.62,
      0.02,
      0.05,
      0,
      soilTop + 0.01,
      z,
      PALETTE.furrow,
    );
  }

  if (plot.phase === 'growing' || plot.phase === 'mature') {
    const mature = plot.phase === 'mature';
    const height = stalkHeight(plot.progress, mature);
    const color = mature ? PALETTE.grain : PALETTE.sprout;

    for (const [index, [x, z]] of STALK_SLOTS.entries()) {
      addBox(
        ctx,
        `crop-stalk-${index}`,
        parent,
        0.06,
        height,
        0.06,
        x,
        soilTop + height / 2,
        z,
        color,
      );

      if (mature) {
        addBox(
          ctx,
          `crop-head-${index}`,
          parent,
          0.1,
          0.08,
          0.08,
          x,
          soilTop + height + 0.04,
          z,
          PALETTE.grainHead,
        );
      }
    }
  }

  if (plot.yieldQuantity > 0 && plot.yieldResourceId !== null) {
    for (let index = 0; index < plot.yieldQuantity; index += 1) {
      const column = index % 3;
      const row = Math.floor(index / 3);
      attachResourceToken(ctx, parent, `crop-yield-${index}`, plot.yieldResourceId, {
        x: (column - 1) * 0.2,
        y: soilTop + 0.08 + row * 0.12,
        z: 0.22,
        scale: 0.7,
      });
    }
  }
}
