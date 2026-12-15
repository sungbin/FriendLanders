import { unitsPerTick } from './scale';
import type { GameState, StageDefinition } from './types';

export function createPlay(definition: StageDefinition, options: { playId: string }): GameState {
  if (options.playId.trim() === '') {
    throw new RangeError('playId is required.');
  }

  if (definition.stageId.trim() === '') {
    throw new RangeError('stageId is required.');
  }

  const speeds = [...definition.speeds];

  if (
    speeds.length === 0 ||
    speeds.some((speed) => !Number.isFinite(speed) || speed <= 0) ||
    new Set(speeds).size !== speeds.length
  ) {
    throw new RangeError('Stage speeds must be unique positive finite numbers.');
  }

  if (!speeds.includes(1)) {
    throw new RangeError('Stage speeds must include 1.');
  }

  unitsPerTick(definition.realSecondsPerDay, definition.ticksPerDay);

  return {
    playId: options.playId,
    stageId: definition.stageId,
    stage: {
      stageId: definition.stageId,
      realSecondsPerDay: definition.realSecondsPerDay,
      ticksPerDay: definition.ticksPerDay,
      speeds: Object.freeze(speeds),
    },
    time: {
      day: 1,
      minuteOfDay: 0,
      paused: false,
      speed: 1,
      accumulatorUnits: 0n,
      accumulatorFraction: 0,
    },
  };
}
