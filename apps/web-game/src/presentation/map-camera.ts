import { ArcRotateCamera, Camera, Vector3, type Scene } from '@babylonjs/core';

import { clampCameraTarget } from './world-layout';

/** Babylon's default perspective field of view, in radians. */
export const MAP_CAMERA_FOV = 0.8;

/** Previous shipped view. The showcase panel can restore it for comparison. */
export const ORIGINAL_ALPHA = -Math.PI / 4;
export const ORIGINAL_BETA = Math.PI / 3;
export const ORIGINAL_RADIUS = 28;
export const MIN_CAMERA_RADIUS = 8;
export const MAX_CAMERA_RADIUS = 48;

/** Axis-aligned heading. Equivalent to the checked −449°, which is one turn past −90°. */
export const DEFAULT_ALPHA = -Math.PI / 2;
export const DEFAULT_BETA = 0.8552;
export const DEFAULT_VIEW_HEIGHT = 14.706;
export const MIN_DEPRESSION_DEGREES = 20;
export const MAX_DEPRESSION_DEGREES = 80;
/** Right-drag orbit. Up raises the viewpoint; right turns it. A diagonal drag does both. */
export const PITCH_DEGREES_PER_PIXEL = 0.25;
/** Held WASD. One second moves the view by this fraction of its height. */
export const PAN_VIEW_HEIGHTS_PER_SECOND = 0.5;

export type MapProjection = 'perspective' | 'orthographic';

export type MapCameraPose = {
  alpha: number;
  beta: number;
  viewHeight: number;
  projection: MapProjection;
  targetX: number;
  targetZ: number;
};

export type OrthoBounds = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

const APPROACH_SECONDS = 0.1;

/** Vertical world size of a perspective view at the given distance. */
export function verticalViewHeight(radius: number, fov: number = MAP_CAMERA_FOV): number {
  return 2 * radius * Math.tan(fov / 2);
}

/** Distance that gives a perspective view the given vertical world size. */
export function radiusForViewHeight(viewHeight: number, fov: number = MAP_CAMERA_FOV): number {
  return viewHeight / (2 * Math.tan(fov / 2));
}

export const ORIGINAL_VIEW_HEIGHT = verticalViewHeight(ORIGINAL_RADIUS);

/** Angle downward from the ground. 0 looks along the ground, 90 looks straight down. */
export function betaFromDepression(degrees: number): number {
  return ((90 - degrees) * Math.PI) / 180;
}

export function depressionFromBeta(beta: number): number {
  return 90 - (beta * 180) / Math.PI;
}

export function magnificationFor(viewHeight: number): number {
  return ORIGINAL_VIEW_HEIGHT / viewHeight;
}

export function clampViewHeight(viewHeight: number, fov: number = MAP_CAMERA_FOV): number {
  const nearest = verticalViewHeight(MIN_CAMERA_RADIUS, fov);
  const farthest = verticalViewHeight(MAX_CAMERA_RADIUS, fov);
  return Math.min(farthest, Math.max(nearest, viewHeight));
}

/** Horizontal extent follows the viewport, so a resize does not stretch the ground. */
export function orthoBounds(viewHeight: number, aspect: number): OrthoBounds {
  const top = viewHeight / 2;
  const right = top * aspect;

  return { left: -right, right, top, bottom: -top };
}

/** Shortest signed step that lands on `desired`, keeping the current turn continuous. */
export function nearestAngle(current: number, desired: number): number {
  const turn = Math.PI * 2;
  let delta = desired - current;
  delta -= turn * Math.round(delta / turn);
  return current + delta;
}

export function originalPose(targetX: number, targetZ: number): MapCameraPose {
  return {
    alpha: ORIGINAL_ALPHA,
    beta: ORIGINAL_BETA,
    viewHeight: ORIGINAL_VIEW_HEIGHT,
    projection: 'perspective',
    targetX,
    targetZ,
  };
}

/** Axis-aligned miniature view. The heading stays on a grid axis for every stage. */
export function villagePose(targetX: number, targetZ: number): MapCameraPose {
  return {
    alpha: DEFAULT_ALPHA,
    beta: DEFAULT_BETA,
    viewHeight: DEFAULT_VIEW_HEIGHT,
    projection: 'orthographic',
    targetX,
    targetZ,
  };
}

export function lowAnglePose(targetX: number, targetZ: number): MapCameraPose {
  return { ...villagePose(targetX, targetZ), beta: betaFromDepression(30) };
}

export function overviewPose(targetX: number, targetZ: number): MapCameraPose {
  return {
    ...villagePose(targetX, targetZ),
    beta: betaFromDepression(50),
    viewHeight: ORIGINAL_VIEW_HEIGHT,
  };
}

/**
 * Next grid-aligned heading. A press from an aligned view moves exactly 90°.
 * The result is one of −90°, 0°, 90°, or 180°.
 */
export type CameraPanKeys = {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
};

/**
 * Screen-relative pan on the ground. W moves up the view, D moves right.
 * Diagonal holds keep the same speed as a single key.
 */
export function cameraPanStep(
  alpha: number,
  viewHeight: number,
  seconds: number,
  keys: CameraPanKeys,
): { x: number; z: number } {
  const forward = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
  const right = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

  if ((forward === 0 && right === 0) || seconds <= 0 || viewHeight <= 0) {
    return { x: 0, z: 0 };
  }

  const length = Math.hypot(forward, right);
  const distance = (viewHeight * PAN_VIEW_HEIGHTS_PER_SECOND * seconds) / length;
  const ahead = forward * distance;
  const aside = right * distance;
  const forwardX = -Math.cos(alpha);
  const forwardZ = -Math.sin(alpha);

  return {
    x: forwardX * ahead + -Math.sin(alpha) * aside,
    z: forwardZ * ahead + Math.cos(alpha) * aside,
  };
}

/** One right-drag sample. Beta stays inside the depression limits; heading is free. */
export function orbitDrag(
  alpha: number,
  beta: number,
  deltaX: number,
  deltaY: number,
  lowerBeta: number,
  upperBeta: number,
): { alpha: number; beta: number } {
  const radians = (PITCH_DEGREES_PER_PIXEL * Math.PI) / 180;
  const nextBeta = beta + deltaY * radians;

  return {
    alpha: alpha + deltaX * radians,
    beta: Math.min(upperBeta, Math.max(lowerBeta, nextBeta)),
  };
}

export function nextAxisAlpha(alpha: number, direction: -1 | 1): number {
  const step = Math.PI / 2;
  const nearest = Math.round(alpha / step);
  const aligned = Math.abs(alpha - nearest * step) < 1e-4;
  const quarter = aligned
    ? nearest + direction
    : direction > 0
      ? Math.ceil(alpha / step - 1e-6)
      : Math.floor(alpha / step + 1e-6);
  const canonical = ((quarter % 4) + 4) % 4;

  if (canonical === 3) {
    return -Math.PI / 2;
  }

  return canonical * step;
}

export function describeCamera(pose: MapCameraPose): string {
  const radius = radiusForViewHeight(pose.viewHeight);
  const alphaDegrees = (pose.alpha * 180) / Math.PI;
  const depression = depressionFromBeta(pose.beta);

  return [
    `projection: ${pose.projection}`,
    `alpha: ${pose.alpha.toFixed(4)} rad (${alphaDegrees.toFixed(1)}°)`,
    `beta: ${pose.beta.toFixed(4)} rad (depression ${depression.toFixed(1)}°)`,
    `viewHeight: ${pose.viewHeight.toFixed(3)}`,
    `magnification: ${magnificationFor(pose.viewHeight).toFixed(2)}x`,
    `radius: ${radius.toFixed(3)}`,
    `target: (${pose.targetX.toFixed(3)}, 0, ${pose.targetZ.toFixed(3)})`,
  ].join('\n');
}

export type CameraReadout = MapCameraPose & {
  radius: number;
  depression: number;
  magnification: number;
  alphaDegrees: number;
};

/**
 * Axis-aligned opening view. Right drag turns and tilts together. Middle drag pans.
 * Left click stays with building placement.
 */
export class MapCameraRig {
  readonly camera: ArcRotateCamera;
  readonly home: MapCameraPose;
  private readonly canvas: HTMLCanvasElement;
  private viewHeight: number;
  private heightGoal: number;
  private alphaGoal: number;
  private alphaLand: number;
  private betaGoal: number;
  private targetGoalX: number;
  private targetGoalZ: number;
  private easeTarget = false;
  private projection: MapProjection;
  private orbitPointer: number | null = null;
  private orbitLastX = 0;
  private orbitLastY = 0;
  private readonly panKeys = new Set<string>();

  constructor(
    scene: Scene,
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
    cellSize: number,
    pose: MapCameraPose,
  ) {
    this.home = pose;
    this.canvas = canvas;
    this.viewHeight = pose.viewHeight;
    this.heightGoal = pose.viewHeight;
    this.alphaGoal = pose.alpha;
    this.alphaLand = pose.alpha;
    this.betaGoal = pose.beta;
    this.targetGoalX = pose.targetX;
    this.targetGoalZ = pose.targetZ;
    this.projection = pose.projection;
    this.camera = new ArcRotateCamera(
      'camera',
      pose.alpha,
      pose.beta,
      radiusForViewHeight(pose.viewHeight),
      new Vector3(pose.targetX, 0, pose.targetZ),
      scene,
    );
    this.camera.fov = MAP_CAMERA_FOV;
    this.camera.lowerRadiusLimit = MIN_CAMERA_RADIUS;
    this.camera.upperRadiusLimit = MAX_CAMERA_RADIUS;
    this.camera.lowerBetaLimit = betaFromDepression(MAX_DEPRESSION_DEGREES);
    this.camera.upperBetaLimit = betaFromDepression(MIN_DEPRESSION_DEGREES);
    this.camera.inertia = 0;
    this.camera.panningInertia = 0.2;
    this.camera.panningSensibility = 100;
    this.camera.mapPanning = true;
    this.camera.attachControl(canvas, true);
    keepMiddleButtonPan(this.camera);
    this.camera.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
    this.camera.inputs.removeByType('ArcRotateCameraMouseWheelInput');
    this.applyLens();
    clampCameraTarget(this.camera.target, width, height, cellSize);
    canvas.addEventListener(
      'wheel',
      (event) => {
        this.onWheel(event);
      },
      { passive: false },
    );
    canvas.addEventListener('pointerdown', (event) => {
      this.onPointerDown(event);
    });
    canvas.addEventListener('pointermove', (event) => {
      this.onPointerMove(event);
    });
    canvas.addEventListener('pointerup', (event) => {
      this.endOrbit(event.pointerId);
    });
    canvas.addEventListener('pointercancel', (event) => {
      this.endOrbit(event.pointerId);
    });
    canvas.addEventListener('auxclick', (event) => {
      if (event.button === 1) {
        event.preventDefault();
      }
    });
    window.addEventListener('keydown', (event) => {
      this.onKey(event);
    });
    window.addEventListener('keyup', (event) => {
      this.panKeys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.endOrbit(this.orbitPointer);
      this.panKeys.clear();
      this.camera.inertialPanningX = 0;
      this.camera.inertialPanningY = 0;
    });
  }

  readout(): CameraReadout {
    return {
      alpha: this.camera.alpha,
      beta: this.camera.beta,
      viewHeight: this.viewHeight,
      projection: this.projection,
      targetX: this.camera.target.x,
      targetZ: this.camera.target.z,
      radius: this.camera.radius,
      depression: depressionFromBeta(this.camera.beta),
      magnification: magnificationFor(this.viewHeight),
      alphaDegrees: (this.camera.alpha * 180) / Math.PI,
    };
  }

  /** Jump to a comparison pose. Ongoing yaw keeps the shortest equivalent heading. */
  applyPose(pose: MapCameraPose): void {
    this.alphaLand = pose.alpha;
    this.alphaGoal = nearestAngle(this.camera.alpha, pose.alpha);
    this.camera.alpha = this.alphaGoal;
    this.betaGoal = pose.beta;
    this.camera.beta = pose.beta;
    this.heightGoal = pose.viewHeight;
    this.viewHeight = pose.viewHeight;
    this.projection = pose.projection;
    this.camera.target.x = pose.targetX;
    this.camera.target.y = 0;
    this.camera.target.z = pose.targetZ;
    this.easeTarget = false;
    this.applyLens();
  }

  setDepression(degrees: number): void {
    const clamped = Math.min(MAX_DEPRESSION_DEGREES, Math.max(MIN_DEPRESSION_DEGREES, degrees));
    this.betaGoal = betaFromDepression(clamped);
    this.camera.beta = this.betaGoal;
  }

  setHeadingDegrees(degrees: number): void {
    const alpha = (degrees * Math.PI) / 180;
    this.alphaLand = alpha;
    this.alphaGoal = nearestAngle(this.camera.alpha, alpha);
    this.camera.alpha = this.alphaGoal;
  }

  setMagnification(magnification: number): void {
    const height = clampViewHeight(ORIGINAL_VIEW_HEIGHT / magnification);
    this.heightGoal = height;
    this.viewHeight = height;
    this.applyLens();
  }

  setProjection(projection: MapProjection): void {
    this.projection = projection;
    this.applyLens();
  }

  /** Q is one way, E the other. Each completed turn lands on a grid axis. */
  turn(direction: -1 | 1): void {
    this.alphaLand = nextAxisAlpha(this.alphaLand, direction);
    this.alphaGoal = nearestAngle(this.alphaGoal, this.alphaLand);
  }

  restore(): void {
    this.alphaLand = this.home.alpha;
    this.alphaGoal = nearestAngle(this.camera.alpha, this.home.alpha);
    this.betaGoal = this.home.beta;
    this.heightGoal = this.home.viewHeight;
    this.targetGoalX = this.home.targetX;
    this.targetGoalZ = this.home.targetZ;
    this.projection = this.home.projection;
    this.easeTarget = true;
  }

  update(deltaMs: number): void {
    const dt = Math.min(Math.max(deltaMs, 0), 64) / 1000;
    const blend = 1 - Math.exp(-dt / APPROACH_SECONDS);
    this.camera.alpha = approach(this.camera.alpha, this.alphaGoal, blend);

    if (this.camera.alpha === this.alphaGoal) {
      this.camera.alpha = this.alphaLand;
      this.alphaGoal = this.alphaLand;
    }

    this.camera.beta = approach(this.camera.beta, this.betaGoal, blend);
    this.viewHeight = approach(this.viewHeight, this.heightGoal, blend);

    if (this.panKeys.size > 0) {
      this.easeTarget = false;
      const step = cameraPanStep(this.camera.alpha, this.viewHeight, dt, {
        forward: this.panKeys.has('KeyW'),
        back: this.panKeys.has('KeyS'),
        left: this.panKeys.has('KeyA'),
        right: this.panKeys.has('KeyD'),
      });
      this.camera.target.x += step.x;
      this.camera.target.z += step.z;
      this.camera.target.y = 0;
    } else if (this.easeTarget) {
      this.camera.target.x = approach(this.camera.target.x, this.targetGoalX, blend);
      this.camera.target.z = approach(this.camera.target.z, this.targetGoalZ, blend);
      this.camera.target.y = 0;

      if (
        Math.abs(this.camera.target.x - this.targetGoalX) < 0.001 &&
        Math.abs(this.camera.target.z - this.targetGoalZ) < 0.001
      ) {
        this.camera.target.x = this.targetGoalX;
        this.camera.target.z = this.targetGoalZ;
        this.easeTarget = false;
      }
    }

    this.applyLens();
  }

  private onPointerDown(event: PointerEvent): void {
    if (event.button === 1 || event.button === 2) {
      event.preventDefault();
      this.easeTarget = false;
      this.camera.inertialPanningX = 0;
      this.camera.inertialPanningY = 0;
    }

    if (event.button !== 2) {
      return;
    }

    this.orbitPointer = event.pointerId;
    this.orbitLastX = event.clientX;
    this.orbitLastY = event.clientY;

    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      if (!(error instanceof DOMException)) {
        throw error;
      }
    }
  }

  private onPointerMove(event: PointerEvent): void {
    if (this.orbitPointer !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - this.orbitLastX;
    const deltaY = event.clientY - this.orbitLastY;
    this.orbitLastX = event.clientX;
    this.orbitLastY = event.clientY;

    if (deltaX === 0 && deltaY === 0) {
      return;
    }

    const next = orbitDrag(
      this.camera.alpha,
      this.camera.beta,
      -deltaX,
      -deltaY,
      this.camera.lowerBetaLimit ?? this.camera.beta,
      this.camera.upperBetaLimit ?? this.camera.beta,
    );
    this.alphaLand = next.alpha;
    this.alphaGoal = next.alpha;
    this.camera.alpha = next.alpha;
    this.betaGoal = next.beta;
    this.camera.beta = next.beta;
  }

  private endOrbit(pointerId: number | null): void {
    if (pointerId === null || this.orbitPointer !== pointerId) {
      return;
    }

    this.orbitPointer = null;
  }

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    const page = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvasPage(event) : unit;
    const steps = Math.max(-3, Math.min(3, (event.deltaY * page) / 100));
    this.heightGoal = clampViewHeight(this.heightGoal * Math.pow(1.12, steps));
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey || typing(event.target)) {
      return;
    }

    if (
      event.code === 'KeyW' ||
      event.code === 'KeyA' ||
      event.code === 'KeyS' ||
      event.code === 'KeyD'
    ) {
      this.panKeys.add(event.code);
      event.preventDefault();
      return;
    }

    if (event.repeat) {
      return;
    }

    if (event.code === 'KeyQ') {
      this.turn(-1);
      event.preventDefault();
      return;
    }

    if (event.code === 'KeyE') {
      this.turn(1);
      event.preventDefault();
      return;
    }

    if (event.code === 'Home') {
      this.restore();
      event.preventDefault();
    }
  }

  private applyLens(): void {
    const height = clampViewHeight(this.viewHeight, this.camera.fov);
    this.camera.radius = radiusForViewHeight(height, this.camera.fov);

    if (this.projection === 'perspective') {
      this.camera.mode = Camera.PERSPECTIVE_CAMERA;
      return;
    }

    const aspect = this.camera.getScene().getEngine().getAspectRatio(this.camera);
    const bounds = orthoBounds(height, aspect > 0.01 ? aspect : 1);
    this.camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    this.camera.orthoLeft = bounds.left;
    this.camera.orthoRight = bounds.right;
    this.camera.orthoTop = bounds.top;
    this.camera.orthoBottom = bounds.bottom;
  }
}

export function createMapCamera(
  scene: Scene,
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  cellSize: number,
  pose?: MapCameraPose,
): MapCameraRig {
  const centerX = (width * cellSize) / 2;
  const centerZ = (height * cellSize) / 2;
  return new MapCameraRig(
    scene,
    canvas,
    width,
    height,
    cellSize,
    pose ?? villagePose(centerX, centerZ),
  );
}

/** Babylon pans with the middle button only. Right drag is owned by the orbit handler. */
function keepMiddleButtonPan(camera: ArcRotateCamera): void {
  const pointers = camera.inputs.attached.pointers;

  if (pointers !== undefined && 'buttons' in pointers) {
    (pointers as { buttons: number[] }).buttons = [1];
  }

  camera._panningMouseButton = 1;
}

function approach(current: number, goal: number, blend: number): number {
  const next = current + (goal - current) * blend;
  return Math.abs(goal - next) < 0.0004 ? goal : next;
}

function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (target.tagName === 'TEXTAREA' || target.isContentEditable) {
    return true;
  }

  return target instanceof HTMLInputElement && target.type !== 'range';
}

function canvasPage(event: WheelEvent): number {
  const height =
    event.currentTarget instanceof HTMLElement ? event.currentTarget.clientHeight : 800;
  return Math.max(height, 1);
}
