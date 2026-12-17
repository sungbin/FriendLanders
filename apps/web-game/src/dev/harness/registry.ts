import { seedHou001 } from './seeds/hou-001';
import { seedLog001 } from './seeds/log-001';
import { seedLog002 } from './seeds/log-002';
import { seedPop001 } from './seeds/pop-001';
import { lifeSeeds } from './seeds/resident-life';
import type { ScenarioSeed } from './types';

const SEEDS: readonly ScenarioSeed[] = [
  seedLog001,
  seedLog002,
  seedHou001,
  seedPop001,
  ...lifeSeeds,
];

export function listSeeds(): readonly ScenarioSeed[] {
  return SEEDS;
}

export function findSeed(id: string): ScenarioSeed | null {
  return SEEDS.find((seed) => seed.id === id) ?? null;
}
