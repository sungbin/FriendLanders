import { fireLit } from 'game-core';
import { campfireModel } from './models/campfire';
import { stockFish, carryFish } from './models/catch';
import { pondDetails } from './pond-details';
import { hut, fishingGear } from './models/fishing';
import { pondSurface } from './pond-surface';
import type { GameState } from 'game-core';
import { attachProp } from './models/scenery-props';
import type { Activity } from './resident-work';
import {
  Color3,
  HighlightLayer,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  Vector3,
  type AbstractMesh,
  Mesh,
  VertexData,
  type Scene,
  type ShadowGenerator,
} from '@babylonjs/core';
import type { GridCoord, ResidentView, Rotation, WorldView } from 'game-core';

import { syncHeldGoods, type HeldGood } from './carried-goods';
import { cropSignature, syncCropModel, type CropVisual } from './crop-visual';
import {
  syncPlantReservation,
  syncTreeModel,
  syncYieldModel,
  treeSignature,
  type TreeVisual,
} from './tree-visual';
import { gridToWorld } from './grid-coordinates';
import { attachStructure } from './models/facility-model';
import { attachNatural } from './models/natural-marker';
import { type ModelContext } from './models/parts';
import {
  setCarriedLog,
  readyWorkwear,
  attachResidentFigure,
  disposeResidentFigure,
  playResidentMotion,
  residentFigureHeight,
} from './models/resident-assets';
import { buildResident, type ResidentFigure } from './models/resident-figure';
import { attachRoad } from './models/road-tile';
import { releasePile, syncSlotPiles, type LivePile } from './models/stored-piles';
import { applyBuildingStock, usesPackedStock } from './models/stack-assets';
import type { BuildingStock } from './stock/building-stock';
import { slotStacks, type StoredSlotQuantity } from './resource-visual';
import { PALETTE, PREVIEW_ALPHA } from './palette';
import {
  layoutPlaced,
  layoutPreview,
  layoutResidents,
  previewValid,
  ROAD_TOP,
  TERRAIN_TOP,
  type EntityLayout,
  type ResidentLayout,
} from './world-layout';

export type BuildPreview = {
  kind?: string;
  cells: readonly GridCoord[];
  valid: boolean;
  shape: 'order' | 'road';
  rotation: Rotation;
};

export type SceneChrome = {
  hovered: GridCoord | null;
  pinned: GridCoord | null;
  showGrid: boolean;
  facilityId: string | null;
  orderId: string | null;
  roadId: string | null;
  residentId: string | null;
  destination: GridCoord | null;
};

const IDLE_CHROME: SceneChrome = {
  hovered: null,
  pinned: null,
  showGrid: false,
  facilityId: null,
  orderId: null,
  roadId: null,
  residentId: null,
  destination: null,
};

type EntityNode = {
  signature: string;
  node: TransformNode;
};

export class WorldRenderer {
  private readonly scene: Scene;
  private readonly shadows: ShadowGenerator;
  private readonly highlight: HighlightLayer;
  private readonly materials = new Map<string, StandardMaterial>();
  private readonly entities = new Map<string, EntityNode>();
  private readonly residents = new Map<string, Mesh>();
  private previewNode: EntityNode | null = null;
  private readonly hover: AbstractMesh;
  private readonly pinned: AbstractMesh;
  private readonly grid: AbstractMesh;
  private readonly nextRing: AbstractMesh;
  private readonly destination: TransformNode;
  private roads: readonly { x: number; y: number }[] = [];
  private activities: ReadonlyMap<string, Activity> = new Map();
  private outfits: ReadonlyMap<string, string> = new Map();
  private cellSize = 1;
  private plannedOrderId: string | null = null;
  private chrome: SceneChrome = IDLE_CHROME;
  private readonly slotPiles = new Map<string, LivePile>();
  private readonly heldTokens = new Map<string, { resourceId: string; meshes: Mesh[] }>();
  private readonly siteTokens = new Map<string, { resourceId: string; meshes: Mesh[] }>();
  private readonly productionTokens = new Map<string, { resourceId: string; meshes: Mesh[] }>();
  private readonly crops = new Map<string, { node: TransformNode; signature: string }>();
  private readonly trees = new Map<string, { node: TransformNode; signature: string }>();
  private readonly plantMarks = new Map<string, TransformNode>();
  private readonly forestryYields = new Map<string, { node: TransformNode; signature: string }>();
  private readonly figureOf: (id: string) => ResidentFigure;

  constructor(
    scene: Scene,
    view: WorldView,
    shadows: ShadowGenerator,
    residents: readonly ResidentView[],
    figureOf: (id: string) => ResidentFigure,
  ) {
    this.figureOf = figureOf;
    this.scene = scene;
    this.shadows = shadows;
    this.highlight = new HighlightLayer('select', scene);
    this.highlight.innerGlow = false;
    this.highlight.outerGlow = true;
    this.buildTerrain(view);
    this.grid = this.buildGrid(view);
    this.hover = this.buildHover(view.cellSize);
    this.pinned = this.buildPin(view.cellSize);
    this.nextRing = this.buildRing();
    this.destination = this.buildDestination();
    this.sync(view, null, residents, IDLE_CHROME);
  }

  sync(
    view: WorldView,
    preview: BuildPreview | null,
    residents: readonly ResidentView[],
    chrome: SceneChrome,
  ): void {
    this.roads = view.roads;
    this.cellSize = view.cellSize;
    this.chrome = chrome;
    this.syncEntities(layoutPlaced(view));
    this.syncResidents(layoutResidents(residents, view.cellSize, view.roads, this.outfits));
    this.syncPreview(view, preview);
    this.syncHover(chrome.hovered);
    this.syncPin(chrome.pinned);
    this.syncDestination(chrome.destination);
    this.syncNext(residents);
    this.grid.setEnabled(chrome.showGrid);
    this.applyHighlight();
  }

  updateResidents(
    residents: readonly ResidentView[],
    cellSize: number,
    outfits: ReadonlyMap<string, string> = new Map(),
    activities: ReadonlyMap<string, Activity> = new Map(),
  ): void {
    this.cellSize = cellSize;
    this.outfits = outfits;
    this.activities = activities;
    this.syncResidents(layoutResidents(residents, cellSize, this.roads, outfits));
    this.syncNext(residents);
  }

  /** The selected building order draws its finished model. Other sites stay unmarked by progress. */
  setPlannedOrder(orderId: string | null): void {
    this.plannedOrderId = orderId;
  }

  /** Facilities, orders, and roads. Preview and selection stay with the pointer sync. */
  syncPlaced(view: WorldView): void {
    this.roads = view.roads;
    this.cellSize = view.cellSize;
    this.syncEntities(layoutPlaced(view));
  }

  /** Site goods sit on the order. Progress does not change how the site looks. */
  updateConstruction(
    siteGoods: readonly { orderId: string; resourceId: string; quantity: number }[],
  ): void {
    const goods: HeldGood[] = siteGoods.map((good) => ({
      key: `site:${good.orderId}:${good.resourceId}`,
      resourceId: good.resourceId,
      parent: good.quantity > 0 ? (this.entities.get(`order:${good.orderId}`)?.node ?? null) : null,
      x: 0,
      y: 0.2,
      z: 0,
      scale: 1,
    }));
    syncHeldGoods(this.context(true), goods, this.siteTokens, (mesh) => {
      this.releaseMesh(mesh);
    });
  }

  /** Soil, growth, and field yield. Phase and progress come from the Core query. */
  updateCrops(plots: readonly (CropVisual & { id: string; x: number; y: number })[]): void {
    const seen = new Set<string>();

    for (const plot of plots) {
      seen.add(plot.id);
      const signature = cropSignature(plot);
      let entry = this.crops.get(plot.id);

      if (entry === undefined) {
        entry = { node: new TransformNode(`crop:${plot.id}`, this.scene), signature: '' };
        this.crops.set(plot.id, entry);
      }

      const world = gridToWorld(plot.x, plot.y, this.cellSize);
      entry.node.position.set(world.x, 0, world.z);

      if (entry.signature === signature) {
        continue;
      }

      this.clearCrop(entry.node);
      syncCropModel(this.context(true), entry.node, plot);
      entry.signature = signature;
    }

    for (const [id, entry] of this.crops) {
      if (seen.has(id)) {
        continue;
      }

      this.disposeNode(entry.node);
      this.crops.delete(id);
    }
  }

  /** Tree models and ground piles. Phase, progress, and fruit come from the Core query. */
  updateForestry(
    trees: readonly (TreeVisual & { id: string; x: number; y: number })[],
    yields: readonly { id: string; x: number; y: number; resourceId: string; quantity: number }[],
    reservations: readonly {
      taskId: string;
      x: number;
      y: number;
      speciesId?: string | null;
    }[] = [],
  ): void {
    const seenTrees = new Set<string>();

    for (const tree of trees) {
      seenTrees.add(tree.id);
      const signature = treeSignature(tree);
      let entry = this.trees.get(tree.id);

      if (entry === undefined) {
        entry = { node: new TransformNode(`tree:${tree.id}`, this.scene), signature: '' };
        this.trees.set(tree.id, entry);
      }

      const world = gridToWorld(tree.x, tree.y, this.cellSize);
      entry.node.position.set(world.x, 0, world.z);

      if (entry.signature !== signature) {
        this.clearCrop(entry.node);
        syncTreeModel(this.context(true), entry.node, tree);
        entry.signature = signature;
      }
    }

    for (const [id, entry] of this.trees) {
      if (seenTrees.has(id)) {
        continue;
      }

      this.disposeNode(entry.node);
      this.trees.delete(id);
    }

    const seenYields = new Set<string>();

    for (const pile of yields) {
      seenYields.add(pile.id);
      const signature = `${pile.resourceId}:${pile.quantity}`;
      let entry = this.forestryYields.get(pile.id);

      if (entry === undefined) {
        entry = { node: new TransformNode(`forestry-yield:${pile.id}`, this.scene), signature: '' };
        this.forestryYields.set(pile.id, entry);
      }

      const world = gridToWorld(pile.x, pile.y, this.cellSize);
      entry.node.position.set(world.x, 0, world.z);

      if (entry.signature !== signature) {
        this.clearCrop(entry.node);
        syncYieldModel(this.context(true), entry.node, pile.resourceId, pile.quantity);
        entry.signature = signature;
      }
    }

    for (const [id, entry] of this.forestryYields) {
      if (seenYields.has(id)) {
        continue;
      }

      this.disposeNode(entry.node);
      this.forestryYields.delete(id);
    }

    const seenMarks = new Set<string>();

    for (const site of reservations) {
      seenMarks.add(site.taskId);
      let node = this.plantMarks.get(site.taskId);

      if (node === undefined) {
        node = new TransformNode(`plant-reservation:${site.taskId}`, this.scene);
        this.plantMarks.set(site.taskId, node);
        syncPlantReservation(this.context(false), node, site.speciesId ?? null);
      }

      const world = gridToWorld(site.x, site.y, this.cellSize);
      node.position.set(world.x, 0, world.z);
    }

    for (const [id, node] of this.plantMarks) {
      if (seenMarks.has(id)) {
        continue;
      }

      this.disposeNode(node);
      this.plantMarks.delete(id);
    }
  }

  /** Input and finished goods sitting on a production facility. */
  updateProduction(
    goods: readonly {
      facilityId: string;
      resourceId: string;
      quantity: number;
      role: 'input' | 'output';
    }[],
  ): void {
    const held: HeldGood[] = goods.map((good) => ({
      key: `production:${good.role}:${good.facilityId}:${good.resourceId}`,
      resourceId: good.resourceId,
      parent:
        good.quantity > 0 ? (this.entities.get(`facility:${good.facilityId}`)?.node ?? null) : null,
      x: good.role === 'input' ? -0.2 : 0.2,
      y: 0.35,
      z: 0,
      scale: 1,
    }));
    syncHeldGoods(this.context(true), held, this.productionTokens, (mesh) => {
      this.releaseMesh(mesh);
    });
  }

  private beds = new Map<string, { node: TransformNode; model: string }>();
  private bundles = new Map<string, TransformNode>();
  updateNursery(state: GameState) {
    const now = (state.time.day - 1) * state.stage.ticksPerDay + state.time.minuteOfDay;
    const visible = new Set<string>();
    for (const p of state.nursery?.pots ?? []) {
      const duration =
        state.stage.treeCatalog.find((t) => t.speciesId === p.speciesId)?.growthGameMinutes ?? 1;
      const model =
        p.phase === 'empty'
          ? 'bed-empty'
          : p.phase === 'ready'
            ? 'bed-ready'
            : now - (p.sownAt ?? now) < duration / 2
              ? 'bed-seeded'
              : 'bed-sprout';
      visible.add(p.id);
      const old = this.beds.get(p.id);
      if (old?.model === model) continue;
      if (old) this.disposeNode(old.node);
      const node = new TransformNode(p.id, this.scene);
      const at = gridToWorld(p.x, p.y, this.cellSize);
      node.position.set(at.x, 0, at.z);
      attachProp(this.context(true), node, model, 0.82 * this.cellSize, TERRAIN_TOP);
      this.beds.set(p.id, { node, model });
    }
    for (const [id, bed] of this.beds)
      if (!visible.has(id)) {
        this.disposeNode(bed.node);
        this.beds.delete(id);
      }
    const loads = new Set((state.nursery?.carries ?? []).map((c) => 'resident:' + c.residentId));
    for (const [id, node] of this.bundles)
      if (!loads.has(id) || node.parent !== this.residents.get(id)) {
        if (!node.isDisposed()) this.disposeNode(node);
        this.bundles.delete(id);
      }
    for (const id of loads) {
      const owner = this.residents.get(id);
      if (!owner || this.bundles.has(id)) continue;
      const node = new TransformNode(id + ':seedling', this.scene);
      attachProp(this.context(true), node, 'root-ball', 0.42, 0);
      node.parent = owner;
      node.position.set(0, 0.4, 0.32);
      this.bundles.set(id, node);
    }
  }

  /** Source stock and a resident's load. Quantity 0 removes only that token. */
  updateGatherGoods(
    sources: readonly { id: string; resourceId: string; quantity: number }[],
    carries: readonly { residentId: string; resourceId: string; quantity: number }[],
  ): void {
    const goods: HeldGood[] = [];

    for (const source of sources) {
      goods.push({
        key: `source:${source.id}`,
        resourceId: source.resourceId,
        parent:
          source.quantity > 0 ? (this.entities.get(`natural:${source.id}`)?.node ?? null) : null,
        x: 0.28,
        y: 0.24,
        z: 0.1,
        scale: 1.4,
      });
    }

    const logs = new Set(
      carries
        .filter((item) => item.quantity > 0 && item.resourceId === 'wood')
        .map((item) => 'resident:' + item.residentId),
    );
    const catches = new Set(
      carries
        .filter((c) => c.resourceId === 'fish' && c.quantity > 0)
        .map((c) => 'resident:' + c.residentId),
    );
    const carriedByRig = new Set<string>();
    for (const [name, root] of this.residents) {
      const loaded = catches.has(name);
      carryFish(this.context(false), root, loaded);
      if (
        setCarriedLog(
          root,
          loaded || logs.has(name) || this.bundles.has(name),
          loaded || this.bundles.has(name),
        )
      )
        carriedByRig.add(name);
    }
    for (const carry of carries) {
      if (carry.resourceId === 'fish') continue;
      if (carry.resourceId === 'wood' && carriedByRig.has('resident:' + carry.residentId)) continue;
      goods.push({
        key: `carry:${carry.residentId}`,
        resourceId: carry.resourceId,
        parent:
          carry.quantity > 0 ? (this.residents.get(`resident:${carry.residentId}`) ?? null) : null,
        x: 0.18,
        y: 0.46,
        z: 0.3,
        scale: 1.8,
      });
    }

    syncHeldGoods(this.context(true), goods, this.heldTokens, (mesh) => {
      this.releaseMesh(mesh);
    });
  }

  /** Show the authored stack tier for each building. Empty slots stay hidden. */
  updateCampfires(s: GameState) {
    for (const [name, entity] of this.entities) {
      const flames = entity.node.metadata?.flames as TransformNode | undefined;
      if (!flames) continue;
      const f = s.campfires?.find((x) => name === 'facility:' + x.id);
      flames.setEnabled(!!f && fireLit(s, f));
      if (!f || !fireLit(s, f)) continue;
      for (const seat of f.seats) {
        const actor = this.residents.get('resident:' + seat.id);
        const guest = s.residents.find((r) => r.id === seat.id);
        if (actor && guest?.status === 'idle')
          actor.rotation.y = Math.atan2(
            entity.node.position.x - actor.position.x,
            entity.node.position.z - actor.position.z,
          );
      }
    }
  }
  updateBuildingStock(reports: readonly BuildingStock[]): void {
    for (const [name, entity] of this.entities) {
      if (!name.startsWith('facility:')) {
        continue;
      }

      const facilityId = name.slice('facility:'.length);
      const report = reports.find((item) => item.facilityId === facilityId);
      const display = entity.node.metadata?.outputDisplay as
        { resourceId: string; units: TransformNode[] } | undefined;
      if (display) {
        const quantity =
          report?.lines.find((l) => l.role === 'output' && l.resourceId === display.resourceId)
            ?.quantity ?? 0;
        display.units.forEach((unit, index) => unit.setEnabled(index < quantity));
      }
      applyBuildingStock(entity.node, report?.lines ?? [], report?.capacityVolume ?? undefined);
    }
  }

  /** Draw each occupied slot on its own facility. Unchanged piles keep their meshes. */
  updateStoredGoods(slots: readonly StoredSlotQuantity[]): void {
    const stacks = slotStacks(slots.filter((s) => s.resourceId !== 'fish'));
    let changed = false;

    for (const [name, entity] of this.entities) {
      if (!name.startsWith('facility:')) {
        continue;
      }

      const facilityId = name.slice('facility:'.length);
      stockFish(
        this.context(false),
        entity.node,
        slots.reduce(
          (n, s) => (s.facilityId === facilityId && s.resourceId === 'fish' ? n + s.quantity : n),
          0,
        ),
      );
      const mine = usesPackedStock(entity.node)
        ? []
        : stacks.filter((stack) => stack.facilityId === facilityId);

      if (
        syncSlotPiles(this.context(true), entity.node, name, mine, this.slotPiles, (mesh) => {
          this.releaseMesh(mesh);
        })
      ) {
        changed = true;
      }
    }

    if (changed) {
      this.applyHighlight();
    }
  }

  private syncEntities(layouts: readonly EntityLayout[]): void {
    const wanted = new Set(layouts.map((layout) => layout.name));

    for (const name of [...this.entities.keys()]) {
      if (wanted.has(name)) {
        continue;
      }

      const existing = this.entities.get(name);

      if (existing !== undefined) {
        this.dropPiles(name);
        this.disposeNode(existing.node);
        this.entities.delete(name);
      }
    }

    for (const layout of layouts) {
      const reveal = this.revealed(layout);
      const drawn = reveal ? { ...layout, role: 'facility' as const } : layout;
      const signature = entitySignature(drawn) + (reveal ? '|planned' : '');
      const existing = this.entities.get(layout.name);

      if (existing !== undefined && existing.signature === signature) {
        existing.node.position.set(layout.worldX, TERRAIN_TOP, layout.worldZ);
        continue;
      }

      if (existing !== undefined) {
        this.dropPiles(layout.name);
        this.disposeNode(existing.node);
        this.entities.delete(layout.name);
      }

      const node = new TransformNode(layout.name, this.scene);
      node.position.set(layout.worldX, TERRAIN_TOP, layout.worldZ);
      this.attach(node, drawn, null, 1, true);
      this.entities.set(layout.name, { signature, node });
    }
  }

  private revealed(layout: EntityLayout): boolean {
    return (
      this.plannedOrderId !== null &&
      layout.role === 'order' &&
      layout.kind !== 'road' &&
      layout.name === `order:${this.plannedOrderId}`
    );
  }

  private syncResidents(layouts: readonly ResidentLayout[]): void {
    const wanted = new Set(layouts.map((layout) => layout.name));

    for (const name of [...this.residents.keys()]) {
      if (wanted.has(name)) {
        continue;
      }

      const existing = this.residents.get(name);

      if (existing !== undefined) {
        this.disposeMesh(existing);
        this.residents.delete(name);
      }
    }

    for (const layout of layouts) {
      let root = this.residents.get(layout.name);

      const figure = this.figureOf(layout.id);
      const outfit =
        layout.outfit === 'fisher' ? 'fisher' : readyWorkwear(this.scene, figure, layout.outfit);

      if (root === undefined || root.metadata?.figure !== figure) {
        if (root !== undefined) {
          this.disposeMesh(root);
        }

        root = buildResident(this.context(true), layout.name, residentFigureHeight(figure));
        root.rotation.y = Math.PI;
        root.metadata = { figure, outfit };
        attachResidentFigure(root, figure, this.context(true).cast);
        this.residents.set(layout.name, root);
      }

      root.position.set(layout.worldX, layout.worldY, layout.worldZ);

      if (layout.yaw !== null) {
        root.rotation.y = layout.yaw;
      }

      const pose = layout.pose ?? (layout.moving ? 'walk' : 'idle');
      if (root.metadata?.outfit !== outfit) {
        root.metadata.fishingKit?.dispose();
        root.metadata.fishingKit = undefined;
        for (const child of root.getChildMeshes(false)) {
          if (!child.name.startsWith(root.name + '/')) continue;
          this.shadows.removeShadowCaster(child);
          if (child.getClassName() === 'Mesh') this.highlight.removeMesh(child as Mesh);
        }
        disposeResidentFigure(root);
        root.metadata = { ...root.metadata, outfit };
        attachResidentFigure(root, figure, this.context(true).cast);
      }
      root.metadata.activity = pose === 'idle' ? this.activities.get(layout.id) : undefined;
      fishingGear(
        this.context(false),
        root,
        residentFigureHeight(figure),
        layout.outfit === 'fisher' && pose !== 'outdoor-sleep',
        root.metadata.activity?.castAngle,
      );
      this.applyPresence(root, pose);
    }
  }

  /**
   * Mesh, shadow, and picking follow the pose. Indoor sleep disables them.
   */
  private applyPresence(root: Mesh, pose: 'hidden' | 'walk' | 'idle' | 'outdoor-sleep'): void {
    const hidden = pose === 'hidden';
    root.setEnabled(!hidden);
    root.isPickable = !hidden;
    playResidentMotion(root, pose === 'walk', pose === 'outdoor-sleep');
    root.metadata = {
      ...(root.metadata ?? {}),
      presence: pose,
    };

    for (const mesh of root.getChildMeshes(false)) {
      mesh.isPickable = false;

      if (hidden || !mesh.isEnabled() || mesh.name.includes('/sleep-z-')) {
        this.shadows.removeShadowCaster(mesh);
        this.highlight.removeMesh(mesh as Mesh);
      } else {
        this.shadows.addShadowCaster(mesh);
      }
    }
  }

  /** Counts taken from the meshes. Callers must not copy these from Core sleep. */
  readPresence(): {
    rendered: number;
    pickable: number;
    animations: { id: string; clip: string }[];
  } {
    const animations: { id: string; clip: string }[] = [];
    let rendered = 0;
    let pickable = 0;

    for (const [name, root] of this.residents) {
      const id = name.startsWith('resident:') ? name.slice('resident:'.length) : name;
      const enabled = root.isEnabled();
      const clip = typeof root.metadata?.presence === 'string' ? root.metadata.presence : 'idle';

      if (enabled) {
        rendered += 1;
      }

      if (enabled && root.isPickable) {
        pickable += 1;
      }

      animations.push({ id, clip });
    }

    return { rendered, pickable, animations };
  }

  private syncPreview(view: WorldView, preview: BuildPreview | null): void {
    const existing = this.previewNode;

    if (preview === null) {
      if (existing !== null) {
        this.disposeNode(existing.node);
        this.previewNode = null;
      }

      return;
    }

    const cells = preview.cells.filter(
      (cell) => cell.x >= 0 && cell.y >= 0 && cell.x < view.width && cell.y < view.height,
    );
    const layout = layoutPreview(
      cells,
      preview.valid,
      view.cellSize,
      preview.shape,
      preview.rotation,
      view.roads,
    );

    if (layout === null) {
      if (existing !== null) {
        this.disposeNode(existing.node);
        this.previewNode = null;
      }

      return;
    }

    if (preview.kind && preview.shape === 'order') {
      layout.kind = preview.kind;
      layout.role = 'facility';
    }
    const signature = `preview|${entitySignature(layout)}|${preview.valid}`;

    if (existing !== null && existing.signature === signature) {
      existing.node.position.set(layout.worldX, TERRAIN_TOP, layout.worldZ);
      return;
    }

    if (existing !== null) {
      this.disposeNode(existing.node);
    }

    const node = new TransformNode('preview', this.scene);
    node.position.set(layout.worldX, TERRAIN_TOP, layout.worldZ);
    const tint = previewValid(layout) ? PALETTE.previewOk : PALETTE.previewBad;
    this.attach(node, layout, tint, PREVIEW_ALPHA, false);
    if (!preview.valid)
      for (const mesh of node.getChildMeshes()) {
        mesh.renderOverlay = true;
        mesh.overlayColor = Color3.FromHexString('#d93c2c');
        mesh.overlayAlpha = 0.6;
      }
    this.previewNode = { signature, node };
  }

  private attach(
    node: TransformNode,
    layout: EntityLayout,
    tint: string | null,
    alpha: number,
    shadows: boolean,
  ): void {
    const ctx = this.context(shadows);

    if (layout.role === 'order' && layout.kind === 'road') {
      attachRoad(
        ctx,
        node,
        {
          ...layout,
          role: 'road',
          links: { north: false, south: false, east: false, west: false },
        },
        '#d8a756',
        0.65,
      );
      return;
    }
    if (layout.role === 'road') {
      attachRoad(ctx, node, layout, tint, alpha);
      return;
    }

    if (layout.role === 'natural') {
      attachNatural(ctx, node, layout, tint, alpha);
      return;
    }

    if (layout.kind === 'campfire' && layout.role !== 'order') {
      campfireModel(ctx, node, tint, alpha);
      return;
    }
    if (layout.kind === 'fishing-hut' && layout.role !== 'order')
      return hut(ctx, node, layout, this.water, tint, alpha);
    attachStructure(ctx, node, layout, tint, alpha);
  }

  private syncHover(cell: GridCoord | null): void {
    this.placeMarker(this.hover, cell, 0.02);
  }

  private syncPin(cell: GridCoord | null): void {
    this.placeMarker(this.pinned, cell, 0.035);
  }

  private placeMarker(mesh: AbstractMesh, cell: GridCoord | null, lift: number): void {
    if (cell === null) {
      mesh.setEnabled(false);
      return;
    }

    const world = gridToWorld(cell.x, cell.y, this.cellSize);
    const onRoad = this.roads.some((road) => road.x === cell.x && road.y === cell.y);
    mesh.position.set(world.x, (onRoad ? ROAD_TOP : TERRAIN_TOP) + lift, world.z);
    mesh.setEnabled(true);
  }

  private syncDestination(cell: GridCoord | null): void {
    if (cell === null) {
      this.destination.setEnabled(false);
      return;
    }

    const world = gridToWorld(cell.x, cell.y, this.cellSize);
    const onRoad = this.roads.some((road) => road.x === cell.x && road.y === cell.y);
    this.destination.position.set(world.x, onRoad ? ROAD_TOP : TERRAIN_TOP, world.z);
    this.destination.setEnabled(true);
  }

  private syncNext(residents: readonly ResidentView[]): void {
    const selected = residents.find((resident) => resident.id === this.chrome.residentId);

    if (
      selected === undefined ||
      selected.status !== 'moving' ||
      selected.nextX === null ||
      selected.nextY === null
    ) {
      this.nextRing.setEnabled(false);
      return;
    }

    const world = gridToWorld(selected.nextX, selected.nextY, this.cellSize);
    const onRoad = this.roads.some(
      (road) => road.x === selected.nextX && road.y === selected.nextY,
    );
    this.nextRing.position.set(world.x, (onRoad ? ROAD_TOP : TERRAIN_TOP) + 0.03, world.z);
    this.nextRing.setEnabled(true);
  }

  private applyHighlight(): void {
    this.highlight.removeAllMeshes();
    const names = [
      this.chrome.facilityId === null ? null : `facility:${this.chrome.facilityId}`,
      this.chrome.orderId === null ? null : `order:${this.chrome.orderId}`,
      this.chrome.roadId === null ? null : `road:${this.chrome.roadId}`,
    ];

    for (const name of names) {
      if (name === null) {
        continue;
      }

      const entity = this.entities.get(name);

      if (entity !== undefined) {
        this.highlightNode(entity.node);
      }
    }

    if (this.chrome.residentId !== null) {
      const resident = this.residents.get(`resident:${this.chrome.residentId}`);

      if (resident !== undefined && resident.isEnabled()) {
        this.highlightNode(resident);
      }
    }
  }

  private highlightNode(node: TransformNode | Mesh): void {
    const color = Color3.FromHexString(PALETTE.highlight);

    for (const mesh of node.getChildMeshes(false)) {
      if (mesh.isPickable || mesh.getClassName() !== 'Mesh') {
        continue;
      }

      this.highlight.addMesh(mesh as Mesh, color);
    }
  }

  private water = new Set<string>();
  private buildTerrain(view: WorldView): void {
    for (const c of view.cells) if (c.terrainKind === 'water') this.water.add(c.x + ',' + c.y);
    pondDetails(this.context(false), view, this.water);
    const palette = ['#92ac69', '#ad915d', '#81c4a0', '#55b9aa', '#329b99', '#207d82'];
    for (const [i, { positions }] of pondSurface(view).entries()) {
      if (!i || !positions.length) continue;
      const mesh = new Mesh('terrain:pond:' + i, this.scene);
      const data = new VertexData();
      data.positions = positions;
      data.indices = Array.from({ length: positions.length / 3 }, (_, j) => j);
      data.normals = positions.map((_, j) => (j % 3 === 1 ? 1 : 0));
      data.applyToMesh(mesh);
      mesh.position.y = TERRAIN_TOP + 0.006;
      mesh.scaling.setAll(view.cellSize);
      mesh.material = this.material(palette[i]!);
      mesh.material.backFaceCulling = false;
      mesh.receiveShadows = true;
      mesh.isPickable = false;
    }

    for (const cell of view.cells) {
      const world = gridToWorld(cell.x, cell.y, view.cellSize);
      const mesh = MeshBuilder.CreateBox(
        `terrain:${cell.x}:${cell.y}`,
        { width: view.cellSize, depth: view.cellSize, height: 0.08 },
        this.scene,
      );
      mesh.position.set(world.x, 0.04, world.z);
      mesh.material = this.material(terrainColor(cell.terrainKind, cell.x, cell.y));
      mesh.isPickable = true;
      mesh.receiveShadows = true;
    }
  }

  private buildGrid(view: WorldView): AbstractMesh {
    const lines: Vector3[][] = [];
    const width = view.width * view.cellSize;
    const depth = view.height * view.cellSize;
    const y = TERRAIN_TOP + 0.01;

    for (let x = 0; x <= view.width; x += 1) {
      lines.push([new Vector3(x * view.cellSize, y, 0), new Vector3(x * view.cellSize, y, depth)]);
    }

    for (let z = 0; z <= view.height; z += 1) {
      lines.push([new Vector3(0, y, z * view.cellSize), new Vector3(width, y, z * view.cellSize)]);
    }

    const grid = MeshBuilder.CreateLineSystem('grid', { lines }, this.scene);
    grid.color = Color3.FromHexString(PALETTE.grid);
    grid.isPickable = false;
    grid.setEnabled(false);
    return grid;
  }

  private buildHover(cellSize: number): AbstractMesh {
    const mesh = MeshBuilder.CreateBox(
      'hover',
      { width: cellSize * 0.96, height: 0.015, depth: cellSize * 0.96 },
      this.scene,
    );
    mesh.material = this.material(PALETTE.hover, 0.45);
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  }

  private buildPin(cellSize: number): AbstractMesh {
    const mesh = MeshBuilder.CreateBox(
      'pinned-cell',
      { width: cellSize * 0.96, height: 0.015, depth: cellSize * 0.96 },
      this.scene,
    );
    mesh.material = this.material(PALETTE.highlight, 0.55);
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  }

  private buildRing(): AbstractMesh {
    const mesh = MeshBuilder.CreateTorus(
      'next-step',
      { diameter: 0.72, thickness: 0.035, tessellation: 8 },
      this.scene,
    );
    mesh.material = this.material(PALETTE.nextStep);
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  }

  private buildDestination(): TransformNode {
    const node = new TransformNode('marker:destination', this.scene);
    const ctx = this.context(false);
    addDestination(ctx, node);
    node.setEnabled(false);
    return node;
  }

  private context(shadows: boolean): ModelContext {
    return {
      scene: this.scene,
      material: (color, alpha = 1) => this.material(color, alpha),
      cast: (mesh) => {
        if (shadows) {
          this.shadows.addShadowCaster(mesh);
        }
      },
      receive: shadows,
    };
  }

  private material(color: string, alpha = 1): StandardMaterial {
    const key = `${color}:${alpha}`;
    const existing = this.materials.get(key);

    if (existing !== undefined) {
      return existing;
    }

    const material = new StandardMaterial(key, this.scene);
    material.diffuseColor = Color3.FromHexString(color);
    material.specularColor = Color3.Black();

    if (alpha < 1) {
      material.alpha = alpha;
      material.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND;
      material.zOffset = -2;
    }

    this.materials.set(key, material);
    return material;
  }

  private dropPiles(facilityName: string): void {
    for (const [slotId, pile] of this.slotPiles) {
      if (pile.facilityName !== facilityName) {
        continue;
      }

      releasePile(pile, (mesh) => {
        this.releaseMesh(mesh);
      });
      this.slotPiles.delete(slotId);
    }
  }

  private releaseMesh(mesh: Mesh): void {
    this.shadows.removeShadowCaster(mesh);

    if (mesh.getClassName() === 'Mesh') {
      this.highlight.removeMesh(mesh);
    }
  }

  private clearCrop(node: TransformNode): void {
    for (const mesh of [...node.getChildMeshes(false)]) {
      this.releaseMesh(mesh as Mesh);
      mesh.dispose(false, false);
    }
  }

  private disposeNode(node: TransformNode): void {
    for (const mesh of node.getChildMeshes(false)) {
      this.shadows.removeShadowCaster(mesh);
      if (mesh.getClassName() === 'Mesh') {
        this.highlight.removeMesh(mesh as Mesh);
      }
    }

    node.dispose(false, false);
  }

  private disposeMesh(mesh: Mesh): void {
    for (const child of mesh.getChildMeshes(false)) {
      this.shadows.removeShadowCaster(child);
      if (child.getClassName() === 'Mesh') {
        this.highlight.removeMesh(child as Mesh);
      }
    }

    disposeResidentFigure(mesh);

    this.highlight.removeMesh(mesh);
    mesh.dispose(false, false);
  }
}

function terrainColor(kind: string, x: number, y: number): string {
  if (kind === 'water') {
    return (x + y) % 2 === 0 ? PALETTE.grass : PALETTE.grassAlt;
  }

  if (kind === 'restricted') {
    return PALETTE.restricted;
  }

  if (kind !== 'ground') {
    return PALETTE.unknownTerrain;
  }

  return (x + y) % 2 === 0 ? PALETTE.grass : PALETTE.grassAlt;
}

function entitySignature(layout: EntityLayout): string {
  const cells = [...layout.cells]
    .sort((left, right) => left.x - right.x || left.y - right.y)
    .map((cell) => `${cell.x},${cell.y}`)
    .join(';');
  const links =
    layout.links === null
      ? ''
      : `${layout.links.east}${layout.links.north}${layout.links.west}${layout.links.south}`;

  return `${layout.role}|${layout.kind}|${layout.rotation}|${cells}|${links}`;
}

function addDestination(ctx: ModelContext, parent: TransformNode): void {
  const pole = MeshBuilder.CreateBox(
    'marker:destination:pole',
    { width: 0.04, height: 0.55, depth: 0.04 },
    ctx.scene,
  );
  pole.parent = parent;
  pole.position.y = 0.28;
  pole.material = ctx.material(PALETTE.destination);
  pole.isPickable = false;
  const flag = MeshBuilder.CreateBox(
    'marker:destination:flag',
    { width: 0.16, height: 0.1, depth: 0.02 },
    ctx.scene,
  );
  flag.parent = parent;
  flag.position.set(0.08, 0.5, 0);
  flag.material = ctx.material(PALETTE.destination);
  flag.isPickable = false;
}
