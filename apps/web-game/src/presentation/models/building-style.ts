import {
  Mesh,
  MeshBuilder,
  StandardMaterial,
  Color3,
  PBRMaterial,
  TransformNode,
} from '@babylonjs/core';

// Local coordinates in the original building files, before fitting the model to its lot.
const roofs: Record<string, string[]> = {
  'simple-facility': ['#863F69', '#AA537B', '#B96787'],
  'test-mill': ['#754528', '#B26A34', '#CB8D4B'],
  farm: ['#72763A', '#959A42', '#B6B85B'],
};
const pads: Record<string, Record<string, [number, number, number]>> = {
  'builders-workshop': { 'input-plank': [-0.08, 1.64, 0.94], 'input-stone': [1.06, 1.64, 0.94] },
  'test-gather': { 'output-log': [0.12, 1.6, 1.41] },
  'test-mill': { 'input-log': [-0.12, -1.45, 1.24], 'output-plank': [1.23, 1.58, 1.24] },
  quarry: { 'output-stone': [0.57, 1.55, 1.44] },
  farm: { 'output-carrot': [0.84, 1.27, 0.76], 'output-wheat': [-0.84, 1.27, 0.76] },
};
export function styleBuilding(pivot: TransformNode, kind: string) {
  const colors = roofs[kind];
  const nodes = pivot.getChildTransformNodes();
  const mats = new Map<string, PBRMaterial>();
  for (const n of nodes) {
    const name = n.name.split('/').pop()!;
    if (
      kind === 'farm' &&
      /^(carrot-mature|wheat-mature|field-tilled|Post|Rail|detail)(\.|$)/.test(name)
    ) {
      if (!n.isDisposed()) n.dispose();
      continue;
    }
    const pad = pads[kind]?.[name];
    if (pad) {
      n.position.x = pad[0];
      n.position.z = pad[1];
      n.scaling.setAll(pad[2]);
    }
    if (kind === 'farm') {
      if (name === 'Lot') {
        n.scaling.set(1.2, 1, 1.2);
        n.position.z = 0.24;
      }
      if (name === 'pickup-point') n.position.set(0, 0, 1.68);
    }
  }
  if (kind === 'test-mill') {
    const root = nodes.find((n) => n.name.endsWith('/test-mill'));
    if (root) millSign(root);
  }
  if (!colors) return;
  for (const mesh of pivot.getChildMeshes()) {
    const name = mesh.name.split('/').pop()!;
    if (!/^(Shingle|Ridge)/.test(name)) continue;
    if (!(mesh instanceof Mesh)) continue;
    const src = mesh.material;
    if (!(src instanceof PBRMaterial)) continue;
    const hex =
      colors[
        name.startsWith('Ridge')
          ? 0
          : (({ red: 1, clay: 0, rust: 2, blue: 1, sky: 2, sea: 0 } as Record<string, number>)[
              src.name.split('/').pop()!
            ] ?? 1)
      ]!;
    let mat = mats.get(hex);
    if (!mat) {
      mat = src.clone(kind + hex)!;
      mat.albedoColor = Color3.FromHexString(hex).toLinearSpace();
      mats.set(hex, mat);
    }
    mesh.material = mat;
  }
  pivot.onDisposeObservable.add(() => mats.forEach((m) => m.dispose()));
}

// A steel saw blade on the front gable distinguishes the mill even in silhouette.
function millSign(root: TransformNode) {
  const scene = root.getScene();
  const steel = new StandardMaterial('mill-steel', scene),
    hub = new StandardMaterial('mill-hub', scene);
  steel.diffuseColor = Color3.FromHexString('#9DAFBA').scale(0.56);
  steel.specularColor = Color3.Black();
  hub.diffuseColor = Color3.FromHexString('#643718').scale(0.55);
  root.onDisposeObservable.add(() => {
    steel.dispose();
    hub.dispose();
  });
  const disc = MeshBuilder.CreateCylinder(
    'blade',
    { diameter: 0.61, height: 0.055, tessellation: 32 },
    scene,
  );
  disc.rotation.x = Math.PI / 2;
  const pieces = [disc];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const tooth = MeshBuilder.CreateBox(
      'tooth',
      { width: 0.13, height: 0.14, depth: 0.048 },
      scene,
    );
    tooth.position.set(0.298 * Math.cos(a), 0.298 * Math.sin(a), 0);
    tooth.rotation.z = a + 0.42;
    pieces.push(tooth);
  }
  const blade = Mesh.MergeMeshes(pieces, true)!;
  blade.parent = root;
  blade.material = steel;
  blade.position.set(0, 2.45, 1.79);
  const pin = MeshBuilder.CreateCylinder(
    'hub',
    { diameter: 0.23, height: 0.085, tessellation: 12 },
    scene,
  );
  pin.rotation.x = Math.PI / 2;
  pin.parent = root;
  pin.position.copyFrom(blade.position);
  pin.material = hub;
}
