import { monitoring, pass } from '../runner';
import type { WorldPlan } from '../blueprint';
import { seedLog001 } from './log-001';
const base = seedLog001.createStage();
const {
  requirements,
  testCases,
  randomSeed,
  timeoutGameMinutes,
  userWaitGameMinutes,
  bind,
  completion,
} = seedLog001;
export const riverPlan: WorldPlan = {
  id: 'SEED-WORLD-001',
  version: 1,
  name: '물길을 건너 목재 입고',
  description: '서쪽 주민이 유일한 통로 (7,6)를 지나 동쪽에서 목재를 수거하고 창고에 입고한다.',
  world: {
    map: {
      cellSize: 1,
      legend: {
        '.': { kind: 'ground', walkable: true, buildable: true },
        '~': { kind: 'water', walkable: false, buildable: false },
      },
      rows: [
        '.......~........',
        '.......~........',
        '.......~........',
        '.......~........',
        '.......~........',
        '.......~........',
        '................',
        '.......~........',
        '.......~........',
        '.......~........',
        '.......~........',
        '.......~........',
      ],
      naturalElements: [{ id: 'tree-1', kind: 'timber', x: 8, y: 8 }],
    },
    stage: {
      ...base,
      initialFacilities: [
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 4, y: 4 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 11, y: 8 }, rotation: 0 },
      ],
      residents: [{ id: 'resident-1', x: 5, y: 8 }],
      initialSources: [
        { id: 'tree-1', kind: 'timber', resourceId: 'wood', quantity: 4, x: 8, y: 8 },
      ],
      initialStorage: [],
    },
    opening: [
      { kind: 'road', cell: { x: 6, y: 6 } },
      { kind: 'road', cell: { x: 7, y: 6 } },
      { kind: 'road', cell: { x: 8, y: 6 } },
      { kind: 'workers', facilityId: 'gather-1', count: 1 },
    ],
  },
  checks: {
    requirements,
    testCases,
    randomSeed,
    timeoutGameMinutes,
    userWaitGameMinutes,
    bind,
    completion,
    instructions: [
      'Resume을 누르고 주민이 물길 사이 도로를 건너는지 확인하세요.',
      '목재 입고와 예약 해제 후 PASS를 확인하세요.',
    ],
    assertions: [
      ...seedLog001.assertions,
      {
        id: 'WORLD001-CROSS',
        name: '유일한 통로 통과',
        kind: 'EVENTUAL',
        required: true,
        testCases: ['TC-A01'],
        requirements: [],
        purpose: '물길 우회 경로 확인',
        expected: 'resident-1 @ (7,6)',
        timeoutGameMinutes: 180,
        judge({ observation }) {
          return observation.residents.some((r) => r.id === 'resident-1' && r.x === 7 && r.y === 6)
            ? pass(this.expected, '(7,6)', ['resident-1'])
            : monitoring('통로 진입 대기');
        },
      },
    ],
  },
};
