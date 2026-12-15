import { PointerEventTypes, type Scene } from '@babylonjs/core';
import type {
  CommandResult,
  FacilityCheck,
  GridCoord,
  RoadCheck,
  Rotation,
  WorldView,
} from 'game-core';

import type { BuildHudView, BuildMode } from './build-hud';
import { worldToGrid } from './grid-coordinates';
import { selectionAt, type Selection } from './world-layout';
import type { WorldRenderer } from './world-view';

const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270];

export type PlacementActions = {
  queryWorld: () => WorldView;
  previewFacility: (anchor: GridCoord, rotation: Rotation) => FacilityCheck;
  previewRoad: (cell: GridCoord) => RoadCheck;
  placeFacility: (anchor: GridCoord, rotation: Rotation) => CommandResult;
  placeRoad: (cell: GridCoord) => CommandResult;
};

export class PlacementController {
  private mode: BuildMode = 'select';
  private rotation: Rotation = 0;
  private hovered: GridCoord | null = null;
  private selection: Selection = null;
  private notice = 'None';
  private readonly scene: Scene;
  private readonly actions: PlacementActions;
  private readonly renderer: WorldRenderer;
  private readonly updateHud: (view: BuildHudView) => void;

  constructor(
    scene: Scene,
    actions: PlacementActions,
    renderer: WorldRenderer,
    updateHud: (view: BuildHudView) => void,
  ) {
    this.scene = scene;
    this.actions = actions;
    this.renderer = renderer;
    this.updateHud = updateHud;
    this.scene.onPointerObservable.add((pointer) => {
      if (pointer.type === PointerEventTypes.POINTERMOVE) {
        this.hover();
        return;
      }

      if (pointer.type === PointerEventTypes.POINTERUP && pointer.event.button === 0) {
        this.confirm();
      }
    });
    this.refresh();
  }

  setMode(mode: BuildMode): void {
    this.mode = mode;
    this.refresh();
  }

  rotate(): void {
    const index = ROTATIONS.indexOf(this.rotation);
    const next = ROTATIONS[(index + 1) % ROTATIONS.length] ?? 0;
    this.rotation = next;
    this.refresh();
  }

  private hover(): void {
    this.hovered = this.pickCell();
    this.refresh();
  }

  private confirm(): void {
    const cell = this.pickCell();
    this.hovered = cell;

    if (cell === null) {
      this.refresh();
      return;
    }

    if (this.mode === 'select') {
      this.selection = selectionAt(this.actions.queryWorld(), cell.x, cell.y);
      this.notice = 'None';
      this.refresh();
      return;
    }

    const result =
      this.mode === 'facility'
        ? this.actions.placeFacility(cell, this.rotation)
        : this.actions.placeRoad(cell);
    this.notice = result.ok
      ? this.mode === 'facility'
        ? 'Placed ConstructionOrder'
        : 'Placed Road'
      : `Rejected: ${result.reason}`;
    this.refresh();
  }

  private pickCell(): GridCoord | null {
    const pick = this.scene.pick(this.scene.pointerX, this.scene.pointerY, (mesh) =>
      mesh.name.startsWith('terrain:'),
    );

    if (!pick.hit || pick.pickedPoint === null) {
      return null;
    }

    const view = this.actions.queryWorld();
    const cell = worldToGrid(pick.pickedPoint.x, pick.pickedPoint.z, view.cellSize);

    if (cell === null) {
      return null;
    }

    return cell;
  }

  private refresh(): void {
    const view = this.actions.queryWorld();
    const preview = this.preview();
    this.renderer.sync(
      view,
      preview.cells === null ? null : { cells: preview.cells, valid: preview.ok },
    );
    this.updateHud({
      mode: this.mode,
      rotation: this.rotation,
      cell: this.hovered === null ? 'Cell -' : `Cell ${this.hovered.x}, ${this.hovered.y}`,
      preview: preview.label,
      notice: this.notice,
      selection: selectionLabel(this.selection),
    });
  }

  private preview(): { ok: boolean; label: string; cells: readonly GridCoord[] | null } {
    if (this.hovered === null || this.mode === 'select') {
      return { ok: false, label: 'Preview -', cells: null };
    }

    if (this.mode === 'facility') {
      const check = this.actions.previewFacility(this.hovered, this.rotation);
      return {
        ok: check.ok,
        label: check.ok ? 'Preview ok' : `Preview rejected: ${check.reason}`,
        cells: check.cells,
      };
    }

    const check = this.actions.previewRoad(this.hovered);
    return {
      ok: check.ok,
      label: check.ok ? 'Preview ok' : `Preview rejected: ${check.reason}`,
      cells: [check.cell],
    };
  }
}

function selectionLabel(selection: Selection): string {
  if (selection === null) {
    return 'Selection: none';
  }

  if (selection.role === 'facility') {
    return `Selection: FacilityInstance ${selection.kind}`;
  }

  if (selection.role === 'order') {
    return `Selection: ConstructionOrder ${selection.kind}`;
  }

  return 'Selection: Road';
}
