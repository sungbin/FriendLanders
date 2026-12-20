import type { ScenePlan } from '../blueprint';
export const stoneScene = {
  id: 'SCENE-001',
  version: 1,
  name: '석재 한 개 옮기기',
  world: null,
  scene: {
    camera: {
      target: [-0.28, 0.6, 0.85],
      radius: 7.2,
      alpha: -1.5707963267948966,
      beta: 1.08,
    },
    objects: [
      {
        id: 'mine',
        model: 'buildings/quarry/quarry',
        at: [-2.43, 0, 1.4],
        scale: 1.28,
      },
      {
        id: 'store',
        model: 'buildings/storage/storage',
        at: [1.02, 0, 1.4],
        scale: 0.56,
      },
      {
        id: 'worker',
        model: 'production/quarry-worker-man',
        at: [-2.16, 0, 0.23],
      },
      {
        id: 'stone',
        model: 'production/stone-load',
        at: {
          object: 'mine',
          socket: 'output-stone',
        },
      },
    ],
    timeline: [
      {
        name: '집기',
        seconds: 2,
        motions: {
          worker: {
            from: [-2.16, 0, 0.23],
            face: {
              object: 'mine',
              socket: 'output-stone',
            },
            clip: 'pick-up',
          },
        },
        id: 'pickup',
      },
      {
        name: '운반',
        seconds: 4,
        motions: {
          worker: {
            from: [-2.16, 0, 0.23],
            to: [1.65, 0, 0.37],
            via: [
              [-1.75, 0, -0.48],
              [1.32, 0, -0.48],
            ],
            face: [3, 0, -0.48],
            clip: 'carry-stone',
            cycles: 4,
          },
        },
        id: 'carry',
      },
      {
        name: '내려놓기',
        seconds: 2,
        motions: {
          worker: {
            from: [1.65, 0, 0.37],
            face: {
              object: 'store',
              socket: 'stored-stone',
            },
            clip: 'put-down',
          },
        },
        id: 'drop',
      },
      {
        name: '복귀',
        seconds: 4,
        motions: {
          worker: {
            from: [1.65, 0, 0.37],
            to: [-2.16, 0, 0.23],
            via: [
              [1.32, 0, -0.48],
              [-1.75, 0, -0.48],
            ],
            face: [-3, 0, -0.48],
            clip: 'walk',
            cycles: 4,
          },
        },
        id: 'return',
      },
    ],
    transfers: [
      {
        id: 'stone',
        at: 1,
        target: {
          object: 'worker',
          sockets: ['grip-L', 'grip-R'],
        },
      },
      {
        id: 'stone',
        at: 7,
        target: {
          object: 'store',
          sockets: ['stored-stone'],
        },
      },
    ],
  },
  description: '집기 · 운반 · 내려놓기 · 복귀',
} satisfies ScenePlan;
