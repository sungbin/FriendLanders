import { MeshBuilder, TransformNode } from '@babylonjs/core';
import type { ModelContext } from './models/parts';
import { addBox } from './models/parts';
import type { WorldView } from 'game-core';

export function pondDetails(ctx: ModelContext, view: WorldView, water: Set<string>) {
  if (!water.size) return;
  const root = new TransformNode('terrain:pond-details', ctx.scene);
  root.position.y = 0.09;
  root.scaling.setAll(view.cellSize);
  const waves: TransformNode[] = [];
  for (const { x, y, terrainKind } of view.cells) {
    if (terrainKind !== 'water') continue;
    const seed = (x * 73 + y * 47 + x * y * 11) % 97;
    const side = (
      [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const
    ).find(([a, b]) => !water.has(x + a + ',' + (y + b)));
    if (side && seed % 4 === 1) {
      const [a, b] = side;
      for (let i = -1; i <= 1; i++) {
        const u = x + 0.5 + a * 0.39 + b * i * 0.09,
          v = y + 0.5 + b * 0.39 + a * i * 0.09,
          h = 0.24 + 0.08 * (i + 1);
        addBox(ctx, 'reed', root, 0.039, h, 0.039, u, h / 2, v, '#788343').rotation.z = i * 0.14;
        if (!i) addBox(ctx, 'rush', root, 0.07, 0.13, 0.07, u, h, v, '#934d27');
      }
    } else if (seed % 5 === 0) {
      for (let j = 0; j < 3; j++) {
        const pad = MeshBuilder.CreateCylinder(
          'pad',
          { diameter: 0.25 - j * 0.04, height: 0.014, tessellation: 7 },
          ctx.scene,
        );
        pad.position.set(x + 0.36 + j * 0.13, 0.01 + j * 0.003, y + 0.41 + (j % 2) * 0.21);
        pad.material = ctx.material(j === 0 ? '#849f3e' : '#adb94c');
        pad.parent = root;
        pad.isPickable = false;
      }
      addBox(ctx, 'flower', root, 0.085, 0.055, 0.085, x + 0.36, 0.045, y + 0.41, '#fff2c0');
    } else if (seed % 3 === 0) {
      const w = new TransformNode('glint', ctx.scene);
      w.parent = root;
      w.position.set(x + 0.5, 0.009, y + 0.5);
      waves.push(w);
      for (let i = 0; i < 2; i++)
        addBox(ctx, 'wave', w, 0.32 - i * 0.13, 0.006, 0.024, i * 0.13, 0, i * 0.085, '#8accbe');
    }
  }
  const observer = ctx.scene.onBeforeRenderObservable.add(() => {
    const time = performance.now() * 0.0015;
    waves.forEach((w, i) => {
      w.scaling.x = 0.56 + 0.44 * Math.sin(time + i * 2.2);
    });
  });
  root.onDisposeObservable.add(() => ctx.scene.onBeforeRenderObservable.remove(observer));
}
