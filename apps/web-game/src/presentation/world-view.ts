import {
  Color3,
  MeshBuilder,
  StandardMaterial,
  type AbstractMesh,
  type Scene,
} from '@babylonjs/core';
import type { GridCoord, ResidentView, WorldView } from 'game-core';

import { gridToWorld } from './grid-coordinates';
import { layoutPlaced, layoutPreview, layoutResidents, type WorldMarker } from './world-layout';

type Preview = {
  cells: readonly GridCoord[];
  valid: boolean;
};

const TERRAIN_COLORS: Record<string, string> = {
  ground: '#6b8f71',
  water: '#3d6f9a',
  restricted: '#8a7a55',
};

export class WorldRenderer {
  private readonly dynamic: AbstractMesh[] = [];
  private readonly materials = new Map<string, StandardMaterial>();
  private readonly scene: Scene;

  constructor(scene: Scene, view: WorldView) {
    this.scene = scene;
    this.buildTerrain(view);
    this.sync(view, null, []);
  }

  sync(view: WorldView, preview: Preview | null, residents: readonly ResidentView[]): void {
    for (const mesh of this.dynamic) {
      mesh.dispose();
    }

    this.dynamic.length = 0;
    const markers = layoutPlaced(view);
    markers.push(...layoutResidents(residents, view.cellSize));

    if (preview !== null) {
      markers.push(
        ...layoutPreview(preview.cells, preview.valid, view.cellSize).filter(
          (marker) =>
            marker.x >= 0 && marker.y >= 0 && marker.x < view.width && marker.y < view.height,
        ),
      );
    }

    for (const marker of markers) {
      this.dynamic.push(this.createMarker(marker, view.cellSize));
    }
  }

  updateResidents(residents: readonly ResidentView[], cellSize: number): void {
    const markers = layoutResidents(residents, cellSize);
    const names = new Set(markers.map((marker) => marker.name));

    for (let index = this.dynamic.length - 1; index >= 0; index -= 1) {
      const mesh = this.dynamic[index];

      if (mesh !== undefined && mesh.name.startsWith('resident:') && !names.has(mesh.name)) {
        mesh.dispose();
        this.dynamic.splice(index, 1);
      }
    }

    for (const marker of markers) {
      const existing = this.dynamic.find((mesh) => mesh.name === marker.name);

      if (existing === undefined) {
        this.dynamic.push(this.createMarker(marker, cellSize));
        continue;
      }

      existing.position.set(marker.worldX, marker.worldY, marker.worldZ);
    }
  }

  private buildTerrain(view: WorldView): void {
    for (const cell of view.cells) {
      const world = gridToWorld(cell.x, cell.y, view.cellSize);
      const mesh = MeshBuilder.CreateBox(
        `terrain:${cell.x}:${cell.y}`,
        { width: view.cellSize, depth: view.cellSize, height: 0.08 },
        this.scene,
      );
      mesh.position.set(world.x, 0.04, world.z);
      mesh.material = this.material(TERRAIN_COLORS[cell.terrainKind] ?? '#777777', 1);
      mesh.isPickable = true;
    }
  }

  private createMarker(marker: WorldMarker, cellSize: number): AbstractMesh {
    const color = markerColor(marker);
    const alpha = marker.role === 'preview' ? 0.45 : 1;
    const mesh =
      marker.role === 'resident'
        ? MeshBuilder.CreateSphere(marker.name, { diameter: cellSize * 0.42 }, this.scene)
        : marker.role === 'natural'
          ? MeshBuilder.CreateCylinder(
              marker.name,
              { height: marker.worldY * 2, diameter: cellSize * 0.28 },
              this.scene,
            )
          : MeshBuilder.CreateBox(
              marker.name,
              {
                width: cellSize * (marker.role === 'road' ? 0.72 : 0.9),
                depth: cellSize * (marker.role === 'road' ? 0.72 : 0.9),
                height: marker.worldY * 2,
              },
              this.scene,
            );

    const lift = marker.role === 'road' ? 0.08 : 0;
    mesh.position.set(marker.worldX, marker.worldY + lift, marker.worldZ);
    mesh.material = this.material(color, alpha);
    mesh.isPickable = marker.role === 'resident';
    return mesh;
  }

  private material(color: string, alpha: number): StandardMaterial {
    const key = `${color}:${alpha}`;
    const existing = this.materials.get(key);

    if (existing !== undefined) {
      return existing;
    }

    const material = new StandardMaterial(key, this.scene);
    const parsed = Color3.FromHexString(color);
    material.diffuseColor = parsed;
    material.specularColor = Color3.Black();

    if (alpha < 1) {
      material.alpha = alpha;
    }

    this.materials.set(key, material);
    return material;
  }
}

function markerColor(marker: WorldMarker): string {
  if (marker.role === 'preview') {
    return marker.valid === true ? '#3cba6a' : '#d04a4a';
  }

  if (marker.role === 'order') {
    return '#d98a4a';
  }

  if (marker.role === 'road') {
    return '#5c5c5c';
  }

  if (marker.role === 'natural') {
    return '#2f6b3a';
  }

  if (marker.role === 'resident') {
    return '#7eb6ff';
  }

  return '#c4a574';
}
