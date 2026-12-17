import { Matrix, MeshBuilder, TransformNode, type Mesh } from '@babylonjs/core';

import { PALETTE } from '../palette';
import { addBox, type ModelContext } from './parts';

const FIGURE_HEIGHT = 0.84;

/** Clothing colors distinguish the two provisional residents. They are not identity rules. */
export function tunicColor(id: string): string {
  if (id === 'resident-2') {
    return PALETTE.tunicB;
  }

  return PALETTE.tunicA;
}

/**
 * The root box is the pick proxy and the foot pivot.
 * Vertices are baked so local y = 0 is the sole. visibility 0 keeps the box out of the picture
 * while leaving it pickable. Visible parts are children and are not pickable.
 */
export function buildResident(ctx: ModelContext, name: string, tunic: string): Mesh {
  const root = MeshBuilder.CreateBox(
    name,
    { width: 0.4, height: FIGURE_HEIGHT, depth: 0.48 },
    ctx.scene,
  );
  root.bakeTransformIntoVertices(Matrix.Translation(0, FIGURE_HEIGHT / 2, 0));
  root.refreshBoundingInfo();
  root.isVisible = true;
  root.visibility = 0;
  root.isPickable = true;

  const legHeight = 0.34;
  addLimb(ctx, root, `${name}:hip-l`, -0.06, legHeight, 0.09, legHeight, 0.08, PALETTE.skin);
  addLimb(ctx, root, `${name}:hip-r`, 0.06, legHeight, 0.09, legHeight, 0.08, PALETTE.skin);
  addBox(ctx, `${name}:torso`, root, 0.22, 0.26, 0.12, 0, legHeight + 0.13, 0, tunic);
  addBox(ctx, `${name}:head`, root, 0.16, 0.16, 0.16, 0, legHeight + 0.26 + 0.08, 0, PALETTE.skin);
  addBox(ctx, `${name}:hair`, root, 0.17, 0.08, 0.17, 0, legHeight + 0.26 + 0.16, 0, PALETTE.hair);
  addLimb(ctx, root, `${name}:shoulder-l`, -0.15, legHeight + 0.22, 0.06, 0.2, 0.06, PALETTE.skin);
  addLimb(ctx, root, `${name}:shoulder-r`, 0.15, legHeight + 0.22, 0.06, 0.2, 0.06, PALETTE.skin);
  return root;
}

export function applyGait(root: Mesh, moving: boolean, progress: number): void {
  const swing = moving ? Math.sin(progress * Math.PI) * 0.7 : 0;

  for (const child of root.getChildren()) {
    if (!('rotation' in child)) {
      continue;
    }

    const pivot = child as TransformNode;

    if (pivot.name.endsWith(':hip-r')) {
      pivot.rotation.x = -swing;
    } else if (pivot.name.endsWith(':shoulder-l')) {
      pivot.rotation.x = swing * 0.45;
    } else if (pivot.name.endsWith(':hip-l') || pivot.name.endsWith(':shoulder-r')) {
      pivot.rotation.x = 0;
    }
  }
}

function addLimb(
  ctx: ModelContext,
  root: Mesh,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  depth: number,
  color: string,
): void {
  const pivot = new TransformNode(name, ctx.scene);
  pivot.parent = root;
  pivot.position.set(x, y, 0);
  addBox(ctx, `${name}:mesh`, pivot, width, height, depth, 0, -height / 2, 0, color);
}
