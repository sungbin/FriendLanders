import { describe, expect, it } from 'vitest';

import { crossedFrame, doorPose, frameAt, handContact, secondsAt } from './transit-clock';

describe('shared door clock', () => {
  it('converts frames at 24 fps without shifting the first frame', () => {
    expect(secondsAt(1)).toBe(0);
    expect(secondsAt(19)).toBeCloseTo(18 / 24);
    expect(frameAt(18 / 24)).toBe(19);
  });

  it('opens to 102 degrees by frame 35, holds through 64, and closes by 80', () => {
    expect(doorPose('enter', 14).angle).toBe(0);
    expect(doorPose('enter', 35).angle).toBe(102);
    expect(doorPose('enter', 64).angle).toBe(102);
    expect(doorPose('enter', 80).angle).toBe(0);
    expect(doorPose('exit', 35).angle).toBe(doorPose('enter', 35).angle);
  });

  it('hides an entering resident after they pass and keeps an exiting resident visible', () => {
    expect(doorPose('enter', 63).residentVisible).toBe(true);
    expect(doorPose('enter', 64).residentVisible).toBe(false);
    expect(doorPose('exit', 1).residentVisible).toBe(true);
    expect(handContact('enter', 19)).toBe(true);
    expect(handContact('enter', 20)).toBe(false);
    expect(handContact('exit', 18)).toBe(true);
    expect(handContact('exit', 19)).toBe(false);
  });

  it('fires a skipped attach or detach marker once', () => {
    expect(crossedFrame(10, 30, 19)).toBe(true);
    expect(crossedFrame(19, 30, 19)).toBe(false);
    expect(crossedFrame(20, 23, 23)).toBe(true);
  });
});
