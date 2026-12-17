import type { TransformNode } from '@babylonjs/core';

import { TERRAIN_TOP } from './world-layout';
import { attachResourceToken } from './models/stored-piles';
import { addBox, type ModelContext } from './models/parts';
import { PALETTE } from './palette';

export type CropVisual = {
  phase: 'empty' | 'growing' | 'mature';
  progress: number;
  yieldQuantity: number;
  yieldResourceId: string | null;
};

export type CropPart =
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
  return `${plot.phase}:${plot.progress.toFixed(3)}:${plot.yieldQuantity}:${plot.yieldResourceId ?? ''}`;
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
