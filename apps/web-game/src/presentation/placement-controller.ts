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

import { facingName, type BuildHudView, type BuildMode } from './build-hud';
import { worldToGrid } from './grid-coordinates';
import { selectionAt, type Selection } from './world-layout';
import type { BuildPreview, SceneChrome, WorldRenderer } from './world-view';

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
  managed = false;
  onFacilityPlaced?: (ok: boolean) => void;
  buildingKind = 'simple-facility';
  private mode: BuildMode = 'select';
  private rotation: Rotation = 0;
  private hovered: GridCoord | null = null;
  private pinnedCell: GridCoord | null = null;
  private selection: Selection = null;
  private selectedResident: string | null = null;
  private notice = 'None';
  private readonly destinations = new Map<string, GridCoord>();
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
      if (this.managed && (this.mode === 'select' || this.mode === 'road')) return;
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
    if (mode !== this.mode) this.notice = 'None';
    if (mode !== this.mode) {
      this.rotation = 0;
      this.hovered = null;
    }
    this.mode = mode;
    this.refresh();
  }

  leave() {
    if (this.mode === 'facility') {
      this.hovered = null;
      this.refresh();
    }
  }
  /** South door. A new building starts here, then R turns it clockwise. */
  resetFacing(): void {
    this.rotation = 0;
    this.refresh();
  }

  rotate(): void {
    if (this.mode !== 'facility') {
      return;
    }

    const index = ROTATIONS.indexOf(this.rotation);
    const next = ROTATIONS[(index + 1) % ROTATIONS.length] ?? 0;
    this.rotation = next;
    this.refresh();
  }

  /** Opens the move marker on a resident who is already walking. */
  showDestination(residentId: string, cell: GridCoord): void {
    this.selectedResident = residentId;
    this.destinations.set(residentId, { x: cell.x, y: cell.y });
    this.notice = `Resident ${residentId}`;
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
      this.pinnedCell = cell;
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
    if (this.managed && this.mode === 'facility') {
      this.onFacilityPlaced?.(result.ok);
      return;
    }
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
      this.previewState(preview),
      this.actions.queryResidents(),
      this.chrome(),
    );
    this.updateHud({
      mode: this.mode,
      rotation: this.rotation,
      cell: this.hovered === null ? 'Cell -' : `Cell ${this.hovered.x}, ${this.hovered.y}`,
      preview: preview.label,
      notice: this.notice,
      selection: selectionLabel(this.selection),
      facilityId: this.selection?.role === 'facility' ? this.selection.id : null,
      orderId: this.selection?.role === 'order' ? this.selection.id : null,
      residentId: this.selectedResident,
      hovered: this.hovered,
      selectedCell: this.pinnedCell,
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
      const result = check.ok ? 'Preview ok' : `Preview rejected: ${check.reason}`;
      return {
        ok: check.ok,
        label: `${result} · ${facingName(this.rotation)}`,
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

    if (result.ok) {
      this.destinations.set(this.selectedResident, { x: cell.x, y: cell.y });
    }

    this.refresh();
  }

  private selectResidentMesh(): boolean {
    const pick = this.scene.pick(this.scene.pointerX, this.scene.pointerY, (mesh) =>
      /^resident:[^:]+$/.test(mesh.name),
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

  private previewState(preview: {
    ok: boolean;
    label: string;
    cells: readonly GridCoord[] | null;
  }): BuildPreview | null {
    if (preview.cells === null || (this.mode !== 'facility' && this.mode !== 'road')) {
      return null;
    }

    return {
      cells: preview.cells,
      valid: preview.ok,
      kind: this.buildingKind,
      shape: this.mode === 'road' ? 'road' : 'order',
      rotation: this.rotation,
    };
  }

  private chrome(): SceneChrome {
    const saved =
      this.selectedResident === null ? undefined : this.destinations.get(this.selectedResident);
    const resident = this.actions
      .queryResidents()
      .find((item) => item.id === this.selectedResident);
    const arrived =
      saved !== undefined &&
      resident !== undefined &&
      resident.status === 'idle' &&
      resident.x === saved.x &&
      resident.y === saved.y;

    return {
      hovered: this.managed && this.mode === 'select' ? null : this.hovered,
      pinned: this.pinnedCell,
      showGrid: this.mode === 'facility' || this.mode === 'road',
      facilityId: this.selection?.role === 'facility' ? this.selection.id : null,
      orderId: this.selection?.role === 'order' ? this.selection.id : null,
      roadId: this.selection?.role === 'road' ? this.selection.id : null,
      residentId: this.selectedResident,
      destination: saved === undefined || arrived ? null : saved,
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
