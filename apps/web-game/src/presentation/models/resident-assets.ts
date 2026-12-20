import {
  Mesh,
  Quaternion,
  SceneLoader,
  TransformNode,
  Vector3,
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

import sleepMan from '../../../../../assets/exported/characters/man/sleep-man.glb?url';
import sleepWoman from '../../../../../assets/exported/characters/woman/sleep-woman.glb?url';
import sleepChild from '../../../../../assets/exported/characters/child/sleep-child.glb?url';

import type { ResidentFigure } from './resident-figure';

const URLS: Record<ResidentFigure, string> = {
  man: manUrl,
  woman: womanUrl,
  child: childUrl,
};

const sleepUrls = { man: sleepMan, woman: sleepWoman, child: sleepChild };

const workUrls = Object.entries(
  import.meta.glob<string>(
    [
      '../../../../../assets/exported/characters/outfits/*.glb',
      '../../../../../assets/exported/production/forester-*.glb',
    ],
    {
      eager: true,
      query: '?url',
      import: 'default',
    },
  ),
).map(([path, url]) => [path.split('/').pop()!.slice(0, -4), url] as const);

const workModels = new WeakMap<Scene, Map<string, AssetContainer>>();

type Template = {
  sleep: AssetContainer;
  container: AssetContainer;
  height: number;
};

type ResidentMotion = {
  entries: InstantiatedEntries;
  idle: AnimationGroup;
  walk: AnimationGroup;
  figure: ResidentFigure;
  sleeper?: InstantiatedEntries;
  log?: Node;
  carry?: AnimationGroup;
  moving: boolean;
  carrying: boolean;
  seedling?: boolean;
  current: Appearance['animation'] | null;
  props: Map<string, Node>;
  clips: Map<string, AnimationGroup>;
  prop?: Appearance['heldProp'];
};

const requested = new WeakMap<Scene, Set<string>>();
export function readyWorkwear(scene: Scene, figure: ResidentFigure, outfit?: string) {
  if (!outfit || figure === 'child') return;
  const key = outfit + '-' + figure;
  const models = workModels.get(scene);
  if (models?.has(key)) return outfit;
  const url = workUrls.find(([id]) => id === key)?.[1];
  const seen = requested.get(scene);
  if (!url || !models || !seen || seen.has(key)) return;
  seen.add(key);
  void SceneLoader.LoadAssetContainerAsync('', url, scene)
    .then((container) => {
      if (
        scene.isDisposed ||
        !hasClip(container.animationGroups, 'idle') ||
        !hasClip(container.animationGroups, 'walk')
      ) {
        container.dispose();
        return;
      }
      for (const g of container.animationGroups) g.stop();
      models.set(key, container);
    })
    .catch((error) => console.warn('Workwear unavailable', key, error));
}

const templates = new Map<ResidentFigure, Template>();

/** Load the three resident GLBs once. Feet stay at local y = 0 and the face is +Z. */
export async function loadResidentFigures(scene: Scene): Promise<void> {
  const demo = import.meta.env.DEV
    ? new URLSearchParams(location.search).get('showcaseVillage')
    : null;
  const models = new Map<string, AssetContainer>();
  workModels.set(scene, models);
  requested.set(scene, new Set());
  const graphic =
    import.meta.env.DEV && new URLSearchParams(location.search).has('graphicShowcase');
  if (graphic || demo === '5' || demo === '6' || demo === '7' || demo === '9') {
    await Promise.all(
      workUrls
        .filter(([key]) => demo !== '5' || /^(builder|lumberjack)-/.test(key))
        .map(async ([key, url]) => {
          try {
            const container = await SceneLoader.LoadAssetContainerAsync('', url, scene);
            for (const group of container.animationGroups) group.stop();
            if (
              !hasClip(container.animationGroups, 'idle') ||
              !hasClip(container.animationGroups, 'walk')
            ) {
              container.dispose();
              return;
            }
            models.set(key, container);
          } catch (error) {
            console.warn('Using base resident for', key, error);
          }
        }),
    );
  }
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

    if (figure !== 'child') {
      const farmerUrl = workUrls.find(([id]) => id === 'farmer-' + figure)?.[1];
      if (farmerUrl) {
        const farmer = await SceneLoader.LoadAssetContainerAsync('', farmerUrl, scene);
        for (const group of farmer.animationGroups) group.stop();
        copyEatBerry(container, farmer);
        farmer.dispose();
      }
    }

    container.removeAllFromScene();
    const sleep = await SceneLoader.LoadAssetContainerAsync('', sleepUrls[figure], scene);
    for (const group of sleep.animationGroups) group.stop();
    templates.set(figure, { container, height, sleep });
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
  const key = parent.metadata?.outfit + '-' + figure;
  const source = workModels.get(parent.getScene())?.get(key) ?? template(figure).container;
  const entries = source.instantiateModelsToScene((name) => `${parent.name}/${name}`, false, {
    doNotInstantiate: true,
  });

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

  const log = entries.rootNodes
    .flatMap((node) => node.getDescendants())
    .find((node) => node.name.endsWith('/carried-log'));
  for (const node of entries.rootNodes.flatMap((node) => node.getDescendants())) {
    if (node.name.includes('/carried-')) node.setEnabled(false);
    if (node.name.endsWith('/carried-axe') || node.name.endsWith('/carried-hammer')) {
      faceHeldBladeForward(node);
    }
  }
  const motion: ResidentMotion = {
    props: new Map(
      entries.rootNodes
        .flatMap((n) => n.getDescendants())
        .filter((n) => n.name.includes('/carried-'))
        .map((n) => [n.name.split('/carried-').pop()!, n]),
    ),
    clips: new Map(entries.animationGroups.map((g) => [clipName(g), g])),
    log,
    carry: entries.animationGroups.find((group) => clipName(group) === 'carry-walk'),
    moving: false,
    carrying: false,
    entries,
    idle: clip(entries.animationGroups, 'idle'),
    walk: clip(entries.animationGroups, 'walk'),
    figure,
    current: null,
  };
  parent.metadata = { ...parent.metadata, motion };
  playResidentMotion(parent, false);
}

export function setCarriedLog(root: TransformNode, active: boolean, seedling = false): boolean {
  const motion = root.metadata?.motion as ResidentMotion | undefined;
  if (!motion?.log || !motion.carry) return false;
  if (motion.carrying !== active || !!motion.seedling !== seedling) {
    motion.seedling = seedling;
    motion.carrying = active;
    playResidentMotion(root, motion.moving, motion.current === 'outdoor-sleep');
  }
  return active;
}

// Some sleep exports include a 200 x 200 staging floor. It shares the
// terrain's depth when the sleeper is placed at foot height.
export function excludeSleepFloor(mesh: AbstractMesh): void {
  if (!/^sand(?:\.\d+)?$/.test(mesh.material?.name ?? '')) return;
  const half = mesh.getBoundingInfo().boundingBox.extendSize;
  if (half.y < 0.001 && half.x >= 50 && half.z >= 50) mesh.setEnabled(false);
}

export function playResidentMotion(root: TransformNode, moving: boolean, sleeping = false): void {
  const motion = root.metadata?.motion as ResidentMotion | undefined;

  if (motion === undefined) {
    return;
  }

  motion.moving = moving;
  const activity = root.metadata?.activity as
    Pick<Appearance, 'animation' | 'heldProp'> | undefined;
  const work = activity && motion.clips.has(activity.animation) && !moving ? activity : undefined;
  const next = sleeping
    ? 'outdoor-sleep'
    : motion.carrying
      ? 'carry-walk'
      : moving
        ? 'walk'
        : (work?.animation ?? 'idle');
  const prop =
    next === 'carry-walk'
      ? motion.seedling
        ? null
        : 'log'
      : next === 'outdoor-sleep'
        ? null
        : (work?.heldProp ?? null);
  if (motion.prop !== prop) {
    for (const [name, node] of motion.props) node.setEnabled(name === prop);
    motion.prop = prop;
  }

  if (motion.current === next) {
    if (next === 'carry-walk' && motion.carry) motion.carry.speedRatio = moving ? 1 : 0;
    return;
  }

  if (motion.current) motion.clips.get(motion.current)?.stop();
  motion.current = next;
  motion.log?.setEnabled(next === 'carry-walk' && !motion.seedling);
  motion.carry?.stop();
  motion.idle.stop();
  motion.walk.stop();
  if (next === 'outdoor-sleep' && !motion.sleeper) {
    motion.sleeper = template(motion.figure).sleep.instantiateModelsToScene(
      (name) => `${root.name}/${name}`,
      false,
      { doNotInstantiate: true },
    );
    for (const node of motion.sleeper.rootNodes) {
      node.parent = root;
      for (const mesh of node.getChildMeshes()) excludeSleepFloor(mesh);
    }
    for (const mesh of root.getChildMeshes(false)) {
      if (mesh.name.includes('/sleep-z-')) {
        mesh.rotationQuaternion = null;
        mesh.rotation.setAll(0);
        mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
      }
    }
  }
  for (const node of motion.entries.rootNodes) node.setEnabled(!sleeping);
  if (motion.sleeper) {
    for (const node of motion.sleeper.rootNodes) node.setEnabled(sleeping);
    for (const group of motion.sleeper.animationGroups) {
      if (sleeping) group.start(true);
      else group.stop();
    }
  }
  if (next === 'carry-walk') motion.carry?.start(true, moving ? 1 : 0);
  else if (next !== 'outdoor-sleep') motion.clips.get(next)?.start(true);
}

export function disposeResidentFigure(root: TransformNode): void {
  const motion = root.metadata?.motion as ResidentMotion | undefined;
  motion?.sleeper?.dispose();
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

/** Authored axe and hammer heads sit backward on the grip; turn the striking face toward the swing. */
function faceHeldBladeForward(node: Node): void {
  if (!(node instanceof TransformNode)) return;
  const flip = Quaternion.RotationAxis(Vector3.Up(), Math.PI);
  if (node.rotationQuaternion) node.rotationQuaternion.multiplyInPlace(flip);
  else node.rotate(Vector3.Up(), Math.PI);
}

/** Base figures ship idle/walk only. Reuse the authored eat clip and berries on the same rig. */
function copyEatBerry(target: AssetContainer, source: AssetContainer): void {
  if (target.animationGroups.some((group) => clipName(group) === 'eat-berry')) return;
  const eat = source.animationGroups.find((group) => clipName(group) === 'eat-berry');
  if (!eat) return;

  target.addAllToScene();
  source.addAllToScene();
  const nodes = new Map<string, Node>();
  for (const node of [...target.transformNodes, ...target.meshes]) nodes.set(node.name, node);

  const arm = target.transformNodes.find((node) => node.name === 'Arm.R');
  const berries = source.transformNodes.find((node) => node.name === 'carried-berries');
  if (arm && berries && !target.transformNodes.some((node) => node.name === 'carried-berries')) {
    const cloned = berries.clone('carried-berries', arm);
    if (cloned) {
      cloned.setEnabled(false);
      for (const child of cloned.getDescendants(false)) nodes.set(child.name, child);
      nodes.set(cloned.name, cloned);
      target.transformNodes.push(cloned);
      for (const mesh of cloned.getChildMeshes(false)) target.meshes.push(mesh);
    }
  }

  const clonedEat = eat.clone('eat-berry', (old) => nodes.get(old.name) ?? old);
  target.animationGroups.push(clonedEat);
  target.removeAllFromScene();
  source.removeAllFromScene();
}

function template(figure: ResidentFigure): Template {
  const found = templates.get(figure);

  if (found === undefined) {
    throw new Error(`Resident figure ${figure} is not loaded.`);
  }

  return found;
}

export type WorkRole =
  'fisher' | 'forester' | 'builder' | 'lumberjack' | 'sawmill' | 'farmer' | 'quarry-worker';
export type Appearance = {
  figure: ResidentFigure;
  outfit: WorkRole | null;
  animation:
    | 'idle'
    | 'walk'
    | 'outdoor-sleep'
    | 'carry-walk'
    | 'pick-up'
    | 'put-down'
    | 'hammer'
    | 'mine-rock'
    | 'chop-tree'
    | 'sawmill-work'
    | 'plant-sapling'
    | 'carry-sapling'
    | 'pick-up-sapling'
    | 'sow-seeds'
    | 'harvest-with-sickle'
    | 'eat-berry';
  heldProp:
    'hammer' | 'pickaxe' | 'log' | 'plank' | 'seed-bag' | 'axe' | 'sickle' | 'berries' | null;
};

/** Sample an independent resident at normalized time, including paused/replayed inspections. */
export function sampleAppearance(root: TransformNode, state: Appearance, phase: number) {
  const { figure, outfit, animation, heldProp } = state;
  if (figure === 'child' && outfit) throw new Error('Child cannot wear an adult uniform');
  if (
    !root.metadata?.motion ||
    root.metadata.figure !== figure ||
    root.metadata.outfit !== outfit
  ) {
    disposeResidentFigure(root);
    root.metadata = { figure, outfit };
    attachResidentFigure(root, figure, () => {});
    const motion = root.metadata.motion as ResidentMotion;
    root.metadata.props = new Map(
      motion.entries.rootNodes
        .flatMap((n) => n.getDescendants())
        .filter((n) => n.name.includes('/carried-'))
        .map((n) => [n.name.split('/carried-').pop(), n]),
    );
  }
  const motion = root.metadata.motion as ResidentMotion;
  const sleeping = animation === 'outdoor-sleep';
  if (root.metadata.action !== animation) {
    for (const group of motion.entries.animationGroups) group.stop();
    motion.current = null;
    playResidentMotion(root, animation === 'walk', sleeping);
    const groups = sleeping
      ? motion.sleeper!.animationGroups
      : motion.entries.animationGroups.filter((g) => clipName(g) === animation);
    if (!groups.length) throw new Error('Missing ' + figure + ' ' + outfit + ' ' + animation);
    if (!sleeping) for (const g of motion.entries.animationGroups) g.stop();
    for (const g of groups) {
      g.start(true);
      g.pause();
    }
    root.metadata.groups = groups;
    root.metadata.action = animation;
    root.metadata.prop = undefined;
  }
  if (root.metadata.prop !== heldProp) {
    const props = root.metadata.props as Map<string, Node>;
    if (heldProp && !props.has(heldProp)) throw new Error('Missing prop ' + heldProp);
    for (const [name, node] of props) node.setEnabled(name === heldProp);
    root.metadata.prop = heldProp;
  }
  for (const g of root.metadata.groups as AnimationGroup[])
    g.goToFrame(g.from + (g.to - g.from) * phase);
}
