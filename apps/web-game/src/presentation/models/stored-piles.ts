import { Matrix, Mesh, MeshBuilder, Quaternion, TransformNode, Vector3 } from '@babylonjs/core';

import {
  resourceVisual,
  type SlotStack,
  type UnitPlacement,
  type WorldModelType,
} from '../resource-visual';
import { type ModelContext } from './parts';
import { authoredResource } from './resource-meshes';

export type LivePile = {
  facilityName: string;
  slotId: string;
  resourceId: string;
  quantity: number;
  meshes: Mesh[];
};

const prototypes = new WeakMap<ModelContext['scene'], Map<string, readonly PrototypePart[]>>();

/**
 * Keep a pile mesh while its resource stays the same and only the unit count changes.
 * Returns true when a mesh was created or removed, so selection highlight can refresh.
 */
export function syncSlotPiles(
  ctx: ModelContext,
  parent: TransformNode,
  facilityName: string,
  stacks: readonly SlotStack[],
  piles: Map<string, LivePile>,
  release: (mesh: Mesh) => void,
): boolean {
  let structureChanged = false;
  const wanted = new Set(stacks.map((stack) => stack.slotId));

  for (const [slotId, pile] of piles) {
    if (pile.facilityName !== facilityName || wanted.has(slotId)) {
      continue;
    }

    releasePile(pile, release);
    piles.delete(slotId);
    structureChanged = true;
  }

  for (const stack of stacks) {
    const existing = piles.get(stack.slotId);

    if (
      existing !== undefined &&
      existing.facilityName === facilityName &&
      existing.resourceId === stack.resourceId
    ) {
      if (existing.quantity !== stack.units.length) {
        for (const mesh of existing.meshes) {
          writeThinInstances(mesh, stack.units);
        }

        existing.quantity = stack.units.length;
      }

      continue;
    }

    if (existing !== undefined) {
      releasePile(existing, release);
      piles.delete(stack.slotId);
    }

    piles.set(stack.slotId, spawnPile(ctx, parent, facilityName, stack));
    structureChanged = true;
  }

  return structureChanged;
}

export function releasePile(pile: LivePile, release: (mesh: Mesh) => void): void {
  for (const mesh of pile.meshes) {
    release(mesh);
    mesh.dispose(false, false);
  }
}

function spawnPile(
  ctx: ModelContext,
  parent: TransformNode,
  facilityName: string,
  stack: SlotStack,
): LivePile {
  const visual = resourceVisual(stack.resourceId);
  const parts = prototypeParts(ctx, stack.resourceId, visual.worldModelType);
  const meshes = parts.map((part) => {
    const mesh = part.mesh.clone(
      `${facilityName}:stock:${stack.slotId}:${stack.resourceId}:${part.role}`,
      parent,
    );

    if (mesh === null) {
      throw new Error(`Could not clone the ${visual.worldModelType} pile mesh.`);
    }

    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.scaling.set(1, 1, 1);
    mesh.isVisible = true;
    mesh.setEnabled(true);
    mesh.isPickable = false;
    mesh.receiveShadows = ctx.receive;

    if (part.authored !== true) {
      mesh.material = ctx.material(part.color);
    }

    ctx.cast(mesh);
    writeThinInstances(mesh, stack.units);
    return mesh;
  });

  return {
    facilityName,
    slotId: stack.slotId,
    resourceId: stack.resourceId,
    quantity: stack.units.length,
    meshes,
  };
}

function writeThinInstances(mesh: Mesh, units: readonly UnitPlacement[]): void {
  const buffer = new Float32Array(units.length * 16);
  const matrix = new Matrix();
  const scale = new Vector3();
  const rotation = new Quaternion();
  const position = new Vector3();

  for (const [index, unit] of units.entries()) {
    scale.set(unit.scale, unit.scale, unit.scale);
    Quaternion.RotationYawPitchRollToRef(unit.yaw, 0, 0, rotation);
    position.set(unit.x, unit.y, unit.z);
    Matrix.ComposeToRef(scale, rotation, position, matrix);
    matrix.copyToArray(buffer, index * 16);
  }

  mesh.thinInstanceSetBuffer('matrix', buffer, 16, false);
  mesh.thinInstanceCount = units.length;
  mesh.thinInstanceRefreshBoundingInfo(true);
}

type PrototypePart = {
  role: 'body' | 'detail';
  color: string;
  mesh: Mesh;
  authored?: boolean;
};

function prototypeParts(
  ctx: ModelContext,
  resourceId: string,
  type: WorldModelType,
): readonly PrototypePart[] {
  const cache = scenePrototypes(ctx);
  const cached = cache.get(resourceId);

  if (cached !== undefined) {
    return cached;
  }

  const authored = authoredResource(resourceId);
  const built =
    authored === null
      ? buildPrototype(
          ctx,
          type,
          visualForType(type).primaryColor,
          visualForType(type).secondaryColor,
        )
      : authored.map((mesh) => ({
          role: 'body' as const,
          color: '',
          mesh,
          authored: true,
        }));
  cache.set(resourceId, built);
  return built;
}

function scenePrototypes(ctx: ModelContext): Map<string, readonly PrototypePart[]> {
  const existing = prototypes.get(ctx.scene);

  if (existing !== undefined) {
    return existing;
  }

  const created = new Map<string, readonly PrototypePart[]>();
  prototypes.set(ctx.scene, created);
  return created;
}

function visualForType(type: WorldModelType): { primaryColor: string; secondaryColor: string } {
  if (type === 'log') {
    return resourceVisual('wood');
  }

  if (type === 'rock') {
    return resourceVisual('stone');
  }

  if (type === 'sack') {
    return resourceVisual('food');
  }

  return resourceVisual('unknown');
}

function buildPrototype(
  ctx: ModelContext,
  type: WorldModelType,
  primary: string,
  secondary: string,
): readonly PrototypePart[] {
  if (type === 'log') {
    return [
      { role: 'body', color: primary, mesh: hide(logBody(ctx)) },
      { role: 'detail', color: secondary, mesh: hide(logCaps(ctx)) },
    ];
  }

  if (type === 'rock') {
    return [
      { role: 'body', color: primary, mesh: hide(rockBody(ctx)) },
      { role: 'detail', color: secondary, mesh: hide(rockFacet(ctx)) },
    ];
  }

  if (type === 'sack') {
    return [
      { role: 'body', color: primary, mesh: hide(sackBody(ctx)) },
      { role: 'detail', color: secondary, mesh: hide(sackCuff(ctx)) },
    ];
  }

  return [{ role: 'body', color: primary, mesh: hide(neutralBox(ctx)) }];
}

function hide(mesh: Mesh): Mesh {
  mesh.isVisible = false;
  mesh.isPickable = false;
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
  return mesh;
}

function logBody(ctx: ModelContext): Mesh {
  const mesh = MeshBuilder.CreateCylinder(
    'proto:wood:body',
    { height: 0.34, diameter: 0.07, tessellation: 6 },
    ctx.scene,
  );
  mesh.rotation.z = Math.PI / 2;
  mesh.computeWorldMatrix(true);
  mesh.bakeCurrentTransformIntoVertices();
  mesh.rotation.set(0, 0, 0);
  return mesh;
}

function logCaps(ctx: ModelContext): Mesh {
  const merged = Mesh.MergeMeshes(
    [cap(ctx, 'proto:wood:cap-a', -0.16), cap(ctx, 'proto:wood:cap-b', 0.16)],
    true,
    true,
  );

  if (merged === null) {
    throw new Error('Could not build the log ends.');
  }

  merged.name = 'proto:wood:caps';
  return merged;
}

function cap(ctx: ModelContext, name: string, x: number): Mesh {
  const mesh = MeshBuilder.CreateCylinder(
    name,
    { height: 0.018, diameter: 0.078, tessellation: 6 },
    ctx.scene,
  );
  mesh.rotation.z = Math.PI / 2;
  mesh.position.x = x;
  mesh.computeWorldMatrix(true);
  mesh.bakeCurrentTransformIntoVertices();
  mesh.rotation.set(0, 0, 0);
  mesh.position.set(0, 0, 0);
  return mesh;
}

function rockBody(ctx: ModelContext): Mesh {
  const main = MeshBuilder.CreateBox(
    'proto:stone:main',
    { width: 0.09, height: 0.07, depth: 0.08 },
    ctx.scene,
  );
  const chip = MeshBuilder.CreateBox(
    'proto:stone:chip',
    { width: 0.05, height: 0.04, depth: 0.045 },
    ctx.scene,
  );
  chip.position.set(0.02, 0.02, 0.015);
  const merged = Mesh.MergeMeshes([main, chip], true, true);

  if (merged === null) {
    throw new Error('Could not build the rock.');
  }

  merged.name = 'proto:stone:body';
  return merged;
}

function rockFacet(ctx: ModelContext): Mesh {
  const mesh = MeshBuilder.CreateBox(
    'proto:stone:facet',
    { width: 0.04, height: 0.03, depth: 0.035 },
    ctx.scene,
  );
  mesh.position.set(-0.02, 0.035, -0.01);
  mesh.computeWorldMatrix(true);
  mesh.bakeCurrentTransformIntoVertices();
  mesh.position.set(0, 0, 0);
  return mesh;
}

function sackBody(ctx: ModelContext): Mesh {
  return MeshBuilder.CreateBox(
    'proto:food:body',
    { width: 0.13, height: 0.1, depth: 0.11 },
    ctx.scene,
  );
}

function sackCuff(ctx: ModelContext): Mesh {
  const mesh = MeshBuilder.CreateBox(
    'proto:food:cuff',
    { width: 0.08, height: 0.028, depth: 0.07 },
    ctx.scene,
  );
  mesh.position.y = 0.06;
  mesh.computeWorldMatrix(true);
  mesh.bakeCurrentTransformIntoVertices();
  mesh.position.set(0, 0, 0);
  return mesh;
}

function neutralBox(ctx: ModelContext): Mesh {
  return MeshBuilder.CreateBox('proto:box', { width: 0.12, height: 0.1, depth: 0.12 }, ctx.scene);
}

/** One carried or source token. Reuses the stored-goods prototype for that resource. */
export function attachResourceToken(
  ctx: ModelContext,
  parent: TransformNode,
  name: string,
  resourceId: string,
  place: { x: number; y: number; z: number; scale: number },
): Mesh[] {
  const visual = resourceVisual(resourceId);
  const parts = prototypeParts(ctx, resourceId, visual.worldModelType);

  return parts.map((part) => {
    const mesh = part.mesh.clone(`${name}:${part.role}`, parent);

    if (mesh === null) {
      throw new Error(`Could not clone the ${visual.worldModelType} token.`);
    }

    mesh.position.set(place.x, place.y, place.z);
    mesh.scaling.set(place.scale, place.scale, place.scale);
    mesh.rotation.set(0, 0, 0);
    mesh.isVisible = true;
    mesh.setEnabled(true);
    mesh.isPickable = false;
    mesh.receiveShadows = ctx.receive;

    if (part.authored !== true) {
      mesh.material = ctx.material(part.color);
    }

    ctx.cast(mesh);
    return mesh;
  });
}
