import {
  Mesh,
  SceneLoader,
  TransformNode,
  type AbstractMesh,
  type AnimationGroup,
  type AssetContainer,
  type InstantiatedEntries,
  type Node,
  type Scene,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

import manUrl from '../../../../../assets/exported/characters/man/man.glb?url';
import womanUrl from '../../../../../assets/exported/characters/woman/woman.glb?url';
import childUrl from '../../../../../assets/exported/characters/child/child.glb?url';

import type { ResidentFigure } from './resident-figure';

const URLS: Record<ResidentFigure, string> = {
  man: manUrl,
  woman: womanUrl,
  child: childUrl,
};

type Template = {
  container: AssetContainer;
  height: number;
};

type ResidentMotion = {
  entries: InstantiatedEntries;
  idle: AnimationGroup;
  walk: AnimationGroup;
  current: 'idle' | 'walk' | null;
};

const templates = new Map<ResidentFigure, Template>();

/** Load the three resident GLBs once. Feet stay at local y = 0 and the face is +Z. */
export async function loadResidentFigures(scene: Scene): Promise<void> {
  const figures = Object.keys(URLS) as ResidentFigure[];

  for (const figure of figures) {
    const container = await SceneLoader.LoadAssetContainerAsync('', URLS[figure], scene);

    for (const group of container.animationGroups) {
      group.stop();
    }

    container.addAllToScene();

    for (const node of container.rootNodes) {
      node.setEnabled(false);
    }

    const height = figureHeight(container.rootNodes);

    if (height < 0.4 || height > 1.4) {
      throw new Error(`Resident figure ${figure} is ${height.toFixed(3)}m tall.`);
    }

    if (
      !hasClip(container.animationGroups, 'idle') ||
      !hasClip(container.animationGroups, 'walk')
    ) {
      const names = container.animationGroups.map((group) => group.name);
      throw new Error(
        `Resident figure ${figure} is missing idle or walk. Found ${names.join(', ')}.`,
      );
    }

    container.removeAllFromScene();
    templates.set(figure, { container, height });
  }
}

export function residentFigureHeight(figure: ResidentFigure): number {
  return template(figure).height;
}

export function attachResidentFigure(
  parent: TransformNode,
  figure: ResidentFigure,
  cast: (mesh: AbstractMesh) => void,
): void {
  const entries = template(figure).container.instantiateModelsToScene(
    (name) => `${parent.name}/${name}`,
    false,
    { doNotInstantiate: true },
  );

  for (const node of entries.rootNodes) {
    node.parent = parent;
    node.setEnabled(true);
  }

  for (const mesh of parent.getChildMeshes(false)) {
    mesh.isPickable = false;

    if (mesh instanceof Mesh) {
      mesh.receiveShadows = true;
      cast(mesh);
    }
  }

  const motion: ResidentMotion = {
    entries,
    idle: clip(entries.animationGroups, 'idle'),
    walk: clip(entries.animationGroups, 'walk'),
    current: null,
  };
  parent.metadata = { ...parent.metadata, motion };
  playResidentMotion(parent, false);
}

/** Idle while standing. Walk while the resident is moving. Each figure has its own clip. */
export function playResidentMotion(root: TransformNode, moving: boolean): void {
  const motion = root.metadata?.motion as ResidentMotion | undefined;

  if (motion === undefined) {
    return;
  }

  const next = moving ? 'walk' : 'idle';

  if (motion.current === next) {
    return;
  }

  motion.current = next;
  motion.idle.stop();
  motion.walk.stop();
  motion[next].start(true);
}

export function disposeResidentFigure(root: TransformNode): void {
  const motion = root.metadata?.motion as ResidentMotion | undefined;
  motion?.entries.dispose();
}

function figureHeight(roots: readonly Node[]): number {
  let height = 0;

  for (const root of roots) {
    if (!(root instanceof TransformNode)) {
      continue;
    }

    root.computeWorldMatrix(true);
    const bounds = root.getHierarchyBoundingVectors(true);
    height = Math.max(height, bounds.max.y - Math.min(0, bounds.min.y));
  }

  return height;
}

function hasClip(groups: readonly AnimationGroup[], name: 'idle' | 'walk'): boolean {
  return groups.some((group) => clipName(group) === name);
}

function clip(groups: readonly AnimationGroup[], name: 'idle' | 'walk'): AnimationGroup {
  const found = groups.find((group) => clipName(group) === name);

  if (found === undefined) {
    throw new Error(`Resident motion ${name} was not cloned.`);
  }

  return found;
}

function clipName(group: AnimationGroup): string {
  return group.name.split(/[|:/]/).pop()?.toLowerCase() ?? group.name.toLowerCase();
}

function template(figure: ResidentFigure): Template {
  const found = templates.get(figure);

  if (found === undefined) {
    throw new Error(`Resident figure ${figure} is not loaded.`);
  }

  return found;
}
