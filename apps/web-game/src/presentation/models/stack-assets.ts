import {
  SceneLoader,
  TransformNode,
  type AssetContainer,
  type Node,
  type Scene,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

import type { StockLine } from '../stock/building-stock';
import { stageForSlot, stackModelForSlot } from '../stock/slot-map';
import { tierVisible } from '../stock/stock-stage';

import logUrl from '../../../../../assets/exported/stacks/log-stack/log-stack.glb?url';
import plankUrl from '../../../../../assets/exported/stacks/plank-stack/plank-stack.glb?url';
import stoneUrl from '../../../../../assets/exported/stacks/stone-stack/stone-stack.glb?url';
import wheatUrl from '../../../../../assets/exported/stacks/wheat-stack/wheat-stack.glb?url';
import carrotUrl from '../../../../../assets/exported/stacks/carrot-crate/carrot-crate.glb?url';
import appleUrl from '../../../../../assets/exported/stacks/apple-crate/apple-crate.glb?url';

const URLS: Readonly<Record<string, string>> = {
  'log-stack': logUrl,
  'plank-stack': plankUrl,
  'stone-stack': stoneUrl,
  'wheat-stack': wheatUrl,
  'carrot-crate': carrotUrl,
  'apple-crate': appleUrl,
};

const templates = new Map<string, AssetContainer>();

export async function loadStackModels(scene: Scene): Promise<void> {
  for (const [id, url] of Object.entries(URLS)) {
    const container = await SceneLoader.LoadAssetContainerAsync('', url, scene);
    container.addAllToScene();

    for (const node of container.rootNodes) {
      node.setEnabled(false);
    }

    container.removeAllFromScene();
    templates.set(id, container);
  }
}

/** Parent one authored stack to each slot empty. The empty already carries the blend transform. */
export function attachBuildingStacks(pivot: TransformNode): void {
  for (const node of pivot.getDescendants(false)) {
    const modelId = stackModelForSlot(node.name);

    if (modelId === null || !(node instanceof TransformNode)) {
      continue;
    }

    if (node.metadata?.stackAttached === true) {
      continue;
    }

    const container = templates.get(modelId);

    if (container === undefined) {
      continue;
    }

    const entries = container.instantiateModelsToScene((name) => `${node.name}/${name}`, false, {
      doNotInstantiate: true,
    });

    for (const root of entries.rootNodes) {
      root.parent = node;
      root.setEnabled(false);
    }

    node.metadata = { ...node.metadata, stackAttached: true };
    setTierStage(node, 0);
  }
}

export function applyBuildingStock(pivot: TransformNode, lines: readonly StockLine[]): void {
  for (const node of pivot.getDescendants(false)) {
    if (!(node instanceof TransformNode) || node.metadata?.stackAttached !== true) {
      continue;
    }

    setTierStage(node, stageForSlot(node.name, lines));
  }
}

function setTierStage(slot: TransformNode, stage: number): void {
  const shown = stage > 0;

  for (const child of slot.getChildren()) {
    child.setEnabled(shown);
  }

  for (const tier of [1, 2, 3, 4] as const) {
    const node = findNamed(slot, `tier-0${tier}`);

    if (node !== null) {
      node.setEnabled(tierVisible(tier, stage as 0 | 1 | 2 | 3 | 4));
    }
  }
}

function findNamed(root: Node, suffix: string): Node | null {
  for (const node of root.getDescendants(false)) {
    if (node.name.endsWith(suffix)) {
      return node;
    }
  }

  return null;
}
