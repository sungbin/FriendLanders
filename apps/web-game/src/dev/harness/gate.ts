import { findSeed, listSeeds, scenes } from './registry';
import type { ScenarioSeed } from './types';

export type ScenarioBoot =
  | { kind: 'play' }
  | { kind: 'scene'; scene: (typeof scenes)[number] }
  | { kind: 'list'; seeds: readonly ScenarioSeed[] }
  | { kind: 'error'; id: string }
  | { kind: 'run'; seed: ScenarioSeed };

/** Dev builds opt in with ?scenario=. A production build never opens the harness. */
export function resolveScenario(search: string, dev: boolean): ScenarioBoot {
  if (!dev) {
    return { kind: 'play' };
  }

  const id = new URLSearchParams(search).get('scenario');

  if (id === null) {
    return { kind: 'play' };
  }

  if (id === 'list') {
    return { kind: 'list', seeds: listSeeds() };
  }

  const scene = scenes.find((item) => item.id === id);
  if (scene) return { kind: 'scene', scene };
  const seed = findSeed(id);

  if (seed === null) {
    return { kind: 'error', id };
  }

  return { kind: 'run', seed };
}
