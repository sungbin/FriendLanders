import { PointerEventTypes, type Scene } from '@babylonjs/core';
import type {
  CommandResult,
  FacilityCheck,
  GridCoord,
  ResidentView,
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
  queryResidents: () => readonly ResidentView[];
  setDestination: (residentId: string, cell: GridCoord) => CommandResult;
};

export class PlacementController {
  private mode: BuildMode = 'select';
  private rotation: Rotation = 0;
  private hovered: GridCoord | null = null;
  private selection: Selection = null;
  private selectedResident: string | null = null;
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
    if (this.mode === 'move' && this.selectResidentMesh()) {
      return;
    }

    const cell = this.pickCell();
    this.hovered = cell;

    if (cell === null) {
      this.refresh();
      return;
    }

    if (this.mode === 'move') {
      this.commandMove(cell);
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
      this.actions.queryResidents(),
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
    if (this.mode === 'move') {
      return {
        ok: false,
        label: this.selectedResident === null ? 'Resident -' : `Resident ${this.selectedResident}`,
        cells: null,
      };
    }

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

  private commandMove(cell: GridCoord): void {
    const occupant = this.actions
      .queryResidents()
      .find(
        (resident) =>
          resident.x === cell.x && resident.y === cell.y && resident.id !== this.selectedResident,
      );

    if (occupant !== undefined) {
      this.selectedResident = occupant.id;
      this.notice = `Resident ${occupant.id}`;
      this.refresh();
      return;
    }

    if (this.selectedResident === null) {
      this.notice = 'Select a resident';
      this.refresh();
      return;
    }

    const result = this.actions.setDestination(this.selectedResident, cell);
    this.notice = result.ok ? 'Destination set' : `Rejected: ${result.reason}`;
    this.refresh();
  }

  private selectResidentMesh(): boolean {
    const pick = this.scene.pick(this.scene.pointerX, this.scene.pointerY, (mesh) =>
      mesh.name.startsWith('resident:'),
    );

    if (!pick.hit || pick.pickedMesh === null) {
      return false;
    }

    const id = pick.pickedMesh.name.slice('resident:'.length);

    if (id === '' || id === this.selectedResident) {
      return false;
    }

    this.selectedResident = id;
    this.notice = `Resident ${id}`;
    this.refresh();
    return true;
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
