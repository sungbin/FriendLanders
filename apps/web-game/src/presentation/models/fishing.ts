import { castRig, trout } from './catch';
import { MeshBuilder, TransformNode } from '@babylonjs/core';
import type { EntityLayout } from '../world-layout';
import { addBox, type ModelContext } from './parts';
export function hut(
  ctx: ModelContext,
  parent: TransformNode,
  l: EntityLayout,
  water: Set<string>,
  tint: string | null,
  alpha: number,
) {
  const part = (
    id: string,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: string,
  ) => addBox(ctx, l.name + ':' + id, parent, w, h, d, x, y, z, tint ?? color, alpha);
  const oak = '#845132',
    gold = '#e4aa53',
    dark = '#593a28',
    cream = '#ffe5ac';
  const yaw = parent.rotation.y;
  parent.rotation.y = 0;
  const house = new TransformNode('cabin', ctx.scene);
  house.parent = parent;
  house.rotation.y = yaw;
  const wall = (...args: Parameters<typeof part>) => {
    const box = part(...args);
    box.parent = house;
    return box;
  };
  wall('plinth', 1.78, 0.14, 1.64, 0, 0.07, 0, dark);
  wall('wall', 1.55, 0.92, 1.42, 0, 0.58, 0, '#c28650');
  for (const x of [-0.73, 0.73]) {
    for (const z of [-0.69, 0.69]) wall('post', 0.13, 1, 0.14, x, 0.58, z, oak);
    wall('window', 0.32, 0.34, 0.05, x * 0.69, 0.62, -0.73, cream);
    wall('frame', 0.036, 0.36, 0.06, x * 0.69, 0.62, -0.74, dark);
    wall('sill', 0.39, 0.06, 0.11, x * 0.69, 0.43, -0.74, oak);
    wall('side', 0.08, 0.38, 0.45, x * 1.05, 0.64, 0, dark);
    wall('light', 0.09, 0.29, 0.35, x * 1.05, 0.64, 0, gold);
  }
  wall('door', 0.46, 0.72, 0.08, 0, 0.48, -0.73, dark);
  wall('step', 0.6, 0.08, 0.28, 0, 0.11, -0.85, oak);
  for (let i = 0; i < 6; i++) wall('gable', 1.56 - i * 0.25, 0.1, 1.42, 0, 1.06 + i * 0.09, 0, oak);
  for (const sign of [-1, 1])
    for (let i = 0; i < 4; i++) {
      wall(
        'tile',
        0.34,
        0.09,
        1.76,
        sign * (0.127 + i * 0.235),
        1.58 - i * 0.154,
        0,
        ['#245e59', '#32796a', '#358878', '#267269'][i]!,
      ).rotation.z = -sign * 0.58;
    }
  wall('ridge', 0.13, 0.13, 1.84, 0, 1.69, 0, '#1d524c');
  wall('sign', 0.84, 0.3, 0.1, 0, 1.09, -0.84, dark);
  wall('fish', 0.36, 0.15, 0.06, -0.055, 1.09, -0.91, cream);
  wall('tail', 0.13, 0.13, 0.06, 0.185, 1.09, -0.91, gold).rotation.z = 0.785;
  wall('eye', 0.04, 0.04, 0.02, -0.16, 1.11, -0.95, dark);
  if (!tint) {
    for (const side of [-1, 1]) {
      wall('rail', 0.058, 0.055, 1.28, side * 0.855, 0.89, 0, oak);
      for (let j = -2; j <= 2; j++)
        for (const tilt of [-1, 1])
          wall('net', 0.022, 0.62, 0.021, side * 0.86, 0.63, j * 0.175, '#d6b780').rotation.x =
            0.46 * tilt;
    }
    const hooks: TransformNode[] = [];
    for (const side of [-1, 1]) {
      const center = side * 0.505;
      for (const x of [center - 0.175, center + 0.175])
        wall('rack-post', 0.04, 0.55, 0.04, x, 0.32, -0.938, oak);
      wall('rack', 0.45, 0.04, 0.04, center, 0.59, -0.938, cream);
      for (const x of [center - 0.13, center, center + 0.13]) {
        const fish = trout(ctx, house, x, 0.425, -0.96, 0.62);
        fish.rotation.z = 1.56;
        fish.setEnabled(false);
        hooks.push(fish);
      }
    }
    parent.metadata = { ...parent.metadata, outputDisplay: { resourceId: 'fish', units: hooks } };
  }
  for (const x of [0.62, 0.77]) wall('float', 0.11, 0.2, 0.13, x, 0.84, -0.86, gold);
  for (const [dx, dy] of [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const) {
    const cell = l.cells.find((c) => water.has(c.x + dx + ',' + (c.y + dy)));
    if (!cell) continue;
    const x = cell.x + 0.5 - l.worldX / l.cellSize,
      z = cell.y + 0.5 - l.worldZ / l.cellSize;
    for (let i = 0; i < 7; i++)
      part(
        'deck',
        dx ? 0.15 : 0.84,
        0.08,
        dy ? 0.15 : 0.84,
        x + dx * (0.32 + i * 0.16),
        0.11,
        z + dy * (0.32 + i * 0.16),
        i % 2 ? oak : '#b37947',
      );
    for (const sign of [-1, 1])
      part(
        'pile',
        0.09,
        0.36,
        0.09,
        x + dx * 1.25 + dy * sign * 0.37,
        0.18,
        z + dy * 1.25 + dx * sign * 0.37,
        dark,
      );
    break;
  }
}
export function fishingGear(
  ctx: ModelContext,
  root: TransformNode,
  height: number,
  fisher: boolean,
  angle?: number,
) {
  let kit = root.metadata.fishingKit as TransformNode | undefined;
  if (!fisher) {
    kit?.setEnabled(false);
    return;
  }
  if (!kit) {
    kit = new TransformNode('fishing-kit', ctx.scene);
    kit.parent = root;
    root.metadata.fishingKit = kit;
    kit.scaling.setAll(height);
    for (const [diameter, y, h, color] of [
      [0.69, 0.97, 0.052, '#e1a34a'],
      [0.43, 1.05, 0.15, '#f5be5a'],
      [0.45, 1.01, 0.05, '#186962'],
    ] as const) {
      const hat = MeshBuilder.CreateCylinder(
        'straw',
        { diameter, height: h, tessellation: 10 },
        ctx.scene,
      );
      hat.parent = kit;
      hat.position.y = y;
      hat.material = ctx.material(color);
      hat.isPickable = false;
    }
    for (const m of root.getChildMeshes()) {
      const name = m.name.split('/').pop()!;
      if (/^(Tunic|Bell skirt|Trousers)/.test(name))
        m.material = ctx.material(root.metadata.figure === 'woman' ? '#207c79' : '#165e60');
      else if (/^(Boot|Sock)/.test(name)) m.material = ctx.material('#593c2a');
      else if (/^(Rolled cuff|Collar)/.test(name)) m.material = ctx.material('#e69a36');
    }
    for (let i = 0; i < 5; i++) {
      const band = MeshBuilder.CreateCylinder(
        'weave',
        { diameter: 0.292 + i * 0.014, height: 0.055, tessellation: 10 },
        ctx.scene,
      );
      band.parent = kit;
      band.position.set(0, 0.36 + i * 0.054, -0.21);
      band.material = ctx.material(i % 2 ? '#be7936' : '#965525');
      band.isPickable = false;
    }
    for (const x of [-0.09, 0.09])
      addBox(ctx, 'strap', kit, 0.027, 0.28, 0.025, x, 0.475, -0.345, '#694125');
    const rig = new TransformNode('cast', ctx.scene);
    rig.parent = kit;
    root.metadata.pole = rig;
    castRig(ctx, rig, root);
  }
  kit.setEnabled(true);
  root.metadata.pole.setEnabled(angle !== undefined);
  if (angle !== undefined) root.rotation.y = angle;
}
