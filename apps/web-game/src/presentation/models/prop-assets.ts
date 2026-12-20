import bed0 from '../../../../../assets/exported/production/bed-empty.glb?url';
import bed1 from '../../../../../assets/exported/production/bed-seeded.glb?url';
import bed2 from '../../../../../assets/exported/production/bed-sprout.glb?url';
import bed3 from '../../../../../assets/exported/production/bed-ready.glb?url';
import bed4 from '../../../../../assets/exported/production/root-ball.glb?url';
import {
  Matrix,
  Mesh,
  Quaternion,
  SceneLoader,
  TransformNode,
  Vector3,
  type AssetContainer,
  type Scene,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

import rockUrl from '../../../../../assets/exported/nature/rocks/rock-small/rock-small.glb?url';
import appleUrl from '../../../../../assets/exported/props/apple/apple.glb?url';
import birchUrl from '../../../../../assets/exported/props/birch/birch.glb?url';
import birchSaplingUrl from '../../../../../assets/exported/props/birch-sapling/birch-sapling.glb?url';
import carrotUrl from '../../../../../assets/exported/props/carrot/carrot.glb?url';
import carrotGrowingUrl from '../../../../../assets/exported/props/carrot-growing/carrot-growing.glb?url';
import carrotMatureUrl from '../../../../../assets/exported/props/carrot-mature/carrot-mature.glb?url';
import carrotSproutUrl from '../../../../../assets/exported/props/carrot-sprout/carrot-sprout.glb?url';
import fruitRipeUrl from '../../../../../assets/exported/props/fruit-ripe/fruit-ripe.glb?url';
import fruitSaplingUrl from '../../../../../assets/exported/props/fruit-sapling/fruit-sapling.glb?url';
import fruitUrl from '../../../../../assets/exported/props/fruit/fruit.glb?url';
import logPileUrl from '../../../../../assets/exported/props/log-pile/log-pile.glb?url';
import logUrl from '../../../../../assets/exported/props/log/log.glb?url';
import pineSaplingUrl from '../../../../../assets/exported/props/pine-sapling/pine-sapling.glb?url';
import pineUrl from '../../../../../assets/exported/props/pine/pine.glb?url';
import plankUrl from '../../../../../assets/exported/props/plank/plank.glb?url';
import stoneUrl from '../../../../../assets/exported/props/stone/stone.glb?url';
import fieldUrl from '../../../../../assets/exported/props/field-tilled/field-tilled.glb?url';
import timberUrl from '../../../../../assets/exported/props/timber/timber.glb?url';
import wheatGrowingUrl from '../../../../../assets/exported/props/wheat-growing/wheat-growing.glb?url';
import wheatMatureUrl from '../../../../../assets/exported/props/wheat-mature/wheat-mature.glb?url';
import wheatSproutUrl from '../../../../../assets/exported/props/wheat-sprout/wheat-sprout.glb?url';
import wheatUrl from '../../../../../assets/exported/props/wheat/wheat.glb?url';

import { registerProp } from './scenery-props';
import { setAuthoredResource } from './resource-meshes';
import { resourceVisual } from '../resource-visual';

const SCENERY: Record<string, string> = {
  'pine-sapling': pineSaplingUrl,
  pine: pineUrl,
  birch: birchUrl,
  'birch-sapling': birchSaplingUrl,
  'fruit-sapling': fruitSaplingUrl,
  fruit: fruitUrl,
  'fruit-ripe': fruitRipeUrl,
  carrot: carrotUrl,
  'carrot-sprout': carrotSproutUrl,
  'carrot-growing': carrotGrowingUrl,
  'carrot-mature': carrotMatureUrl,
  'log-pile': logPileUrl,
  timber: timberUrl,
  rock: rockUrl,
  'field-tilled': fieldUrl,
  'wheat-sprout': wheatSproutUrl,
  'wheat-growing': wheatGrowingUrl,
  'wheat-mature': wheatMatureUrl,
  wheat: wheatUrl,
};

/** Longest side of the mesh that fills one stored or carried unit. */
const RESOURCE_FIT: Record<string, { url: string; yaw: number }> = {
  wood: { url: logUrl, yaw: Math.PI / 2 },
  stone: { url: stoneUrl, yaw: 0 },
  food: { url: appleUrl, yaw: 0 },
  plank: { url: plankUrl, yaw: Math.PI / 2 },
  wheat: { url: wheatUrl, yaw: 0 },
  carrot: { url: carrotUrl, yaw: 0 },
  apple: { url: appleUrl, yaw: 0 },
};

/** Load scenery and the resource units the current catalogs use. */
export async function loadPropModels(scene: Scene): Promise<void> {
  for (const [id, url] of Object.entries(SCENERY)) {
    registerProp(id, await loadContainer(scene, url));
  }

  for (const [resourceId, source] of Object.entries(RESOURCE_FIT)) {
    const container = await loadContainer(scene, source.url);
    const visual = resourceVisual(resourceId);
    const target = Math.max(visual.unitSize.x, visual.unitSize.y, visual.unitSize.z);
    setAuthoredResource(resourceId, bakeResource(container, target, source.yaw));
  }
}

async function loadContainer(scene: Scene, url: string): Promise<AssetContainer> {
  const container = await SceneLoader.LoadAssetContainerAsync('', url, scene);

  for (const group of container.animationGroups) {
    group.stop();
  }

  return container;
}

/**
 * The blend length follows Blender Y, which becomes glTF Z.
 * A quarter turn lays logs and planks along X, matching the old stack.
 * Vertices are centered so the existing slot positions still land on them.
 */
function bakeResource(container: AssetContainer, target: number, yaw: number): Mesh[] {
  const scene = container.meshes[0]?.getScene();

  if (scene === undefined) {
    return [];
  }

  const pivot = new TransformNode('resource-bake', scene);
  pivot.rotation.y = yaw;
  const entries = container.instantiateModelsToScene((name) => `proto:${name}`, false, {
    doNotInstantiate: true,
  });

  for (const node of entries.rootNodes) {
    node.parent = pivot;
    node.setEnabled(true);
  }

  pivot.computeWorldMatrix(true);
  const bounds = pivot.getHierarchyBoundingVectors(true);
  const size = Math.max(
    bounds.max.x - bounds.min.x,
    bounds.max.y - bounds.min.y,
    bounds.max.z - bounds.min.z,
    1e-4,
  );
  const scale = target / size;
  const center = bounds.min.add(bounds.max).scale(0.5);
  const normalize = Matrix.Compose(
    new Vector3(scale, scale, scale),
    Quaternion.Identity(),
    center.scale(-scale),
  );
  const baked: Mesh[] = [];

  for (const mesh of pivot.getChildMeshes(false)) {
    if (!(mesh instanceof Mesh)) {
      continue;
    }

    mesh.computeWorldMatrix(true);
    const world = mesh.getWorldMatrix().clone();
    mesh.parent = null;
    mesh.bakeTransformIntoVertices(normalize.multiply(world));
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.scaling.set(1, 1, 1);
    mesh.isVisible = false;
    mesh.isPickable = false;
    mesh.setEnabled(true);
    baked.push(mesh);
  }

  pivot.dispose();
  return baked;
}

export async function loadNurseryModels(scene: Scene) {
  const models: Record<string, string> = {
    'bed-empty': bed0,
    'bed-seeded': bed1,
    'bed-sprout': bed2,
    'bed-ready': bed3,
    'root-ball': bed4,
  };
  await Promise.all(
    Object.entries(models).map(async ([name, url]) =>
      registerProp(name, await loadContainer(scene, url)),
    ),
  );
}
