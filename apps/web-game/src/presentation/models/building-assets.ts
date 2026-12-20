import { styleBuilding } from './building-style';
import {
  Matrix,
  Mesh,
  SceneLoader,
  TransformNode,
  Vector3,
  type AbstractMesh,
  type AssetContainer,
  type Scene,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

import type { EntityLayout } from '../world-layout';
import { attachBuildingStacks } from './stack-assets';

import workshopUrl from '../../../../../assets/exported/buildings/builders-workshop/builders-workshop.glb?url';
import constructionUrl from '../../../../../assets/exported/buildings/simple-facility-construction/simple-facility-construction.glb?url';
import houseUrl from '../../../../../assets/exported/buildings/simple-facility/simple-facility.glb?url';
import storageUrl from '../../../../../assets/exported/buildings/storage/storage.glb?url';
import gatherUrl from '../../../../../assets/exported/buildings/test-gather/test-gather.glb?url';
import millUrl from '../../../../../assets/exported/buildings/test-mill/test-mill.glb?url';

import quarryUrl from '../../../../../assets/exported/buildings/quarry/quarry.glb?url';
import officeUrl from '../../../../../assets/exported/buildings/forestry-office/forestry-office.glb?url';
import farmUrl from '../../../../../assets/exported/buildings/farm/farm.glb?url';
export type BuildingModel =
  | 'farm'
  | 'quarry'
  | 'forestry-office'
  | 'simple-facility'
  | 'simple-facility-construction'
  | 'builders-workshop'
  | 'storage'
  | 'test-gather'
  | 'test-mill';

const URLS: Record<BuildingModel, string> = {
  'simple-facility': houseUrl,
  'simple-facility-construction': constructionUrl,
  'builders-workshop': workshopUrl,
  farm: farmUrl,
  storage: storageUrl,
  quarry: quarryUrl,
  'forestry-office': officeUrl,
  'test-gather': gatherUrl,
  'test-mill': millUrl,
};

const templates = new Map<BuildingModel, AssetContainer>();

/** Authored meshes are larger than a cell. The house fills one cell; the others fill four. */
const FOOTPRINT: Record<BuildingModel, { width: number; depth: number }> = {
  'simple-facility': { width: 1, depth: 1 },
  'simple-facility-construction': { width: 1, depth: 1 },
  'builders-workshop': { width: 2, depth: 2 },
  farm: { width: 2, depth: 2 },
  storage: { width: 2, depth: 2 },
  quarry: { width: 2, depth: 2 },
  'forestry-office': { width: 2, depth: 3 },
  'test-gather': { width: 2, depth: 2 },
  'test-mill': { width: 2, depth: 2 },
};

/** Load the authored building GLBs once. The review ground is not in the files. */
export async function loadBuildingModels(scene: Scene): Promise<void> {
  const models = Object.keys(URLS) as BuildingModel[];

  for (const model of models) {
    const container = await SceneLoader.LoadAssetContainerAsync('', URLS[model], scene);

    for (const group of container.animationGroups) {
      group.stop();
    }

    container.addAllToScene();

    for (const node of container.rootNodes) {
      node.setEnabled(false);
    }

    container.removeAllFromScene();
    templates.set(model, container);
  }
}

export function hasBuildingModel(model: BuildingModel): boolean {
  return templates.has(model);
}

/**
 * The blend faces Blender -Y, so the glTF faces +Z.
 * A half turn points that front at local -Z, the game's south door.
 * Uniform scale keeps the proportions and fits the horizontal footprint.
 * The lowest point sits on the parent. A house reserved on two cells sits in the anchor cell.
 */
export function attachBuildingModel(
  parent: TransformNode,
  model: BuildingModel,
  alpha: number,
  cast: (mesh: AbstractMesh) => void,
  layout: EntityLayout,
): void {
  const container = templates.get(model);

  if (container === undefined) {
    throw new Error(`Building model ${model} is not loaded.`);
  }

  const pivot = new TransformNode(`${parent.name}:model`, parent.getScene());
  pivot.parent = parent;
  pivot.rotation.y = Math.PI;
  const entries = container.instantiateModelsToScene((name) => `${parent.name}/${name}`, false, {
    doNotInstantiate: true,
  });

  for (const node of entries.rootNodes) {
    node.parent = pivot;
    node.setEnabled(true);
  }

  for (const group of entries.animationGroups) {
    group.stop();
    group.goToFrame(group.from);
  }

  styleBuilding(pivot, model);
  attachBuildingStacks(pivot);

  for (const mesh of pivot.getChildMeshes(false)) {
    mesh.isPickable = false;
    mesh.visibility = alpha;

    if (alpha >= 1 && mesh instanceof Mesh) {
      mesh.receiveShadows = true;
      cast(mesh);
    }
  }

  const fit = FOOTPRINT[model];
  const raw = localBounds(pivot, parent);
  const scale = Math.min(
    fit.width / Math.max(raw.sizeX, 1e-4),
    fit.depth / Math.max(raw.sizeZ, 1e-4),
  );
  pivot.scaling.setAll(scale);
  const fitted = localBounds(pivot, parent);
  const place = anchorCellShift(layout, fit);
  pivot.position.x = place.x - fitted.centerX;
  pivot.position.y = -fitted.minY;
  pivot.position.z = place.z - fitted.centerZ;
}

function anchorCellShift(
  layout: EntityLayout,
  fit: { width: number; depth: number },
): { x: number; z: number } {
  const xs = layout.cells.map((cell) => cell.x);
  const ys = layout.cells.map((cell) => cell.y);
  const spanX = (Math.max(...xs) - Math.min(...xs) + 1) * layout.cellSize;
  const spanZ = (Math.max(...ys) - Math.min(...ys) + 1) * layout.cellSize;
  const turned = layout.rotation === 90 || layout.rotation === 270;
  const lotWidth = turned ? spanZ : spanX;
  const lotDepth = turned ? spanX : spanZ;

  return {
    x: fit.width < lotWidth ? -(lotWidth - fit.width) / 2 : 0,
    z: fit.depth < lotDepth ? -(lotDepth - fit.depth) / 2 : 0,
  };
}

function localBounds(
  pivot: TransformNode,
  parent: TransformNode,
): { sizeX: number; sizeZ: number; centerX: number; centerZ: number; minY: number } {
  parent.computeWorldMatrix(true);
  pivot.computeWorldMatrix(true);
  const world = pivot.getHierarchyBoundingVectors(true);
  const inverse = Matrix.Invert(parent.getWorldMatrix());
  const xs = [world.min.x, world.max.x];
  const ys = [world.min.y, world.max.y];
  const zs = [world.min.z, world.max.z];
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const x of xs) {
    for (const y of ys) {
      for (const z of zs) {
        const local = Vector3.TransformCoordinates(new Vector3(x, y, z), inverse);
        minX = Math.min(minX, local.x);
        maxX = Math.max(maxX, local.x);
        minY = Math.min(minY, local.y);
        minZ = Math.min(minZ, local.z);
        maxZ = Math.max(maxZ, local.z);
      }
    }
  }

  return {
    sizeX: maxX - minX,
    sizeZ: maxZ - minZ,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
    minY,
  };
}
