import { MeshBuilder, NullEngine, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import { expect, it } from 'vitest';
import { excludeSleepFloor } from './resident-assets';

it('keeps the ground hidden after a second sleep without hiding small props', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const sleeper = new TransformNode('sleeper', scene);
    for (const [name, size, enabled] of [
      ['sand.001', 200, false],
      ['sand.002', 200, false],
      ['sand.001', 0.2, true],
      ['sleep-z', 0.25, true],
    ] as const) {
      const mesh = MeshBuilder.CreateGround(name, { width: size, height: size }, scene);
      mesh.material = new StandardMaterial(name, scene);
      mesh.parent = sleeper;
      excludeSleepFloor(mesh);
      sleeper.setEnabled(false);
      sleeper.setEnabled(true);
      expect(mesh.isEnabled()).toBe(enabled);
    }
  } finally {
    engine.dispose();
  }
});
