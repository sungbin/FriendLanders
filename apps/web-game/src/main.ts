import { residentWork } from './presentation/resident-work';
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
import {
  morningOutfits,
  MORNING_VIEW_TARGET,
  prepareShowcaseMorning,
  SHOWCASE_MORNING_ID,
  showcaseMorningStage,
  steerShowcaseMorning,
} from './dev/showcase-morning';
import {
  prepareShowcaseWork,
  SHOWCASE_WORK_ID,
  showcaseWorkStage,
  steerShowcaseWork,
  WORK_VIEW_TARGET,
  workOutfits,
} from './dev/showcase-work';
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
import { buildingStock, type BuildingStock } from './presentation/stock/building-stock';
import { mountStockPanel } from './presentation/stock/stock-panel';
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
import { loadStackModels } from './presentation/models/stack-assets';
import { loadPropModels, loadNurseryModels } from './presentation/models/prop-assets';
import { loadResidentFigures } from './presentation/models/resident-assets';
import { PALETTE } from './presentation/palette';
import { sunDirection, sunLightPosition } from './presentation/sun-light';
import { clampCameraTarget } from './presentation/world-layout';
import { WorldRenderer } from './presentation/world-view';

import { tenStage, prepareTen, TEN, advanceTen } from './dev/showcase-ten';
import { mountTen } from './dev/ten-panel';
import { mountTown } from './presentation/town';
import { townStage } from './application/town';
import {
  campaignMapByIslandId,
  campaignMapByStageId,
  isTownStageId,
  openingTownStage,
  townCameraTarget,
} from './application/campaign';
import {
  browserCampaignStorage,
  campaignIslandAccess,
  campaignStorageKey,
  loadCampaignRecord,
  markStageCleared,
  saveCampaignRecord,
  villageUnsavedWarning,
} from './application/campaign-progress';
import { mountWorldMap } from './presentation/world-map';
import type { TownCampaignHost } from './presentation/town';

const stageParam = new URLSearchParams(location.search).get('stage');
const island = campaignMapByIslandId(stageParam);
void boot();

async function boot(): Promise<void> {
  const storeKey = campaignStorageKey(location.search);
  const loaded = loadCampaignRecord(browserCampaignStorage(), storeKey);
  if (island) {
    const access = campaignIslandAccess(loaded.record, island.islandId);
    if (access && !access.unlocked) {
      const next = new URL(location.href);
      next.searchParams.delete('stage');
      history.replaceState(null, '', next.pathname + next.search);
      mountWorldMap({ lockReason: access.reason, warning: loaded.warning });
      return;
    }
  }
  const bootParams = new URLSearchParams(location.search);
  const scenarioSearch = [...bootParams.keys()].some(
    (key) => key !== 'campaignStore' && key !== 'stage',
  );
  if (!island && (!import.meta.env.DEV || !scenarioSearch || stageParam !== null)) {
    mountWorldMap({ warning: loaded.warning });
    return;
  }
  if (island) document.title = 'FriendLanders · ' + island.title;
  if (!import.meta.env.DEV) {
    await startGame(null);
    return;
  }

  if (new URLSearchParams(location.search).has('graphicShowcase')) {
    const { startShowcase } = await import('./dev/graphic-showcase');
    await startShowcase();
    return;
  }
  if (new URLSearchParams(location.search).get('showcaseVillage') === '12') {
    const { startVillageTwelve } = await import('./dev/showcase-twelve');
    startVillageTwelve();
    return;
  }
  if (new URLSearchParams(location.search).get('showcaseVillage') === '11') {
    const { startVillageEleven } = await import('./dev/showcase-eleven');
    startVillageEleven();
    return;
  }
  if (new URLSearchParams(location.search).get('showcaseVillage') === '8') {
    const { startVillageEight } = await import('./dev/showcase-eight');
    await startVillageEight();
    return;
  }
  if (new URLSearchParams(location.search).get('showcaseVillage') === '6') {
    const { startVillageSix } = await import('./dev/showcase-six');
    await startVillageSix();
    return;
  }
  const { resolveScenario } = await import('./dev/harness/gate');
  const scenarioBoot = resolveScenario(window.location.search, true);

  if (scenarioBoot.kind === 'scene') {
    const plan = scenarioBoot.scene;
    if ('scene' in plan) {
      const { startDetail } = await import('./dev/detail/viewer');
      await startDetail(plan.name, plan.scene);
    } else {
      await plan.start();
    }
    return;
  }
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
  const campaignPlay = seed === null && campaignMapByStageId(opening.stageId) !== undefined;
  const campaignStoreKey = campaignStorageKey(location.search);
  let campaignRecord = loadCampaignRecord(browserCampaignStorage(), campaignStoreKey).record;
  let continueSnapshot: { paused: boolean; speed: number } | null = null;
  let pendingClearId: string | null = null;
  const persistClear = (stageId: string) => {
    campaignRecord = markStageCleared(campaignRecord, stageId);
    return saveCampaignRecord(browserCampaignStorage(), campaignRecord, campaignStoreKey);
  };
  let leaving = false;
  const confirmLeave = () => {
    leaving = window.confirm(villageUnsavedWarning() + ' 이동할까요?');
    return leaving;
  };
  function pauseCampaign() {
    const { paused, speed } = session.query();
    continueSnapshot = { paused, speed };
    session.pause(performance.now());
  }
  const campaignHost: TownCampaignHost | undefined = campaignPlay
    ? {
        onReopen: pauseCampaign,
        onCleared() {
          pauseCampaign();
          pendingClearId = opening.stageId;
          const saved = persistClear(opening.stageId);
          return saved.ok ? { ok: true } : { ok: false, reason: saved.reason };
        },
        onFailed: pauseCampaign,
        retrySave() {
          if (pendingClearId === null) return { ok: true };
          const saved = persistClear(pendingClearId);
          return saved.ok ? { ok: true } : { ok: false, reason: saved.reason };
        },
        continuePlay() {
          if (continueSnapshot === null) {
            session.resume(performance.now());
            return;
          }
          session.setSpeed(performance.now(), continueSnapshot.speed);
          if (continueSnapshot.paused) session.pause(performance.now());
          else session.resume(performance.now());
        },
        nextStage() {
          if (!confirmLeave()) return;
          const nextId = campaignMapByStageId(opening.stageId)?.nextStageId;
          const next = nextId ? campaignMapByStageId(nextId) : undefined;
          if (next === undefined) return;
          const params = new URLSearchParams(location.search);
          params.set('stage', next.islandId);
          location.href = '?' + params.toString();
        },
        worldMap() {
          if (!confirmLeave()) return;
          const params = new URLSearchParams(location.search);
          params.delete('stage');
          location.href = params.toString() ? '?' + params.toString() : location.pathname;
        },
        retryAttempt() {
          session = GameSession.newPlay(crypto.randomUUID(), opening);
          session.setWorkerTarget('workshop-1', 1);
        },
      }
    : undefined;
  if (campaignPlay) {
    window.addEventListener('pageshow', () => {
      leaving = false;
    });
    window.addEventListener('beforeunload', (event) => {
      if (leaving) return;
      event.preventDefault();
      event.returnValue = villageUnsavedWarning();
    });
  }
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
  if (opening.stageId === SHOWCASE_WORK_ID) {
    session.replaceState(prepareShowcaseWork(session.readState()));
  }
  if (opening.stageId === SHOWCASE_MORNING_ID) {
    session.replaceState(prepareShowcaseMorning(session.readState()));
  }
  const ten = opening.stageId === TEN;
  if (ten) {
    session.replaceState(prepareTen(session.readState()));
    session.scenarioAdvance = advanceTen;
    session.pause(performance.now());
  }
  const nine = opening.stageId === 'village-nine';
  const shiftTest =
    nine && ['male', 'female'].includes(new URLSearchParams(location.search).get('shift') ?? '');
  if (nine) {
    session.replaceState(prepareShowcaseMorning(session.readState()));
    for (const x of [2, 4, 6])
      session.placeFacility({ kind: 'simple-facility', anchor: { x, y: 9 }, rotation: 0 });
    if (shiftTest) {
      for (const post of ['quarry-1', 'forestry-office-1', 'camp-1', 'mill-1'])
        session.setWorkerTarget(post, 1);
      session.plantForestry(14, 3, 'pine');
    } else {
      session.setWorkerTarget('camp-1', 1);
      session.setWorkerTarget('fishery-1', 1);
    }
    session.pause(performance.now());
  }
  const isTown = isTownStageId(opening.stageId);
  if ((nine && !shiftTest) || isTown) session.setWorkerTarget('workshop-1', 1);
  const world = session.queryWorld();
  const galleryView = opening.stageId === SHOWCASE_GALLERY_ID;
  const resourceView = opening.stageId === SHOWCASE_RESOURCE_ID;
  const workView = opening.stageId === SHOWCASE_WORK_ID;
  const morningView = opening.stageId === SHOWCASE_MORNING_ID;
  const campaignTarget = campaignMapByStageId(opening.stageId) ? townCameraTarget(opening) : null;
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
          : workView
            ? { ...villagePose(WORK_VIEW_TARGET.x, WORK_VIEW_TARGET.z), viewHeight: 9 }
            : morningView || nine || ten
              ? {
                  ...villagePose(MORNING_VIEW_TARGET.x, MORNING_VIEW_TARGET.z),
                  viewHeight: nine || ten ? 13 : 11,
                }
              : campaignTarget
                ? villagePose(campaignTarget.x, campaignTarget.z)
                : undefined,
  );
  const camera = rig.camera;
  if (import.meta.env.DEV) (window as unknown as { __scene: Scene }).__scene = scene;
  const fill = new HemisphericLight('fill', new Vector3(0, 1, 0), scene);
  fill.intensity = 0.55;
  fill.diffuse = Color3.FromHexString(PALETTE.skyLight);
  fill.groundColor = Color3.FromHexString(PALETTE.groundLight);
  fill.specular = Color3.Black();
  const sun = new DirectionalLight('sun', new Vector3(0, -1, 0), scene);
  applySunLight(sun, camera.target, session);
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
  await loadStackModels(scene);
  await loadPropModels(scene);
  if (ten) await loadNurseryModels(scene);
  const renderer = new WorldRenderer(scene, world, shadows, session.queryResidents(), (id) =>
    session.queryResidentFigure(id),
  );
  let publishHud: (view: BuildHudView) => void = () => {};
  let buildKind = session.queryPlacementKind();
  const placement = new PlacementController(
    scene,
    {
      queryWorld: () => session.queryWorld(),
      previewFacility: (anchor, rotation) =>
        session.previewFacility({ kind: buildKind, anchor, rotation }),
      previewRoad: (cell) => session.previewRoad(cell),
      placeFacility: (anchor, rotation) =>
        session.placeFacility({ kind: buildKind, anchor, rotation }),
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
  const stockPanel = mountStockPanel((facilityId) =>
    buildingStock(session.readState(), facilityId),
  );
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
    if (placement.managed) {
      canvas.dataset['notice'] = view.notice;
      return;
    }
    const orders = session.queryConstructionOrders();
    buildHud.update({
      ...view,
      selection: constructionSelection(view.selection, view.orderId, orders),
    });
    constructionList.update(orders);
    productionPanel.select(view.facilityId);
    stockPanel.select(view.facilityId);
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
    'stock-panel',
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
  renderer.updateCampfires(session.readState());
  renderer.updateBuildingStock(stockReports(session.readState()));
  renderer.updateGatherGoods(session.queryGatherSources(), session.queryCarries());

  document.addEventListener('visibilitychange', () => {
    session.onFrame(performance.now(), document.visibilityState === 'visible');
    hud.update(session.query());
    resources.update(session.queryResources());
    const hiddenSummary = session.queryVillage();
    village.update(hiddenSummary);
    resources.setPopulation(hiddenSummary.population);
    if (ten) renderer.updateNursery(session.readState());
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
        presence: () => renderer.readPresence(),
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

  const town =
    seed === null && (ten || nine || isTown)
      ? mountTown(
          scene,
          canvas,
          () => session,
          placement,
          (k) => {
            buildKind = k;
          },
          (orderId) => {
            renderer.setPlannedOrder(orderId);
          },
          campaignHost,
        )
      : null;
  if (town) placement.managed = true;
  const updateTen = ten ? mountTen(() => session) : null;
  const lifeStops =
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('lifeStops') === '1';
  const lifeStopped = new Set<string>();
  let lifeCursor: { day: number; minute: number } | null = null;

  engine.runRenderLoop(() => {
    rig.update(engine.getDeltaTime());
    syncCameraPanel();

    if (opening.stageId === SHOWCASE_WORK_ID) {
      const steered = steerShowcaseWork(session.readState());

      if (steered !== session.readState()) {
        session.replaceState(steered);
      }
    }

    if (opening.stageId === SHOWCASE_MORNING_ID) {
      const steered = steerShowcaseMorning(session.readState());

      if (steered !== session.readState()) {
        session.replaceState(steered);
      }
    }

    const now = performance.now();
    const reachedLifeStop = session.onFrame(
      now,
      document.visibilityState === 'visible',
      nextLifeStop(session),
    );

    if (lifeStops) {
      const clock = session.readState().time;
      const key = `${clock.day}:${clock.minuteOfDay}`;

      if (
        !clock.paused &&
        (reachedLifeStop || lifeMarkCrossed(lifeCursor, clock.day, clock.minuteOfDay)) &&
        !lifeStopped.has(key)
      ) {
        lifeStopped.add(key);
        session.pause(now);
      }

      lifeCursor = { day: clock.day, minute: clock.minuteOfDay };
    }
    hud.update(session.query());
    resources.update(session.queryResources());
    const summary = session.queryVillage();
    village.update(summary);
    resources.setPopulation(summary.population);
    renderer.syncPlaced(session.queryWorld());
    const look = residentWork(
      session.readState(),
      workView ? workOutfits() : morningView ? morningOutfits() : undefined,
    );
    renderer.updateResidents(
      session.queryResidents(),
      world.cellSize,
      look.outfits,
      look.activities,
    );

    renderer.updateStoredGoods(session.queryStoredSlots());
    renderer.updateCampfires(session.readState());
    renderer.updateBuildingStock(stockReports(session.readState()));
    if (ten) renderer.updateNursery(session.readState());
    renderer.updateGatherGoods(session.queryGatherSources(), session.queryCarries());
    renderer.updateConstruction(session.querySiteGoods());
    renderer.updateProduction(session.queryProductionGoods());
    constructionList.update(session.queryConstructionOrders());
    productionPanel.refresh();
    stockPanel.refresh();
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
        cropId: plot.cropId,
        pending:
          plot.phase === 'empty' &&
          plot.task?.purpose === 'sow' &&
          plot.yieldQuantity === 0 &&
          plot.task.work !== 'sow',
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
        speciesId: tree.speciesId,
      })),
      [
        ...session.queryForestryPiles(),
        ...session.queryRecoveries().map((goods) => ({ ...goods, id: 'recovery:' + goods.id })),
      ],
      session.queryPlantReservations(),
    );
    const current = session.queryWorld();
    clampCameraTarget(camera.target, current.width, current.height, current.cellSize);
    applySunLight(sun, camera.target, session);
    harness?.observe();
    town?.();
    updateTen?.();
    scene.render();
  });

  window.addEventListener('resize', () => {
    engine.resize();
  });

  const LIFE_STOPS = [0, 8 * 60, 21 * 60, 23 * 60];

  function nextLifeStop(session: GameSession): { day: number; minuteOfDay: number } | undefined {
    if (!lifeStops || session.readState().time.paused) {
      return undefined;
    }

    const clock = session.readState().time;
    const upcoming = LIFE_STOPS.find((minute) => minute > clock.minuteOfDay);

    if (upcoming !== undefined) {
      return { day: clock.day, minuteOfDay: upcoming };
    }

    return { day: clock.day + 1, minuteOfDay: LIFE_STOPS[0] ?? 0 };
  }

  function lifeMarkCrossed(
    previous: { day: number; minute: number } | null,
    day: number,
    minute: number,
  ): boolean {
    if (previous === null) {
      return LIFE_STOPS.includes(minute);
    }

    const start = previous.day * 1_440 + previous.minute;
    const end = day * 1_440 + minute;

    if (end <= start) {
      return false;
    }

    for (let cursorDay = previous.day; cursorDay <= day; cursorDay += 1) {
      for (const mark of LIFE_STOPS) {
        const absolute = cursorDay * 1_440 + mark;

        if (absolute > start && absolute <= end) {
          return true;
        }
      }
    }

    return false;
  }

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

  function applySunLight(light: DirectionalLight, target: Vector3, play: GameSession): void {
    const stage = play.readState().stage;
    const direction = sunDirection(play.query().minuteOfDay, stage.ticksPerDay, stage.daylight);
    const position = sunLightPosition(target, direction);

    light.direction.set(direction.x, direction.y, direction.z);
    light.position.set(position.x, position.y, position.z);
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

    if (import.meta.env.DEV && params.get('showcaseVillage') === '5') {
      return showcaseWorkStage();
    }

    if (import.meta.env.DEV && params.get('showcaseVillage') === '7') {
      return showcaseMorningStage();
    }

    if (import.meta.env.DEV && params.get('showcaseVillage') === '10') return tenStage();
    if (import.meta.env.DEV && params.get('showcaseVillage') === '9') {
      const stage = townStage(showcaseMorningStage(), true);
      const shift = params.get('shift');
      if (shift !== 'male' && shift !== 'female') return stage;
      return {
        ...stage,
        initialLaborEligibility: stage.initialLaborEligibility.map((e) => ({
          ...e,
          eligible: e.eligible && stage.residents.find((r) => r.id === e.residentId)?.sex === shift,
        })),
        initialFood: stage.initialFood.map((x) => ({ ...x, hungryAt: 1920 })),
      };
    }
    return openingTownStage(island ? island.islandId : null);
  }
}

function stockReports(state: ReturnType<GameSession['readState']>): BuildingStock[] {
  const ids = new Set<string>();

  for (const facility of state.economy.storage) {
    ids.add(facility.facilityId);
  }

  for (const stock of state.production?.inputStock ?? []) {
    ids.add(stock.facilityId);
  }

  for (const stock of state.production?.outputBuffer ?? []) {
    ids.add(stock.facilityId);
  }

  const reports: BuildingStock[] = [];

  for (const id of ids) {
    const report = buildingStock(state, id);

    if (report !== null) {
      reports.push(report);
    }
  }

  return reports;
}
