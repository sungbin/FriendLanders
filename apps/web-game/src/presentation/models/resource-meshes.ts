import { Mesh } from '@babylonjs/core';

const meshes = new Map<string, Mesh[]>();

/** Hidden, centered meshes sized for the existing stack slots. */
export function setAuthoredResource(resourceId: string, parts: Mesh[]): void {
  meshes.set(resourceId, parts);
}

export function authoredResource(resourceId: string): readonly Mesh[] | null {
  return meshes.get(resourceId) ?? null;
}
