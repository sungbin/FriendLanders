import './style.css';

import {
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  Scene,
  ShadowGenerator,
  Vector3,
} from '@babylonjs/core';
import { MVP_STAGE } from 'game-core';
import type { StageDefinition } from 'game-core';

import { GameSession } from './application/game-session';
import { gatherScenarioStage } from './dev/gather-scenario';
import { storageReservationScenarioStage } from './dev/storage-reservation-scenario';
import { constructionScenarioStage } from './dev/construction-scenario';
import { agricultureScenarioStage } from './dev/agriculture-scenario';
import { forestryScenarioStage } from './dev/forestry-scenario';
import {
  forestryRoomyScenarioStage,
  logisticsLifecycleScenarioStage,
} from './dev/logistics-lifecycle-scenario';
import { foodScenarioStage } from './dev/food-scenario';
import { productionScenarioStage } from './dev/production-scenario';
import { laborScenarioStage } from './dev/labor-scenario';
import { workScheduleScenarioStage } from './dev/work-schedule-scenario';
import { housingScenarioStage } from './dev/housing-scenario';
import { populationScenarioStage } from './dev/population-scenario';
import {
  GALLERY_MOVE,
  GALLERY_VIEW_HEIGHT,
  GALLERY_VIEW_TARGET,
  prepareShowcaseGallery,
  SHOWCASE_GALLERY_ID,
  showcaseGalleryStage,
} from './dev/showcase-gallery';
import {
  prepareShowcaseResources,
  RESOURCE_VIEW_HEIGHT,
  RESOURCE_VIEW_TARGET,
  SHOWCASE_RESOURCE_ID,
  showcaseResourceStage,
} from './dev/showcase-resources';
import {
  prepareShowcaseVillage,
  SHOWCASE_VIEW_TARGET,
  SHOWCASE_VILLAGE_ID,
  showcaseVillageStage,
} from './dev/showcase-village';
import type { ScenarioPanel } from './dev/harness/panel';
import type { ScenarioSeed } from './dev/harness/types';
import { mountBuildHud, type BuildHudView } from './presentation/build-hud';
import { mountVillageStatus } from './presentation/village-status';
import { constructionSelection, mountConstructionList } from './presentation/construction-list';
import { laborCommandNotice, mountLaborPanel } from './presentation/labor-panel';
import { mountAgriculturePanel } from './presentation/agriculture-panel';
import { mountForestryPanel } from './presentation/forestry-panel';
import { mountStorageReservationPanel } from './presentation/storage-reservation-panel';
import { mountFoodPanel } from './presentation/food-panel';
import { mountProductionPanel } from './presentation/production-panel';
import {
  createMapCamera,
  lowAnglePose,
  originalPose,
  overviewPose,
  villagePose,
} from './presentation/map-camera';
import { PlacementController } from './presentation/placement-controller';
import { mountResourceHud } from './presentation/resource-hud';
import { mountTimeHud } from './presentation/time-hud';
import { loadBuildingModels } from './presentation/models/building-assets';
import { loadPropModels } from './presentation/models/prop-assets';
import { loadResidentFigures } from './presentation/models/resident-assets';
import { PALETTE } from './presentation/palette';
import { clampCameraTarget } from './presentation/world-layout';
import { WorldRenderer } from './presentation/world-view';

void boot();

async function boot(): Promise<void> {
  if (!import.meta.env.DEV) {
    await startGame(null);
    return;
  }

  const { resolveScenario } = await import('./dev/harness/gate');
  const scenarioBoot = resolveScenario(window.location.search, true);

  if (scenarioBoot.kind === 'list' || scenarioBoot.kind === 'error') {
    const { mountScenarioGate } = await import('./dev/harness/panel');
    mountScenarioGate(scenarioBoot);
    return;
  }

  await startGame(scenarioBoot.kind === 'run' ? scenarioBoot.seed : null);
}

async function startGame(seed: ScenarioSeed | null): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.id = 'renderCanvas';
  document.body.appendChild(canvas);
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  const engine = new Engine(canvas, true, { stencil: true });
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString(`${PALETTE.sky}ff`);
  const opening = seed?.createStage() ?? openingStage();
  let session = GameSession.newPlay(crypto.randomUUID(), opening);
  if (seed !== null) {
    session.pause(performance.now());
    session.replaceState(seed.setup?.(session.readState()) ?? session.readState());
  }
  if (opening.stageId === 'dev-storage-reservation') {
    session.setWorkerTarget('gather-1', 2);
  }
  if (opening.stageId === 'dev-work-schedule' || opening.stageId === 'dev-housing-scenario') {
    session.setWorkerTarget('gather-1', 1);
  }
  if (opening.stageId === 'dev-population-scenario') {
    session.setWorkerTarget('gather-1', 2);
  }
  if (opening.stageId === SHOWCASE_VILLAGE_ID) {
    session.replaceState(prepareShowcaseVillage(session.readState()));
  }
  if (opening.stageId === SHOWCASE_GALLERY_ID) {
    session.replaceState(prepareShowcaseGallery(session.readState()));
    session.pause(performance.now());
  }
  if (opening.stageId === SHOWCASE_RESOURCE_ID) {
    session.replaceState(prepareShowcaseResources(session.readState()));
    session.pause(performance.now());
  }
  const world = session.queryWorld();
  const galleryView = opening.stageId === SHOWCASE_GALLERY_ID;
  const resourceView = opening.stageId === SHOWCASE_RESOURCE_ID;
  const rig = createMapCamera(
    scene,
    canvas,
    world.width,
    world.height,
    world.cellSize,
    opening.stageId === SHOWCASE_VILLAGE_ID
      ? villagePose(SHOWCASE_VIEW_TARGET.x, SHOWCASE_VIEW_TARGET.z)
      : galleryView
        ? {
            ...villagePose(GALLERY_VIEW_TARGET.x, GALLERY_VIEW_TARGET.z),
            viewHeight: GALLERY_VIEW_HEIGHT,
          }
        : resourceView
          ? {
              ...villagePose(RESOURCE_VIEW_TARGET.x, RESOURCE_VIEW_TARGET.z),
              viewHeight: RESOURCE_VIEW_HEIGHT,
            }
          : undefined,
  );
  const camera = rig.camera;
  const fill = new HemisphericLight('fill', new Vector3(0, 1, 0), scene);
  fill.intensity = 0.55;
  fill.diffuse = Color3.FromHexString(PALETTE.skyLight);
  fill.groundColor = Color3.FromHexString(PALETTE.groundLight);
  fill.specular = Color3.Black();
  const fromCamera = camera.position.subtract(camera.target);
  fromCamera.y = Math.max(fromCamera.y, 10);
  const sun = new DirectionalLight('sun', fromCamera.scale(-1), scene);
  sun.position = camera.target.add(fromCamera);
  sun.intensity = 0.95;
  sun.diffuse = Color3.FromHexString(PALETTE.sun);
  sun.specular = Color3.Black();
  sun.autoUpdateExtends = true;
  sun.autoCalcShadowZBounds = true;
  const shadows = new ShadowGenerator(1024, sun);
  shadows.useBlurExponentialShadowMap = true;
  shadows.blurKernel = 16;
  shadows.setDarkness(0.35);
  shadows.bias = 0.002;

  await loadResidentFigures(scene);
  await loadBuildingModels(scene);
  await loadPropModels(scene);
  const renderer = new WorldRenderer(scene, world, shadows, session.queryResidents(), (id) =>
    session.queryResidentFigure(id),
  );
  let publishHud: (view: BuildHudView) => void = () => {};
  const placement = new PlacementController(
    scene,
    {
      queryWorld: () => session.queryWorld(),
      previewFacility: (anchor, rotation) =>
        session.previewFacility({ kind: session.queryPlacementKind(), anchor, rotation }),
      previewRoad: (cell) => session.previewRoad(cell),
      placeFacility: (anchor, rotation) =>
        session.placeFacility({ kind: session.queryPlacementKind(), anchor, rotation }),
      placeRoad: (cell) => session.placeRoad(cell),
      queryResidents: () => session.queryResidents(),
      setDestination: (residentId, cell) => session.setDestination(residentId, cell),
    },
    renderer,
    (view) => {
      publishHud(view);
    },
  );
  const buildHud = mountBuildHud({
    onMode: (mode) => {
      placement.setMode(mode);
    },
    onRotate: () => {
      placement.rotate();
    },
    onDock: (category) => {
      if (category === null) {
        delete document.body.dataset['dock'];
      } else {
        document.body.dataset['dock'] = category;
      }
    },
  });
  const constructionList = mountConstructionList();
  const productionPanel = mountProductionPanel((facilityId) => session.queryProduction(facilityId));
  const agriculturePanel = mountAgriculturePanel({
    enabled: () => session.hasCrops(),
    crop: () => session.queryCrop(),
    inspect: (x, y) => session.queryAgricultureAt(x, y),
    canSow: (plotId) => session.canSowAgriculture(plotId),
    canHarvest: (plotId) => session.canHarvestAgriculture(plotId),
    register: (x, y) => session.registerAgriculturePlot(x, y),
    sow: (plotId) => session.sowAgriculture(plotId),
    harvest: (plotId) => session.harvestAgriculture(plotId),
  });
  const forestryPanel = mountForestryPanel({
    enabled: () => session.hasTrees(),
    species: () => session.queryTreeCatalog(),
    inspect: (x, y) => session.queryForestryAt(x, y),
    canPlant: (x, y, speciesId) => session.canPlantForestry(x, y, speciesId),
    canFell: (treeId) => session.canFellForestry(treeId),
    canPick: (treeId) => session.canPickForestry(treeId),
    plant: (x, y, speciesId) => session.plantForestry(x, y, speciesId),
    fell: (treeId) => session.fellForestry(treeId),
    pick: (treeId) => session.pickForestry(treeId),
  });
  const storageReservationPanel = mountStorageReservationPanel({
    enabled: () => session.storageReservationEnabled(),
    inspect: () => session.queryStorageReservation(),
    freeStored: () => {
      session.freeOneStoredUnit();
    },
  });
  const foodPanel = mountFoodPanel((residentId) => ({
    residents: session.queryFoodResidents(),
    deceased: session.queryDeceasedResidents(),
    selected: residentId === null ? null : session.queryFood(residentId),
  }));
  const laborPanel = mountLaborPanel({
    onTarget: (facilityId, targetCount) => {
      applyLabor(facilityId, session.setWorkerTarget(facilityId, targetCount));
    },
  });
  publishHud = (view) => {
    const orders = session.queryConstructionOrders();
    buildHud.update({
      ...view,
      selection: constructionSelection(view.selection, view.orderId, orders),
    });
    constructionList.update(orders);
    productionPanel.select(view.facilityId);
    foodPanel.select(view.residentId);
    agriculturePanel.selectCell(view.selectedCell);
    forestryPanel.selectCell(view.selectedCell);
    laborPanel.update(view.facilityId === null ? null : session.queryLabor(view.facilityId));
  };
  placement.setMode('select');
  if (opening.stageId === SHOWCASE_GALLERY_ID) {
    placement.showDestination(GALLERY_MOVE.residentId, {
      x: GALLERY_MOVE.x,
      y: GALLERY_MOVE.y,
    });
  }

  const hud = mountTimeHud({
    speeds: session.query().speeds,
    onPause: () => {
      session.pause(performance.now());
      hud.update(session.query());
    },
    onResume: () => {
      session.resume(performance.now());
      hud.update(session.query());
    },
    onSpeed: (speed) => {
      session.setSpeed(performance.now(), speed);
      hud.update(session.query());
    },
  });

  const resources = mountResourceHud();
  const village = mountVillageStatus();
  const inspector = document.createElement('div');
  inspector.id = 'inspector';

  for (const id of [
    'build-readout',
    'construction-list',
    'production-panel',
    'labor-panel',
    'agriculture-panel',
    'forestry-panel',
    'storage-reservation-panel',
  ]) {
    const node = document.getElementById(id);

    if (node !== null) {
      inspector.append(node);
    }
  }

  document.body.append(inspector);
  document.addEventListener('ui-dock-close', () => {
    buildHud.closeDock();
  });
  hud.update(session.query());
  resources.update(session.queryResources());
  const openingVillage = session.queryVillage();
  village.update(openingVillage);
  resources.setPopulation(openingVillage.population);
  renderer.updateStoredGoods(session.queryStoredSlots());
  renderer.updateGatherGoods(session.queryGatherSources(), session.queryCarries());

  document.addEventListener('visibilitychange', () => {
    session.onFrame(performance.now(), document.visibilityState === 'visible');
    hud.update(session.query());
    resources.update(session.queryResources());
    const hiddenSummary = session.queryVillage();
    village.update(hiddenSummary);
    resources.setPopulation(hiddenSummary.population);
    renderer.updateGatherGoods(session.queryGatherSources(), session.queryCarries());
  });

  let harness: ScenarioPanel | null = null;
  function mountHarness(): void {
    if (!import.meta.env.DEV || seed === null) {
      return;
    }

    const activeSeed = seed;
    void import('./dev/harness/panel').then(({ ScenarioPanel: Panel }) => {
      harness?.dispose();
      harness = new Panel(activeSeed, {
        read: () => session.readState(),
        pause: () => session.pause(performance.now()),
        resume: () => session.resume(performance.now()),
        speed: (speed) => session.setSpeed(performance.now(), speed),
        step: () => session.stepOneGameMinute(performance.now()),
        reset: () => {
          session = GameSession.newPlay(crypto.randomUUID(), activeSeed.createStage());
          session.pause(performance.now());
          session.replaceState(activeSeed.setup?.(session.readState()) ?? session.readState());
          mountHarness();
        },
        speeds: opening.speeds,
      });
    });
  }
  mountHarness();
  let syncCameraPanel = (): void => {};

  if (import.meta.env.DEV && opening.stageId === SHOWCASE_VILLAGE_ID) {
    const centerX = (world.width * world.cellSize) / 2;
    const centerZ = (world.height * world.cellSize) / 2;
    void import('./dev/camera-settings-panel').then(({ mountCameraSettings }) => {
      const panel = mountCameraSettings(rig, {
        original: originalPose(centerX, centerZ),
        village: villagePose(SHOWCASE_VIEW_TARGET.x, SHOWCASE_VIEW_TARGET.z),
        low: lowAnglePose(SHOWCASE_VIEW_TARGET.x, SHOWCASE_VIEW_TARGET.z),
        overview: overviewPose(SHOWCASE_VIEW_TARGET.x, SHOWCASE_VIEW_TARGET.z),
      });
      syncCameraPanel = () => {
        panel.sync();
      };
    });
  }

  engine.runRenderLoop(() => {
    rig.update(engine.getDeltaTime());
    syncCameraPanel();
    session.onFrame(performance.now(), document.visibilityState === 'visible');
    harness?.observe();
    hud.update(session.query());
    resources.update(session.queryResources());
    const summary = session.queryVillage();
    village.update(summary);
    resources.setPopulation(summary.population);
    renderer.syncPlaced(session.queryWorld());
    renderer.updateResidents(session.queryResidents(), world.cellSize);
    renderer.updateStoredGoods(session.queryStoredSlots());
    renderer.updateGatherGoods(session.queryGatherSources(), session.queryCarries());
    renderer.updateConstruction(session.queryConstructionOrders(), session.querySiteGoods());
    renderer.updateProduction(session.queryProductionGoods());
    constructionList.update(session.queryConstructionOrders());
    productionPanel.refresh();
    foodPanel.refresh();
    agriculturePanel.refresh();
    forestryPanel.refresh();
    storageReservationPanel.refresh();
    renderer.updateCrops(
      session.queryAgriculturePlots().map((plot) => ({
        id: plot.plotId,
        x: plot.x,
        y: plot.y,
        phase: plot.phase,
        progress: plot.progress,
        yieldQuantity: plot.yieldQuantity,
        yieldResourceId: plot.yieldResourceId,
      })),
    );
    renderer.updateForestry(
      session.queryForestryTrees().map((tree) => ({
        id: tree.treeId,
        x: tree.x,
        y: tree.y,
        phase: tree.phase,
        progress: tree.progress,
        fruitReady: tree.fruitReady,
        fruitResourceId: tree.fruitResourceId,
      })),
      session.queryForestryPiles(),
    );
    const current = session.queryWorld();
    clampCameraTarget(camera.target, current.width, current.height, current.cellSize);
    scene.render();
  });

  window.addEventListener('resize', () => {
    engine.resize();
  });

  function applyLabor(
    facilityId: string,
    result: { ok: boolean; changed: boolean; reason?: string },
  ): void {
    if (!result.changed) {
      if (!result.ok && result.reason !== undefined) {
        laborPanel.setNotice(laborCommandNotice(result.reason));
      }

      return;
    }

    laborPanel.update(session.queryLabor(facilityId));
  }

  function openingStage(): StageDefinition {
    const params = new URLSearchParams(window.location.search);

    if (import.meta.env.DEV && params.get('forestryScenario') === '1') {
      return forestryScenarioStage();
    }

    if (import.meta.env.DEV && params.get('logisticsLifecycleScenario') === '1') {
      return logisticsLifecycleScenarioStage();
    }

    if (import.meta.env.DEV && params.get('forestryRoomyScenario') === '1') {
      return forestryRoomyScenarioStage();
    }

    if (import.meta.env.DEV && params.get('agricultureScenario') === '1') {
      return agricultureScenarioStage();
    }

    if (import.meta.env.DEV && params.get('foodScenario') === '1') {
      return foodScenarioStage();
    }

    if (import.meta.env.DEV && params.get('productionScenario') === '1') {
      return productionScenarioStage();
    }

    if (import.meta.env.DEV && params.get('constructionScenario') === '1') {
      return constructionScenarioStage();
    }

    if (import.meta.env.DEV && params.get('storageReservationScenario') === '1') {
      return storageReservationScenarioStage();
    }

    if (import.meta.env.DEV && params.get('gatherScenario') === '1') {
      return gatherScenarioStage();
    }

    if (import.meta.env.DEV && params.get('laborScenario') === '1') {
      return laborScenarioStage();
    }

    if (import.meta.env.DEV && params.get('workScheduleScenario') === '1') {
      return workScheduleScenarioStage();
    }

    if (import.meta.env.DEV && params.get('housingScenario') === '1') {
      return housingScenarioStage();
    }

    if (import.meta.env.DEV && params.get('populationScenario') === '1') {
      return populationScenarioStage();
    }

    if (import.meta.env.DEV && params.get('showcaseVillage') === '1') {
      return showcaseVillageStage();
    }

    if (import.meta.env.DEV && params.get('showcaseVillage') === '2') {
      return showcaseGalleryStage();
    }

    if (import.meta.env.DEV && params.get('showcaseVillage') === '3') {
      return showcaseResourceStage();
    }

    return MVP_STAGE;
  }
}
