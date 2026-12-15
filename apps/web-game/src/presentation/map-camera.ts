import { ArcRotateCamera, Vector3, type Scene } from '@babylonjs/core';

import { clampCameraTarget } from './world-layout';

/** Pan and zoom only. Horizontal and pitch rotation stay at the initial view. */
export function createMapCamera(
  scene: Scene,
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  cellSize: number,
): ArcRotateCamera {
  const camera = new ArcRotateCamera(
    'camera',
    -Math.PI / 4,
    Math.PI / 3,
    28,
    new Vector3((width * cellSize) / 2, 0, (height * cellSize) / 2),
    scene,
  );
  camera.lowerAlphaLimit = camera.alpha;
  camera.upperAlphaLimit = camera.alpha;
  camera.lowerBetaLimit = camera.beta;
  camera.upperBetaLimit = camera.beta;
  camera.lowerRadiusLimit = 8;
  camera.upperRadiusLimit = 48;
  camera.panningSensibility = 100;
  camera.attachControl(canvas, true);
  lockCameraRotation(camera);
  clampCameraTarget(camera.target, width, height, cellSize);
  return camera;
}

function lockCameraRotation(camera: ArcRotateCamera): void {
  const pointers = camera.inputs.attached.pointers;

  if (pointers === undefined || !('buttons' in pointers) || !('panningMouseButton' in pointers)) {
    return;
  }

  const input = pointers as { buttons: number[]; panningMouseButton: number | null };
  input.buttons = [2];
  input.panningMouseButton = 2;
}
