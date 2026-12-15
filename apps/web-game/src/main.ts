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
import { PLAYER_FACILITY_KIND } from 'game-core';

import { GameSession } from './application/game-session';
import { mountBuildHud, type BuildHudView } from './presentation/build-hud';
import { createMapCamera } from './presentation/map-camera';
import { PlacementController } from './presentation/placement-controller';
import { mountResourceHud } from './presentation/resource-hud';
import { mountTimeHud } from './presentation/time-hud';
import { PALETTE } from './presentation/palette';
import { clampCameraTarget } from './presentation/world-layout';
import { WorldRenderer } from './presentation/world-view';

const canvas = document.createElement('canvas');
canvas.id = 'renderCanvas';
document.body.appendChild(canvas);
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});

const engine = new Engine(canvas, true, { stencil: true });
const scene = new Scene(engine);
scene.clearColor = Color4.FromHexString(`${PALETTE.sky}ff`);
const session = GameSession.newPlay(crypto.randomUUID());
const world = session.queryWorld();
const camera = createMapCamera(scene, canvas, world.width, world.height, world.cellSize);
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

const renderer = new WorldRenderer(scene, world, shadows, session.queryResidents());
let publishHud: (view: BuildHudView) => void = () => {};
const placement = new PlacementController(
  scene,
  {
    queryWorld: () => session.queryWorld(),
    previewFacility: (anchor, rotation) =>
      session.previewFacility({ kind: PLAYER_FACILITY_KIND, anchor, rotation }),
    previewRoad: (cell) => session.previewRoad(cell),
    placeFacility: (anchor, rotation) =>
      session.placeFacility({ kind: PLAYER_FACILITY_KIND, anchor, rotation }),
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
});
publishHud = (view) => {
  buildHud.update(view);
};
placement.setMode('select');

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
hud.update(session.query());
resources.update(session.queryResources());
renderer.updateStoredGoods(session.queryStoredSlots());

document.addEventListener('visibilitychange', () => {
  session.onFrame(performance.now(), document.visibilityState === 'visible');
  hud.update(session.query());
  resources.update(session.queryResources());
});

engine.runRenderLoop(() => {
  session.onFrame(performance.now(), document.visibilityState === 'visible');
  hud.update(session.query());
  resources.update(session.queryResources());
  renderer.updateResidents(session.queryResidents(), world.cellSize);
  renderer.updateStoredGoods(session.queryStoredSlots());
  const current = session.queryWorld();
  clampCameraTarget(camera.target, current.width, current.height, current.cellSize);
  scene.render();
});

window.addEventListener('resize', () => {
  engine.resize();
});
