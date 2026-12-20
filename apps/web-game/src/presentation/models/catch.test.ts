import { NullEngine, Scene, StandardMaterial, TransformNode, Mesh } from '@babylonjs/core';
import { it, expect } from 'vitest';
import { carryFish, stockFish, castRig } from './catch';
it('keeps stored fish independent from carried fish and removes depleted stacks', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const mat = new StandardMaterial('test', scene);
    const ctx = { scene, cast: () => {}, receive: false, material: () => mat };
    const store = new TransformNode('warehouse', scene);
    const worker = new Mesh('fisher', scene);
    worker.metadata = {};
    carryFish(ctx, worker, true);
    for (const n of [1, 6, 6, 11, 2, 0]) {
      stockFish(ctx, store, n);
      const visible = Math.min(n, 8);
      expect(store.getChildTransformNodes().filter((t) => t.name === 'catch')).toHaveLength(
        Math.ceil(visible / 2),
      );
      expect(store.getChildTransformNodes().filter((t) => t.name === 'river-trout')).toHaveLength(
        visible,
      );
      expect(worker.metadata.catchBox.isEnabled()).toBe(true);
    }
    carryFish(ctx, worker, false);
    expect(worker.metadata.catchBox.isEnabled()).toBe(false);
    const kit = new TransformNode('cast', scene);
    castRig(ctx, kit, worker);
    for (const t of [0.1, 0.5, 0.73, 0.94]) {
      worker.metadata.activity = { castProgress: t };
      scene.onAfterAnimationsObservable.notifyObservers(scene);
      expect(
        kit
          .getChildTransformNodes()
          .find((n) => n.name === 'river-trout')
          ?.isEnabled(),
      ).toBe(t > 0.8);
      expect(
        kit
          .getChildMeshes()
          .find((m) => m.name === 'ripple')
          ?.isEnabled(),
      ).toBe(t > 0.21 && t < 0.81);
    }
  } finally {
    engine.dispose();
  }
});
