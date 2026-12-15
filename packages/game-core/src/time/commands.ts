import type { CommandResult, GameState } from './types';

export function pause(state: GameState): CommandResult {
  if (state.time.paused) {
    return { ok: true, state };
  }

  return { ok: true, state: { ...state, time: { ...state.time, paused: true } } };
}

export function resume(state: GameState): CommandResult {
  if (!state.time.paused) {
    return { ok: true, state };
  }

  return { ok: true, state: { ...state, time: { ...state.time, paused: false } } };
}

export function setSpeed(state: GameState, speed: number): CommandResult {
  if (!Number.isFinite(speed) || speed <= 0) {
    return { ok: false, state, reason: 'invalid-speed' };
  }

  if (!state.stage.speeds.includes(speed)) {
    return { ok: false, state, reason: 'unsupported-speed' };
  }

  if (state.time.speed === speed) {
    return { ok: true, state };
  }

  return { ok: true, state: { ...state, time: { ...state.time, speed } } };
}
