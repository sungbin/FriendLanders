import { Mesh, TransformNode, type AssetContainer, type Scene } from '@babylonjs/core';

import type { ModelContext } from './parts';

const templates = new Map<string, AssetContainer>();

/** Keep a loaded prop container. The review ground is not in the file. */
export function registerProp(id: string, container: AssetContainer): void {
  templates.set(id, container);
}

export function hasProp(id: string): boolean {
  return templates.has(id);
}

/**
 * Fit the authored prop to `width` on the ground and center it on the parent.
 * Returns false when that prop was not loaded, so the caller can keep the placeholder.
 */
export function attachProp(
  ctx: ModelContext,
  parent: TransformNode,
  id: string,
  width: number,
  ground: number,
): boolean {
  const container = templates.get(id);

  if (container === undefined || width <= 0) {
    return false;
  }

  const scene: Scene = parent.getScene();
  const pivot = new TransformNode(`${parent.name}:${id}`, scene);
  pivot.parent = parent;
  const entries = container.instantiateModelsToScene(
    (name) => `${parent.name}/${id}/${name}`,
    false,
    {
      doNotInstantiate: true,
    },
  );

  for (const node of entries.rootNodes) {
    node.parent = pivot;
    node.setEnabled(true);
  }

  for (const mesh of pivot.getChildMeshes(false)) {
    mesh.isPickable = false;

    if (mesh instanceof Mesh) {
      mesh.receiveShadows = true;
      ctx.cast(mesh);
    }
  }

  parent.computeWorldMatrix(true);
  pivot.computeWorldMatrix(true);
  const raw = pivot.getHierarchyBoundingVectors(true);
  const span = Math.max(raw.max.x - raw.min.x, raw.max.z - raw.min.z, 1e-4);
  pivot.scaling.setAll(width / span);
  pivot.computeWorldMatrix(true);
  const fitted = pivot.getHierarchyBoundingVectors(true);
  const parentPosition = parent.getAbsolutePosition();
  pivot.position.x += parentPosition.x - (fitted.min.x + fitted.max.x) / 2;
  pivot.position.z += parentPosition.z - (fitted.min.z + fitted.max.z) / 2;
  pivot.position.y += ground - fitted.min.y;
  return true;
}
