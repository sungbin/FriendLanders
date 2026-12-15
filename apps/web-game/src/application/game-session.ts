import { advance, createPlay, MVP_STAGE, pause, queryTime, resume, setSpeed } from 'game-core';
import type { CommandResult, GameState, TimeView } from 'game-core';

import { nextClockSample } from '../infrastructure/frame-clock';

export class GameSession {
  private state: GameState;
  private baselineMs: number | null = null;
  private acceptingTime = false;

  private constructor(state: GameState) {
    this.state = state;
  }

  static newPlay(playId: string): GameSession {
    return new GameSession(createPlay(MVP_STAGE, { playId }));
  }

  query(): TimeView {
    return queryTime(this.state);
  }

  onFrame(nowMs: number, visible: boolean): void {
    if (!visible) {
      this.acceptingTime = false;
      this.baselineMs = null;
      return;
    }

    if (!Number.isFinite(nowMs)) {
      return;
    }

    this.acceptingTime = true;
    const sample = nextClockSample(this.baselineMs, nowMs, true);
    this.baselineMs = sample.baselineMs;

    if (sample.deltaMs !== null) {
      this.apply(sample.deltaMs);
    }
  }

  pause(nowMs: number): void {
    this.flush(nowMs);
    this.state = pause(this.state).state;
  }

  resume(nowMs: number): void {
    this.state = resume(this.state).state;
    this.baselineMs = this.acceptingTime && Number.isFinite(nowMs) ? nowMs : null;
  }

  setSpeed(nowMs: number, speed: number): CommandResult {
    this.flush(nowMs);
    const result = setSpeed(this.state, speed);
    this.state = result.state;
    return result;
  }

  private flush(nowMs: number): void {
    if (!this.acceptingTime || !Number.isFinite(nowMs) || this.baselineMs === null) {
      return;
    }

    const deltaMs = nowMs - this.baselineMs;
    this.baselineMs = nowMs;

    if (Number.isFinite(deltaMs) && deltaMs >= 0) {
      this.apply(deltaMs);
    }
  }

  private apply(deltaMs: number): void {
    const result = advance(this.state, deltaMs);

    if (result.ok) {
      this.state = result.state;
    }
  }
}
