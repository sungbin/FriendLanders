import {
  canBuildFacility,
  createPlay,
  doorFrontCells,
  footprintCells,
  isWalkable,
  MVP_STAGE,
  type GameState,
  type StageDefinition,
} from 'game-core';
import {
  CAMPAIGN_MAPS,
  campaignMapByIslandId,
  campaignMapByStageId,
  parseTerrainRows,
  type CampaignMap,
} from '../../../../packages/game-content/src/maps';

import { townStage } from './town';

export { CAMPAIGN_MAPS, campaignMapByIslandId, campaignMapByStageId };
export type { CampaignMap };

function key(x: number, y: number): string {
  return `${x},${y}`;
}

function occupiedCells(stage: StageDefinition): Set<string> {
  const occupied = new Set<string>();
  for (const facility of stage.initialFacilities) {
    const definition = stage.facilityCatalog.find((item) => item.kind === facility.kind);
    if (definition === undefined) {
      throw new RangeError(`Unknown initial facility kind ${facility.kind}.`);
    }
    for (const cell of footprintCells(
      facility.anchor,
      definition.width,
      definition.depth,
      facility.rotation,
    )) {
      occupied.add(key(cell.x, cell.y));
    }
  }
  return occupied;
}

function walkableNeighbors(state: GameState, x: number, y: number): { x: number; y: number }[] {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ].filter((cell) => isWalkable(state, cell));
}

function reachable(
  state: GameState,
  start: { x: number; y: number },
  goal: { x: number; y: number },
) {
  if (!isWalkable(state, start) || !isWalkable(state, goal)) return false;
  const seen = new Set<string>([key(start.x, start.y)]);
  const queue = [start];
  while (queue.length > 0) {
    const cell = queue.shift()!;
    if (cell.x === goal.x && cell.y === goal.y) return true;
    for (const next of walkableNeighbors(state, cell.x, cell.y)) {
      const id = key(next.x, next.y);
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(next);
    }
  }
  return false;
}

function facilityDoors(state: GameState, facilityId: string): { x: number; y: number }[] {
  const facility = state.construction.facilities.find((item) => item.id === facilityId);
  if (facility === undefined) {
    throw new RangeError(`Missing initial facility ${facilityId}.`);
  }
  return doorFrontCells(facility.anchor, facility.rotation, facility.cells);
}

function hasFishingSite(state: GameState): boolean {
  const { width, height } = state.world;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (canBuildFacility(state, { kind: 'fishing-hut', anchor: { x, y }, rotation: 0 }).ok) {
        return true;
      }
    }
  }
  return false;
}

export function campaignWorld(map: CampaignMap): StageDefinition['world'] {
  return {
    width: map.width,
    height: map.height,
    cellSize: 1,
    terrain: parseTerrainRows(map.rows, map.width, map.height),
    naturalElements: map.naturalElements.map((element) => ({ ...element })),
  };
}

export function campaignBaseStage(map: CampaignMap): StageDefinition {
  const world = campaignWorld(map);
  if (world.terrain.length !== map.width * map.height) {
    throw new RangeError('World terrain must contain one cell per grid position.');
  }

  return {
    ...MVP_STAGE,
    stageId: map.stageId,
    cityId: `${map.stageId}-city`,
    world,
    initialFacilities: map.initialFacilities.map((facility) => ({
      ...facility,
      anchor: { ...facility.anchor },
    })),
    residents: map.residents.map((resident) => ({ ...resident })),
    initialSources: map.initialSources.map((source) => ({ ...source })),
    initialStorage: map.initialStorage.map((slot) => ({ ...slot })),
    gatheringCatalog: map.gathering.map((entry) => ({ ...entry })),
    mealQuantity: 1,
    foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
    initialFood: map.residents.map((resident, index) => ({
      residentId: resident.id,
      hungryAt: 480 + (index === 0 ? 0 : 1440),
      lastMealAt: 480,
    })),
  };
}

export function assertCampaignPlayable(
  stage: StageDefinition,
  playId = 'campaign-check',
): GameState {
  const state = createPlay(stage, { playId });
  const occupied = occupiedCells(stage);

  for (const resident of stage.residents) {
    if (occupied.has(key(resident.x, resident.y))) {
      throw new RangeError(`Resident ${resident.id} starts on a facility.`);
    }
  }

  for (const source of stage.initialSources) {
    const inside =
      source.x >= 0 &&
      source.y >= 0 &&
      source.x < stage.world.width &&
      source.y < stage.world.height;
    if (!inside) {
      throw new RangeError(`Gather source ${source.id} is outside the world.`);
    }
  }

  const workshopDoors = facilityDoors(state, 'workshop-1').filter((cell) =>
    isWalkable(state, cell),
  );
  const storageDoors = facilityDoors(state, 'storage-1').filter((cell) => isWalkable(state, cell));
  if (workshopDoors.length === 0) {
    throw new RangeError('Workshop entrance is blocked.');
  }
  if (storageDoors.length === 0) {
    throw new RangeError('Storage entrance is blocked.');
  }

  for (const resident of state.residents) {
    const start = { x: resident.cell.x, y: resident.cell.y };
    if (!workshopDoors.some((door) => reachable(state, start, door))) {
      throw new RangeError(`Resident ${resident.id} cannot reach the workshop.`);
    }
    if (!storageDoors.some((door) => reachable(state, start, door))) {
      throw new RangeError(`Resident ${resident.id} cannot reach storage.`);
    }
  }

  const hasWater = state.world.terrain.some((cell) => cell.kind === 'water');
  if (hasWater && !hasFishingSite(state)) {
    throw new RangeError('Water is present but no fishing hut site is available.');
  }

  return state;
}

export function campaignDefinitionFromMap(
  map: CampaignMap,
): NonNullable<StageDefinition['campaign']> {
  return {
    title: map.title,
    summary: map.summary,
    nextStageId: map.nextStageId,
    required: map.requiredGoals.map((goal) => ({ ...goal })),
    optional: map.optionalGoals.map((goal) => ({ ...goal })),
  };
}

export function stageFromMap(map: CampaignMap, override?: unknown): StageDefinition {
  const built = townStage(campaignBaseStage(map), false, override);
  const stage = {
    ...built,
    residents: built.residents.map((resident) => ({
      ...resident,
      bornAtMinute: resident.bornAtMinute ?? -built.adultAtMinute,
    })),
    campaign: campaignDefinitionFromMap(map),
  };
  assertCampaignPlayable(stage, `${map.stageId}-check`);
  return stage;
}

export function campaignStage(stageId: string, override?: unknown): StageDefinition {
  const map = campaignMapByStageId(stageId);
  if (map === undefined) {
    throw new RangeError(`Unknown campaign stage ${stageId}.`);
  }
  return stageFromMap(map, override);
}

export function openingTownStage(stageParam: string | null, override?: unknown): StageDefinition {
  const map = campaignMapByIslandId(stageParam);
  return map === undefined
    ? townStage(MVP_STAGE, false, override)
    : campaignStage(map.stageId, override);
}

export function isTownStageId(stageId: string): boolean {
  return stageId === MVP_STAGE.stageId || campaignMapByStageId(stageId) !== undefined;
}

export function townCameraTarget(stage: StageDefinition): { x: number; z: number } {
  const points = [
    ...stage.initialFacilities.map((facility) => facility.anchor),
    ...stage.residents.map((resident) => ({ x: resident.x, y: resident.y })),
  ];
  if (points.length === 0) {
    return { x: stage.world.width / 2, z: stage.world.height / 2 };
  }
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length + 0.5,
    z: points.reduce((sum, point) => sum + point.y, 0) / points.length + 0.5,
  };
}

export function campaignMapStats(stage: StageDefinition): {
  width: number;
  height: number;
  cells: number;
  buildable: number;
  walkable: number;
  water: number;
} {
  return {
    width: stage.world.width,
    height: stage.world.height,
    cells: stage.world.width * stage.world.height,
    buildable: stage.world.terrain.filter((cell) => cell.buildable).length,
    walkable: stage.world.terrain.filter((cell) => cell.walkable).length,
    water: stage.world.terrain.filter((cell) => cell.kind === 'water').length,
  };
}
