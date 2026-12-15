import './style.css';

import { Engine, HemisphericLight, Scene, Vector3 } from '@babylonjs/core';
import { PLAYER_FACILITY_KIND } from 'game-core';

import { GameSession } from './application/game-session';
import { mountBuildHud, type BuildHudView } from './presentation/build-hud';
import { createMapCamera } from './presentation/map-camera';
import { PlacementController } from './presentation/placement-controller';
import { mountTimeHud } from './presentation/time-hud';
import { clampCameraTarget } from './presentation/world-layout';
import { WorldRenderer } from './presentation/world-view';

const canvas = document.createElement('canvas');
canvas.id = 'renderCanvas';
document.body.appendChild(canvas);
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});

const engine = new Engine(canvas, true);
const scene = new Scene(engine);
const session = GameSession.newPlay(crypto.randomUUID());
const world = session.queryWorld();
const camera = createMapCamera(scene, canvas, world.width, world.height, world.cellSize);

new HemisphericLight('light', new Vector3(0, 1, 0), scene);

const renderer = new WorldRenderer(scene, world);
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

hud.update(session.query());

document.addEventListener('visibilitychange', () => {
  session.onFrame(performance.now(), document.visibilityState === 'visible');
  hud.update(session.query());
});

engine.runRenderLoop(() => {
  session.onFrame(performance.now(), document.visibilityState === 'visible');
  hud.update(session.query());
  renderer.updateResidents(session.queryResidents(), world.cellSize);
  const current = session.queryWorld();
  clampCameraTarget(camera.target, current.width, current.height, current.cellSize);
  scene.render();
});

window.addEventListener('resize', () => {
  engine.resize();
});
