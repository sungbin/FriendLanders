import { Matrix, MeshBuilder, TransformNode, type Mesh } from '@babylonjs/core';

import type { ModelContext } from './parts';

export type ResidentFigure = 'man' | 'woman' | 'child';

/** Child uses the child model. Adults and elders use the model for their sex. */
export function residentFigure(
  stage: 'child' | 'adult' | 'elderly',
  sex: 'male' | 'female',
): ResidentFigure {
  if (stage === 'child') {
    return 'child';
  }

  return sex === 'male' ? 'man' : 'woman';
}

/**
 * The root box is the pick proxy and the foot pivot.
 * Vertices are baked so local y = 0 is the sole. visibility 0 keeps the box out of the picture
 * while leaving it pickable. Visible parts are children and are not pickable.
 */
export function buildResident(ctx: ModelContext, name: string, height: number): Mesh {
  const root = MeshBuilder.CreateBox(name, { width: 0.56, height, depth: 0.5 }, ctx.scene);
  root.bakeTransformIntoVertices(Matrix.Translation(0, height / 2, 0));
  root.refreshBoundingInfo();
  root.isVisible = true;
  root.visibility = 0;
  root.isPickable = true;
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
