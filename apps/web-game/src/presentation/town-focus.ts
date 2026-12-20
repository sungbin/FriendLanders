import {
  Color3,
  StandardMaterial,
  type Scene,
  type Material,
  type AbstractMesh,
} from '@babylonjs/core';
import type { GameSession } from '../application/game-session';

// Use separate materials: houses and workplaces may share a palette.
export function createFocus(scene: Scene) {
  const originals = new Map<AbstractMesh, Material>();
  const shades = new Map<Material, StandardMaterial>();
  return (active: boolean, state: ReturnType<GameSession['readState']>) => {
    const houses = new Set(state.stage.housingCatalog.map((h) => h.facilityKind));
    const homes = new Set(
      state.construction.facilities
        .filter((f) => houses.has(f.kind))
        .map((f) => 'facility:' + f.id),
    );
    for (const [mesh, material] of originals) {
      if (mesh.isDisposed() || !active) {
        if (!mesh.isDisposed()) mesh.material = material;
        originals.delete(mesh);
      }
    }
    if (!active) return;
    for (const mesh of scene.meshes) {
      if (mesh.isAnInstance || !mesh.material || originals.has(mesh)) continue;
      let node = mesh.parent;
      while (node?.parent) node = node.parent;
      const root = node?.name ?? mesh.name;
      if (!homes.has(root) && !/^(terrain|natural|road|tree|crop|forestry-yield):/.test(root))
        continue;
      const source = mesh.material;
      let gray = shades.get(source);
      if (!gray) {
        gray = new StandardMaterial('focus:' + source.name, scene);
        const c =
          source instanceof StandardMaterial
            ? source.diffuseColor
            : 'albedoColor' in source && source.albedoColor instanceof Color3
              ? source.albedoColor
              : Color3.Gray();
        const value = 0.24 + 0.61 * (0.21 * c.r + 0.72 * c.g + 0.07 * c.b);
        gray.diffuseColor = new Color3(value, value, value);
        gray.specularColor = Color3.Black();
        gray.alpha = source.alpha;
        gray.backFaceCulling = source.backFaceCulling;
        shades.set(source, gray);
      }
      originals.set(mesh, source);
      mesh.material = gray;
    }
  };
}
