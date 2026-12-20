import { MeshBuilder, TransformNode, Quaternion } from '@babylonjs/core';
import { addBox, type ModelContext } from './parts';

function oval(
  ctx: ModelContext,
  parent: TransformNode,
  name: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
) {
  const m = MeshBuilder.CreateSphere(
    name,
    { segments: 3, diameterX: w, diameterY: h, diameterZ: d },
    ctx.scene,
  );
  m.position.set(x, y, z);
  m.parent = parent;
  m.material = ctx.material(color);
  m.isPickable = false;
  return m;
}
export function trout(
  ctx: ModelContext,
  parent: TransformNode,
  x: number,
  y: number,
  z: number,
  size = 1,
) {
  const f = new TransformNode('river-trout', ctx.scene);
  f.parent = parent;
  f.position.set(x, y, z);
  f.scaling.setAll(size);
  oval(ctx, f, 'silver', -0.035, 0, 0, 0.375, 0.153, 0.115, '#badfd8');
  oval(ctx, f, 'trout-back', -0.035, 0.033, 0, 0.36, 0.105, 0.118, '#306976');
  for (const s of [-1, 1]) {
    oval(ctx, f, 'eye', -0.154, 0.01, 0.046 * s, 0.032, 0.032, 0.018, '#142d36');
    oval(ctx, f, 'tail', 0.173, 0.035 * s, 0, 0.144, 0.065, 0.04, '#db7845').rotation.z = 0.58 * s;
    oval(ctx, f, 'fin', -0.005, -0.013, 0.057 * s, 0.082, 0.043, 0.019, '#edaa57').rotation.z =
      -0.45;
  }
  return f;
}
function crate(ctx: ModelContext, parent: TransformNode, count: number) {
  const box = new TransformNode('catch', ctx.scene);
  box.parent = parent;
  const plank = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) =>
    addBox(ctx, 'cedar', box, w, h, d, x, y, z, c);
  plank(0.58, 0.035, 0.36, 0, 0.015, 0, '#744029');
  for (const side of [-1, 1]) {
    plank(0.045, 0.18, 0.36, 0.272 * side, 0.09, 0, '#98562d');
    for (let i = 0; i < 2; i++)
      plank(0.58, 0.057, 0.028, 0, 0.05 + i * 0.068, 0.173 * side, i ? '#d79343' : '#b67239');
    for (const end of [-1, 1]) plank(0.046, 0.18, 0.038, 0.248 * side, 0.09, 0.18 * end, '#713d25');
  }
  for (let i = 0; i < count; i++) {
    const f = trout(ctx, box, 0, 0.17 + 0.037 * i, (i - (count - 1) / 2) * 0.102);
    f.rotation.y = i % 2 ? Math.PI + 0.14 : -0.18;
    f.rotation.x = -0.42;
  }
  return box;
}
export function stockFish(ctx: ModelContext, owner: TransformNode, quantity: number) {
  const n = Math.min(8, quantity);
  if (owner.metadata?.fishCount === n || (!n && !owner.metadata?.fishRack)) return;
  owner.metadata?.fishRack?.dispose();
  const rack = new TransformNode('fish-market', ctx.scene);
  rack.parent = owner;
  owner.metadata = { ...owner.metadata, fishRack: rack, fishCount: n };
  rack.position.set(0.46, 0.1, -0.72);
  rack.scaling.setAll(0.84);
  for (let i = 0; i < n; i += 2) {
    const box = crate(ctx, rack, Math.min(2, n - i));
    box.position.y = (i / 2) * 0.247;
    box.rotation.y = (i / 2) % 2 ? 0.06 : -0.06;
  }
}
export function carryFish(ctx: ModelContext, root: TransformNode, loaded: boolean) {
  if (loaded && !root.metadata.catchBox) {
    const box = crate(ctx, root, 1);
    box.position.set(0, 0.34, 0.278);
    box.scaling.setAll(0.87);
    root.metadata.catchBox = box;
    const observer = ctx.scene.onAfterAnimationsObservable.add(() => {
      if (!box.isEnabled()) return;
      for (const arm of root.getChildTransformNodes().filter((n) => /\/Arm\.[LR]$/.test(n.name))) {
        const side = arm.name.endsWith('.L') ? 1 : -1;
        arm.rotationQuaternion = Quaternion.RotationYawPitchRoll(side * 0.17, -1.03, side * 0.06);
      }
    });
    box.onDisposeObservable.add(() => ctx.scene.onAfterAnimationsObservable.remove(observer));
  }
  root.metadata.catchBox?.setEnabled(loaded);
}

export function castRig(ctx: ModelContext, kit: TransformNode, root: TransformNode) {
  const rod = new TransformNode('bamboo-rod', ctx.scene);
  rod.parent = kit;
  for (let i = 0; i < 5; i++) {
    const w = 0.032 - i * 0.004;
    addBox(ctx, 'cane', rod, w, w, 0.25, 0, 0, i * 0.25, '#bd7234');
    addBox(ctx, 'joint', rod, w + 0.004, w + 0.004, 0.027, 0, 0, i * 0.25 + 0.103, '#543628');
  }
  const line = addBox(ctx, 'line', kit, 0.006, 1, 0.006, 0, 0, 0, '#e5eddf');
  const bob = oval(ctx, kit, 'cork', 0, 0, 0, 0.074, 0.109, 0.074, '#ee4425');
  oval(ctx, bob, 'stripe', 0, 0.012, 0, 0.079, 0.033, 0.079, '#fff7df');
  const hook = trout(ctx, kit, 0, 0, 0, 0.74);
  hook.rotation.z = -Math.PI / 2;
  const rings = [0, 1].map(() => {
    const r = MeshBuilder.CreateTorus(
      'ripple',
      { diameter: 1, thickness: 0.022, tessellation: 22 },
      ctx.scene,
    );
    r.parent = kit;
    r.material = ctx.material('#b4ece0');
    r.isPickable = false;
    return r;
  });
  const drops = Array.from({ length: 6 }, () =>
    oval(ctx, kit, 'spray', 0, 0, 0, 0.031, 0.06, 0.031, '#b4ece0'),
  );
  const arms = root.getChildTransformNodes().filter((n) => /\/Arm\.[LR]$/.test(n.name));
  const observer = ctx.scene.onAfterAnimationsObservable.add(() => {
    const t: number | undefined = root.metadata.activity?.castProgress;
    if (t === undefined || !kit.isEnabled()) return;
    const arc = Math.min(1, t / 0.22),
      pull = Math.max(0, (t - 0.76) / 0.24);
    const pitch = 0.38 + 1.19 * (1 - arc) ** 2 + 0.92 * pull + 0.034 * Math.sin(t * 22);
    const lift = 1.18 + 0.41 * pitch;
    for (const arm of arms) {
      const sign = arm.name.endsWith('.L') ? 1 : -1;
      arm.rotationQuaternion = Quaternion.RotationYawPitchRoll(-sign * 0.27, -lift, -sign * 0.3);
    }
    rod.position.set(0.045, 0.525 - 0.23 * Math.cos(lift), 0.235 * Math.sin(lift));
    rod.rotation.x = -pitch;
    const tip = rod.position.y + 1.125 * Math.sin(pitch),
      z = rod.position.z + 1.125 * Math.cos(pitch);
    const bite = Math.max(0, 1 - Math.abs(t - 0.725) * 25);
    const y = 0.047 + 0.017 * Math.sin(t * 40) - 0.054 * bite + (1 - arc) * 1.01 + pull * 0.73;
    line.position.set(0.045, (tip + y) / 2, z);
    line.scaling.y = Math.max(0.01, tip - y);
    bob.position.set(0.045, y, z);
    hook.setEnabled(pull > 0.08);
    hook.position.set(0.045, y - 0.11, z);
    hook.rotation.z = -Math.PI / 2 + 0.29 * Math.sin(39 * t);
    rings.forEach((r, i) => {
      r.setEnabled(t > 0.21 && t < 0.81);
      r.position.set(0.045, 0.023, z);
      r.scaling.setAll(0.12 + ((t * 3 + i * 0.5) % 1) * 0.4);
    });
    const splash = t < 0.5 ? (t - 0.2) * 9 : (t - 0.76) * 8;
    drops.forEach((d, i) => {
      d.setEnabled(splash > 0 && splash < 1);
      d.position.set(
        0.045 + 0.26 * splash * Math.cos(i * 1.047),
        0.03 + 1.12 * splash * (1 - splash),
        z + 0.26 * splash * Math.sin(i * 1.047),
      );
    });
  });
  kit.onDisposeObservable.add(() => ctx.scene.onAfterAnimationsObservable.remove(observer));
}
