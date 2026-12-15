import './style.css';

import {
  Engine,
  Scene,
  ArcRotateCamera,
  HemisphericLight,
  MeshBuilder,
  Vector3,
} from '@babylonjs/core';

import { GameSession } from './application/game-session';
import { mountTimeHud } from './presentation/time-hud';

const canvas = document.createElement('canvas');
canvas.id = 'renderCanvas';
document.body.appendChild(canvas);

// Rendering engine
const engine = new Engine(canvas, true);

// Scene
const scene = new Scene(engine);

// Camera
const camera = new ArcRotateCamera('camera', Math.PI / 4, Math.PI / 3, 12, Vector3.Zero(), scene);

camera.attachControl(canvas, true);

// Light
new HemisphericLight('light', new Vector3(0, 1, 0), scene);

// Ground
MeshBuilder.CreateGround('ground', { width: 10, height: 10 }, scene);

// Box
const box = MeshBuilder.CreateBox('box', { size: 1 }, scene);

box.position.y = 0.5;

const session = GameSession.newPlay(crypto.randomUUID());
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

// Render loop. A frame is only an opportunity to supply elapsed time.
engine.runRenderLoop(() => {
  session.onFrame(performance.now(), document.visibilityState === 'visible');
  hud.update(session.query());
  scene.render();
});

// Window resize
window.addEventListener('resize', () => {
  engine.resize();
});
