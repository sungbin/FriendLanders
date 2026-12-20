import { TransformNode, MeshBuilder, StandardMaterial, Color3 } from '@babylonjs/core';
import { addBox, type ModelContext } from './parts';

// TODO(art): replace the procedural stone ring and flames with the finished campfire model.
export function campfireModel(
  ctx: ModelContext,
  parent: TransformNode,
  tint: string | null = null,
  alpha = 1,
) {
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const rock = addBox(
      ctx,
      'hearth',
      parent,
      0.18,
      0.12,
      0.16,
      0.36 * Math.sin(a),
      0.06,
      0.36 * Math.cos(a),
      tint ?? (i % 2 ? '#786862' : '#a89b86'),
      alpha,
    );
    rock.rotation.y = a;
  }
  for (const angle of [-0.72, 0.72]) {
    const log = addBox(
      ctx,
      'log',
      parent,
      0.54,
      0.1,
      0.12,
      0,
      angle < 0 ? 0.11 : 0.2,
      0,
      tint ?? '#733e25',
      alpha,
    );
    log.rotation.y = angle;
  }
  const flames = new TransformNode('flames', ctx.scene);
  flames.parent = parent;
  for (const i of [-1, 0, 1]) {
    const flame = MeshBuilder.CreateCylinder(
      'flame',
      { height: i ? 0.32 : 0.54, diameterBottom: i ? 0.19 : 0.28, diameterTop: 0, tessellation: 5 },
      ctx.scene,
    );
    flame.parent = flames;
    flame.position.set(i * 0.13, i ? 0.32 : 0.43, i ? 0.06 : 0);
    flame.rotation.z = -i * 0.24;
    const mat = new StandardMaterial('ember', ctx.scene);
    mat.disableLighting = true;
    mat.emissiveColor = Color3.FromHexString(i ? '#ff7324' : '#ffda58');
    flame.material = mat;
    flame.onDisposeObservable.add(() => mat.dispose());
  }
  flames.setEnabled(false);
  parent.metadata = { ...parent.metadata, flames };
  return flames;
}
