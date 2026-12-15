import {
  MeshBuilder,
  type AbstractMesh,
  type Node,
  type Scene,
  type StandardMaterial,
  type TransformNode,
} from '@babylonjs/core';

export type ModelContext = {
  scene: Scene;
  material: (color: string, alpha?: number) => StandardMaterial;
  cast: (mesh: AbstractMesh) => void;
  receive: boolean;
};

export function addBox(
  ctx: ModelContext,
  name: string,
  parent: TransformNode | Node,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  color: string,
  alpha = 1,
): AbstractMesh {
  const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, ctx.scene);
  mesh.parent = parent;
  mesh.position.set(x, y, z);
  mesh.material = ctx.material(color, alpha);
  mesh.isPickable = false;
  mesh.receiveShadows = ctx.receive && alpha >= 1;

  if (alpha >= 1) {
    ctx.cast(mesh);
  }

  return mesh;
}
