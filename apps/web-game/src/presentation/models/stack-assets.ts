import { MeshBuilder, StandardMaterial, Color3, type Mesh } from '@babylonjs/core';
import { models, pack, sockets, visible, tierCount } from '../stock/packing';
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
  const anchors = pivot.getChildTransformNodes();
  const slots = sockets.map((id) => anchors.find((n) => n.name.split('/').pop() === id));
  if (slots.every((s): s is TransformNode => !!s)) {
    // Building pivot and entity node are both callers of applyBuildingStock.
    warehouses.set(pivot, slots);
    if (pivot.parent instanceof TransformNode) warehouses.set(pivot.parent, slots);
    return;
  }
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

export function applyBuildingStock(
  pivot: TransformNode,
  lines: readonly StockLine[],
  capacity?: number,
): void {
  const slots = warehouses.get(pivot);
  if (slots) return renderPackedStock(slots, lines, capacity);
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

// Storage sockets only supply transforms. Their historical names no longer restrict contents.
// Shallow coloured tray lips keep a buried type readable even below a wide crate.
const lips: Record<keyof typeof models, string> = {
  wood: '#89522e',
  plank: '#e8b776',
  stone: '#8595a4',
  wheat: '#e6b839',
  carrot: '#eb7828',
  apple: '#bd3932',
};
const traySources = new WeakMap<Scene, Map<string, Mesh>>();
function tray(
  layer: TransformNode,
  id: keyof typeof models,
  half: boolean,
  level: number,
  side: number,
) {
  const scene = layer.getScene();
  let sources = traySources.get(scene);
  if (!sources) {
    sources = new Map();
    traySources.set(scene, sources);
  }
  let source = sources.get(id);
  if (!source) {
    source = MeshBuilder.CreateBox('lip-' + id, { size: 1 }, scene);
    const mat = new StandardMaterial('lip-' + id, scene);
    mat.diffuseColor = Color3.FromHexString(lips[id]).scale(0.35);
    mat.specularColor = Color3.Black();
    source.material = mat;
    source.isVisible = false;
    source.isPickable = false;
    sources.set(id, source);
  }
  const mesh = source.clone('tray-' + id, layer);
  mesh.isVisible = true;
  mesh.scaling.set(half ? 0.49 : 1, 0.04, 1 - level * 0.065);
  mesh.position.set(half ? (side === 0 ? -0.257 : 0.257) : 0, level * 0.28 + 0.02, 0);
}
const lastLayout = new WeakMap<TransformNode, string>();
export function renderPackedStock(
  slots: readonly TransformNode[],
  lines: readonly StockLine[],
  capacity?: number,
) {
  const layers = pack(lines, capacity, slots.length);
  for (const [index, slot] of slots.entries()) {
    const tiers = layers.slice(index * tierCount, (index + 1) * tierCount).map(visible);
    const key = JSON.stringify(tiers);
    if (lastLayout.get(slot) === key) continue;
    for (const child of slot.getChildren()) if (child.name === 'packed-layer') child.dispose();
    tiers.forEach((ids, level) =>
      ids.forEach((id, side) => {
        const source = templates.get(models[id]);
        if (!source) throw Error('Stack not loaded: ' + id);
        const scene = slot.getScene();
        const holder = new TransformNode('packed-layer', scene);
        holder.parent = slot;
        const layer = new TransformNode(id, scene);
        const copy = source.instantiateModelsToScene((name) => id + '/' + name, false, {
          doNotInstantiate: true,
        });
        for (const node of copy.rootNodes) {
          node.parent = layer;
          node.setEnabled(true);
        }
        // A single authored tier is one display unit. Fruit crates normally spread over the floor.
        for (const n of layer.getChildTransformNodes())
          if (/\/tier-0[234]$/.test(n.name)) n.dispose();
        const { min, max } = layer.getHierarchyBoundingVectors(true);
        const span = max.subtract(min);
        const half = ids.length === 2;
        const scale = layer.scaling;
        // Inset each successive layer to expose the colours and edges underneath.
        scale.set((half ? 0.48 : 0.99) / span.x, 0.235 / span.y, (0.99 - level * 0.065) / span.z);
        const centre = min.add(max).scale(0.5).multiply(scale);
        layer.position.set(
          (half ? (side === 0 ? -0.257 : 0.257) : 0) - centre.x,
          level * 0.28 + 0.04 - min.y * scale.y,
          -centre.z,
        );
        layer.parent = holder;
        tray(holder, id, half, level, side);
        for (const mesh of layer.getChildMeshes()) mesh.isPickable = false;
      }),
    );
    lastLayout.set(slot, key);
  }
}
const warehouses = new WeakMap<TransformNode, TransformNode[]>();
export function usesPackedStock(root: TransformNode) {
  return warehouses.has(root);
}
