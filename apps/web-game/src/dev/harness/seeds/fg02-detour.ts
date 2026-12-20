import { MVP_STAGE, setDestination, type GameState } from 'game-core';

const blocked = [
  { x: 1, y: 1 },
  { x: 2, y: 1 },
  { x: 3, y: 1 },
  { x: 4, y: 1 },
];

function sample(state: GameState) {
  const resident = state.residents[0];
  return {
    x: resident?.cell.x ?? -1,
    y: resident?.cell.y ?? -1,
    nextX: resident?.nextCell?.x ?? null,
    nextY: resident?.nextCell?.y ?? null,
    status: resident?.status ?? 'missing',
  };
}

export type DetourTrace = readonly ReturnType<typeof sample>[];

function onWater(x: number, y: number): boolean {
  return blocked.some((cell) => cell.x === x && cell.y === y);
}

export const detour = {
  id: 'SEED-FG02-DETOUR',
  version: 1,
  stepMs: 50,
  steps: 120,
  createStage() {
    const width = 6;
    const height = 3;
    return {
      ...MVP_STAGE,
      stageId: 'fg02-detour',
      world: {
        width,
        height,
        cellSize: 1,
        terrain: Array.from({ length: width * height }, (_, index) => {
          const x = index % width;
          const y = Math.floor(index / width);
          const water = onWater(x, y);
          return {
            kind: water ? 'water' : 'ground',
            buildable: !water,
            walkable: !water,
          };
        }),
        naturalElements: [],
      },
      initialFacilities: [],
      initialStorage: [],
      storageCatalog: [],
      residents: [{ id: 'resident-1', x: 0, y: 1 }],
      laborCatalog: [],
      initialLaborEligibility: [],
      gatheringCatalog: [],
      initialSources: [],
      constructionCatalog: [],
      productionCatalog: [],
      foodCatalog: [],
      mealQuantity: 0,
      initialFood: [],
      workStartMinute: 0,
      workEndMinute: 1439,
      sleepStartMinute: 0,
      sleepEndMinute: 0,
      lifeWanderRadius: 0,
    };
  },
  setup(state: GameState) {
    const order = setDestination(state, 'resident-1', { x: 5, y: 1 });
    if (!order.ok) throw Error(order.reason);
    return order.state;
  },
  sample,
  checks: {
    around(trace: DetourTrace) {
      const entered = trace.findIndex(
        (row) =>
          onWater(row.x, row.y) ||
          (row.nextX !== null && row.nextY !== null && onWater(row.nextX, row.nextY)),
      );
      const around = trace.findIndex((row) => row.y !== 1);
      const end = trace.at(-1);
      return {
        pass:
          trace[0]?.x === 0 &&
          trace[0]?.y === 1 &&
          around > 0 &&
          entered === -1 &&
          end?.status === 'idle' &&
          end.x === 5 &&
          end.y === 1,
        actual: JSON.stringify({ around, entered, end, steps: trace.length }),
      };
    },
  },
};
