import { MeshBuilder, type TransformNode } from '@babylonjs/core';

import { PALETTE } from '../palette';
import { NATURAL_BLOBS, TERRAIN_TOP, type EntityLayout } from '../world-layout';
import { attachProp, hasProp } from './scenery-props';
import type { ModelContext } from './parts';

/** One cluster for every natural kind, including `unspecified`. This is not a harvest type. */
export function attachNatural(
  ctx: ModelContext,
  parent: TransformNode,
  layout: EntityLayout,
  tint: string | null,
  alpha: number,
): void {
  if (layout.kind === 'rock' && hasProp('rock')) {
    attachProp(ctx, parent, 'rock', 0.88, TERRAIN_TOP);
    return;
  }
  if (layout.kind === 'timber' && hasProp('timber')) {
    attachProp(ctx, parent, 'timber', 0.95, TERRAIN_TOP);
    return;
  }

  const color = tint ?? PALETTE.natural;

  for (const [index, blob] of NATURAL_BLOBS.entries()) {
    const mesh = MeshBuilder.CreateSphere(
      `${layout.name}:blob-${index}`,
      { diameter: blob.diameter, segments: 4 },
      ctx.scene,
    );
    mesh.parent = parent;
    mesh.position.set(blob.x, blob.y, blob.z);
    mesh.material = ctx.material(color, alpha);
    mesh.isPickable = false;
    mesh.receiveShadows = ctx.receive && alpha >= 1;
    mesh.convertToFlatShadedMesh();

    if (alpha >= 1) {
      ctx.cast(mesh);
    }
  }
}
