/** 24 fps clips. Frame 1 is time 0. A skipped frame still crosses a marker once. */
export const CLIP_FPS = 24;

export function frameAt(seconds: number): number {
  if (!(seconds >= 0)) {
    return 1;
  }

  return Math.floor(seconds * CLIP_FPS) + 1;
}

export function secondsAt(frame: number): number {
  return (frame - 1) / CLIP_FPS;
}

/** True only on the sample that first reaches the marker. */
export function crossedFrame(previous: number, next: number, marker: number): boolean {
  return previous < marker && next >= marker;
}

export type DoorPose = {
  /** Degrees, opening outward. 0 is closed. */
  angle: number;
  /** Enter hides the resident after they have passed the threshold. */
  residentVisible: boolean;
};

const DOOR_OPEN = 102;

/** Shared clock for one resident and one house door. Frames are 1..80. */
export function doorPose(action: 'enter' | 'exit', frame: number): DoorPose {
  const clamped = Math.min(80, Math.max(1, frame));
  let angle = 0;

  if (clamped >= 35 && clamped <= 64) {
    angle = DOOR_OPEN;
  } else if (clamped > 14 && clamped < 35) {
    angle = (DOOR_OPEN * (clamped - 14)) / (35 - 14);
  } else if (clamped > 64) {
    angle = (DOOR_OPEN * (80 - clamped)) / (80 - 64);
  }

  const residentVisible = action === 'exit' ? true : clamped < 64;

  return { angle, residentVisible };
}

export function handContact(action: 'enter' | 'exit', frame: number): boolean {
  if (action === 'enter') {
    return frame >= 14 && frame <= 19;
  }

  return frame >= 14 && frame <= 18;
}
