import { compileWorld, type ScenePlan } from './blueprint';
import { riverPlan } from './seeds/world-001';
import { stoneScene } from './seeds/detail-001';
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
  compileWorld(riverPlan),
];

export function listSeeds(): readonly ScenarioSeed[] {
  return SEEDS;
}

export function findSeed(id: string): ScenarioSeed | null {
  return SEEDS.find((seed) => seed.id === id) ?? null;
}

export const scenes: readonly ScenePlan[] = [
  stoneScene,
  {
    id: 'SCENE-006',
    version: 1,
    name: '주민 장면',
    description: '6번 마을',
    world: null,
    start: async () => (await import('../showcase-six')).startVillageSix(),
  },
  {
    id: 'SCENE-011',
    version: 1,
    name: '제재소의 하루',
    description: '출퇴근 · 생산 · 직송 · 교체 · 철거',
    world: null,
    start: async () => (await import('../showcase-eleven')).startVillageEleven(),
  },
  {
    id: 'SCENE-012',
    version: 1,
    name: '과수원과 밭',
    description: '열매 현장 식사 · 창고 회복 · 자동 재파종',
    world: null,
    start: async () => (await import('../showcase-twelve')).startVillageTwelve(),
  },
  {
    id: 'SCENE-008',
    version: 1,
    name: '생산 검증',
    description: '채석장과 묘목',
    world: null,
    start: async () => (await import('../showcase-eight')).startVillageEight(),
  },
];
