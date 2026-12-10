
import './style.css';

import {
  Engine,
  Scene,
  ArcRotateCamera,
  HemisphericLight,
  MeshBuilder,
  Vector3,
} from '@babylonjs/core';

const canvas = document.createElement('canvas');
canvas.id = 'renderCanvas';
document.body.appendChild(canvas);

// Rendering engine
const engine = new Engine(canvas, true);

// Scene
const scene = new Scene(engine);

// Camera
const camera = new ArcRotateCamera(
  'camera',
  Math.PI / 4,
  Math.PI / 3,
  12,
  Vector3.Zero(),
  scene
);

camera.attachControl(canvas, true);

// Light
new HemisphericLight(
  'light',
  new Vector3(0, 1, 0),
  scene
);

// Ground
MeshBuilder.CreateGround(
  'ground',
  { width: 10, height: 10 },
  scene
);

// Box
const box = MeshBuilder.CreateBox(
  'box',
  { size: 1 },
  scene
);

box.position.y = 0.5;

// Render loop
engine.runRenderLoop(() => {
  scene.render();
});

// Window resize
window.addEventListener('resize', () => {
  engine.resize();
});
