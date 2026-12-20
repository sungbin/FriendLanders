import {
  MeshBuilder,
  Quaternion,
  Vector3,
  type TransformNode,
  type StandardMaterial,
} from '@babylonjs/core';

// All three resident rigs use centimetres before the character's root scale.
// Arms and leg segments are siblings, so their pivots must travel with the torso.
const ease = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};
function windowAt(t: number, a: number, b: number, c: number, d: number) {
  return ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));
}
export function mealTiming(seconds: number) {
  const t = seconds % 7.6;
  return {
    sit: windowAt(t, 0.18, 1.55, 6, 7.38),
    reach: windowAt(t, 0.3, 1.3, 6.1, 7.25),
    bite: windowAt(t, 1.96, 2.64, 2.96, 3.54) + windowAt(t, 4.08, 4.76, 5.08, 5.66),
    chew: (windowAt(t, 2.8, 3, 3.7, 4.05) + windowAt(t, 4.92, 5.12, 5.65, 5.96)) * Math.sin(17 * t),
  };
}
export function harvestTiming(seconds: number) {
  const t = seconds % 2.65;
  return {
    bend: windowAt(t, 0.12, 0.98, 1.68, 2.53),
    cut: windowAt(t, 0.89, 1.51, 1.69, 2.48),
    wind: windowAt(t, 0, 0.65, 0.9, 1.43),
  };
}

function rigOf(person: TransformNode) {
  const nodes = new Map(person.getChildTransformNodes().map((n) => [n.name.split('/').pop(), n]));
  function joint(name: string) {
    const n = nodes.get(name);
    if (!n) throw Error('Resident joint missing: ' + name);
    return n;
  }
  return joint;
}
type Rig = ReturnType<typeof rigOf>;
function set(n: TransformNode, x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0) {
  n.position.set(x, y, z);
  n.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, pitch, roll);
}
function legs(j: Rig, angle: number, shin: number) {
  const height = 6 + 12 * (Math.cos(shin) + Math.cos(angle));
  const shift = -12 * (Math.sin(angle) + Math.sin(shin));
  set(j('Pelvis'), 0, height, shift);
  for (const sign of [-1, 1]) {
    const side = sign === 1 ? '.L' : '.R',
      x = 7.6 * sign;
    set(j('Thigh' + side), x, height, shift, -angle);
    set(j('Shin' + side), x, 6 + 12 * Math.cos(shin), -12 * Math.sin(shin), -shin);
    set(j('Hem' + side), x, 6 + 4 * Math.cos(shin), -4 * Math.sin(shin), -shin);
    set(j('Foot' + side), x, 6, 0, Math.min(0, -shin) * 0.75);
  }
  return { height, shift };
}
function torso(
  j: Rig,
  child: boolean,
  height: number,
  shift: number,
  pitch: number,
  yaw: number,
  nod: number,
) {
  const rot = Quaternion.RotationYawPitchRoll(yaw, pitch, 0);
  set(j('Chest'), 0, height + 4, shift, pitch, yaw);
  set(j('Neck'), 0, child ? 16 : 19, 0, nod - pitch * 0.72, -yaw * 0.6);
  return (sign: number, armPitch: number, armYaw: number, spread = 0) => {
    const p = new Vector3(sign * 13, child ? 14 : 18, 0).applyRotationQuaternion(rot);
    set(
      j(sign === 1 ? 'Arm.L' : 'Arm.R'),
      p.x,
      p.y + height + 4,
      p.z + shift,
      armPitch,
      armYaw,
      spread,
    );
  };
}
export function seatedMeal(person: TransformNode, material: (hex: string) => StandardMaterial) {
  let current: unknown, j: Rig, bun: TransformNode;
  return (time: number, child: boolean) => {
    if (current !== person.metadata) {
      current = person.metadata;
      j = rigOf(person);
      const scene = person.getScene();
      const bread = MeshBuilder.CreateSphere(
        'bread',
        { diameterX: 17, diameterY: 12, diameterZ: 14, segments: 8 },
        scene,
      );
      bread.parent = j('Pelvis').parent;
      bread.material = material('#bf702c');
      bun = bread;
      for (let k = -1; k <= 1; k++) {
        const ridge = MeshBuilder.CreateSphere(
          'crust',
          { diameterX: 1.5, diameterY: 1.1, diameterZ: 6, segments: 5 },
          scene,
        );
        ridge.parent = bun;
        ridge.position.set(k * 3.6, 5.8 - k * k * 0.55, 0);
        ridge.rotation.y = -0.35;
        ridge.material = material('#ffe09a');
      }
    }
    const { sit, reach, bite, chew } = mealTiming(time);
    const fold = 4 * sit * (1 - sit);
    const { height, shift } = legs(j, 1.46 * sit + 0.45 * fold, 1.42 * sit - 0.88 * fold);
    const pitch = 0.14 * sit + 0.41 * fold + 0.055 * bite;
    const arm = torso(j, child, height, shift, pitch, 0, 0.12 * sit + 0.09 * bite + 0.035 * chew);
    const angle = reach * (1.13 + 0.64 * bite);
    for (const s of [-1, 1]) arm(s, -angle, -s * 0.48 * reach, -s * 0.09 * reach);
    const shoulder = height + 4 + (child ? 14 : 18) * Math.cos(pitch);
    bun.position.set(
      0,
      shoulder - 22 * Math.cos(angle) + 1.5,
      shift + (child ? 14 : 18) * Math.sin(pitch) + 22 * Math.sin(angle),
    );
    bun.scaling.setAll(
      ease((reach - 0.48) / 0.52) *
        (1 - 0.12 * ease(((time % 7.6) - 2.8) / 0.45) - 0.2 * ease(((time % 7.6) - 4.92) / 0.45)),
    );
    bun.setEnabled(reach > 0.48);
  };
}

export function reap(person: TransformNode) {
  let current: unknown, j: Rig;
  return (time: number) => {
    if (current !== person.metadata) {
      current = person.metadata;
      j = rigOf(person);
    }
    const { bend, wind, cut } = harvestTiming(time);
    const { height, shift } = legs(j, 0.76 * bend, -0.62 * bend);
    const arm = torso(j, false, height, shift, 0.11 + 0.65 * bend, 0.23 * wind - 0.27 * cut, 0.08);
    arm(1, -0.27 - 0.94 * bend, -0.24 * bend);
    const swing = 0.07 - 0.44 * wind + 0.86 * cut;
    arm(-1, -0.44 - 0.28 * wind + 0.06 * cut - 0.14 * bend, swing);
    const hand = j('Arm.R').rotationQuaternion!;
    const blade = j('carried-sickle');
    // Keep the sickle's cutting arc horizontal, turning the hook inward through the stems.
    blade.rotationQuaternion = hand
      .conjugate()
      .multiply(Quaternion.RotationYawPitchRoll(swing + 0.1, 1.84 + 0.33 * (1 - bend), 0))
      .multiply(Quaternion.RotationAxis(Vector3.Up(), Math.PI / 2));
  };
}
