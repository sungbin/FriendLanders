import {
  placeFacility,
  placeRoad,
  plantTree,
  registerPlot,
  setWorkerTarget,
  sowCrop,
  placePot,
  sowPot,
  type CommandResult,
  type GameState,
  type StageDefinition,
  type WorldDefinition,
} from 'game-core';
import type { ScenarioSeed } from './types';
import type { DetailScene } from '../detail/plan';

type MapPlan = {
  rows: readonly string[];
  legend: Readonly<Record<string, WorldDefinition['terrain'][number]>>;
  cellSize: number;
  naturalElements: WorldDefinition['naturalElements'];
};
type OpeningAction =
  | { kind: 'road'; cell: Parameters<typeof placeRoad>[1] }
  | { kind: 'build'; request: Parameters<typeof placeFacility>[1] }
  | { kind: 'workers'; facilityId: string; count: number }
  | { kind: 'tree'; request: Parameters<typeof plantTree>[1] }
  | { kind: 'plot'; request: Parameters<typeof registerPlot>[1]; cropId?: string }
  | { kind: 'pot'; id: string; x: number; y: number; speciesId?: string };
type Info = Pick<ScenarioSeed, 'id' | 'version' | 'name' | 'description'>;
export type WorldPlan = Info & {
  world: {
    map: MapPlan | WorldDefinition;
    stage: Omit<StageDefinition, 'world' | 'stageId'>;
    opening: readonly OpeningAction[];
  };
  checks: Omit<ScenarioSeed, keyof Info | 'createStage' | 'setup'>;
};
export type ScenePlan = Info & { world: null } & (
    { scene: DetailScene } | { start: () => Promise<void> }
  );
export type ScenarioPlan = WorldPlan | ScenePlan;

export function compileMap(map: MapPlan | WorldDefinition): WorldDefinition {
  if ('terrain' in map) return structuredClone(map);
  const lines = map.rows.map((row) => Array.from(row));
  const width = lines[0]?.length;
  if (!width || lines.some((row) => row.length !== width))
    throw Error('Map requires rectangular, non-empty rows');
  const terrain = lines.flatMap((row, y) =>
    row.map((symbol, x) => {
      const tile = map.legend[symbol];
      if (!tile) throw Error('Unknown terrain ' + symbol + ' at ' + x + ',' + y);
      return { ...tile };
    }),
  );
  return {
    width,
    height: lines.length,
    cellSize: map.cellSize,
    terrain,
    naturalElements: map.naturalElements.map((n) => ({ ...n })),
  };
}
function applyOpening(state: GameState, action: OpeningAction): GameState {
  function checked(result: CommandResult) {
    if (!result.ok) throw Error(result.reason);
    return result.state;
  }
  switch (action.kind) {
    case 'road':
      return checked(placeRoad(state, action.cell));
    case 'build':
      return checked(placeFacility(state, action.request));
    case 'workers':
      return checked(setWorkerTarget(state, action.facilityId, action.count));
    case 'tree':
      return checked(plantTree(state, action.request));
    case 'plot': {
      const s = checked(registerPlot(state, action.request));
      return action.cropId === undefined
        ? s
        : checked(sowCrop(s, { plotId: action.request.plotId, cropId: action.cropId }));
    }
    case 'pot': {
      const { id, x, y, speciesId } = action;
      if (
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        x < 0 ||
        y < 0 ||
        x >= state.world.width ||
        y >= state.world.height
      )
        throw Error('Pot outside map');
      if (state.nursery?.pots.some((p) => p.id === id || (p.x === x && p.y === y)))
        throw Error('Duplicate pot');
      const s = placePot(state, { id, x, y, phase: 'empty', speciesId: null, sownAt: null });
      return speciesId === undefined ? s : checked(sowPot(s, id, speciesId));
    }
  }
}
export function compileWorld(plan: WorldPlan): ScenarioSeed {
  const { id, name, version, description, world, checks } = plan;
  return {
    ...checks,
    id,
    name,
    version,
    description,
    createStage() {
      return {
        ...structuredClone(world.stage),
        stageId: 'dev-' + id,
        world: compileMap(world.map),
      };
    },
    setup(state) {
      return world.opening.reduce((s, action, i) => {
        try {
          return applyOpening(s, action);
        } catch (error) {
          throw Error(id + ' opening[' + i + '] ' + action.kind + ': ' + String(error));
        }
      }, state);
    },
  };
}
