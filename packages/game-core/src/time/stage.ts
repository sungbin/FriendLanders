import type { StageDefinition } from './types';

export const MVP_STAGE: StageDefinition = Object.freeze({
  stageId: 'mvp-single-city',
  realSecondsPerDay: 60,
  ticksPerDay: 1_440,
  speeds: Object.freeze([1, 2, 4]),
});
