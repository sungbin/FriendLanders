import { checkFacilityPlacement } from '../construction/facility';
import type {
  ConstructionState,
  FacilityDefinition,
  InitialFacilityPlacement,
} from '../construction/types';
import type { StageDefinition } from '../time/types';
import type { NaturalElement, TerrainCell, WorldDefinition, WorldState } from './types';

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function requireText(value: string, label: string): void {
  if (value.trim() === '') {
    throw new RangeError(`${label} is required.`);
  }
}

function copyTerrain(terrain: readonly TerrainCell[]): TerrainCell[] {
  return terrain.map((cell) => ({
    buildable: cell.buildable,
    walkable: cell.walkable,
    kind: cell.kind,
  }));
}

function copyNaturalElements(elements: readonly NaturalElement[]): NaturalElement[] {
  return elements.map((element) => ({
    id: element.id,
    x: element.x,
    y: element.y,
    kind: element.kind,
  }));
}

function validateWorld(world: WorldDefinition): void {
  if (!isPositiveInteger(world.width) || !isPositiveInteger(world.height)) {
    throw new RangeError('World width and height must be positive integers.');
  }

  if (!Number.isFinite(world.cellSize) || world.cellSize <= 0) {
    throw new RangeError('World cellSize must be a positive finite number.');
  }

  if (world.terrain.length !== world.width * world.height) {
    throw new RangeError('World terrain must contain one cell per grid position.');
  }

  for (const cell of world.terrain) {
    if (typeof cell.buildable !== 'boolean' || typeof cell.walkable !== 'boolean') {
      throw new RangeError('Terrain buildable and walkable flags are required.');
    }

    requireText(cell.kind, 'Terrain kind');
  }

  const naturalIds = new Set<string>();

  for (const element of world.naturalElements) {
    requireText(element.id, 'Natural element id');
    requireText(element.kind, 'Natural element kind');

    if (naturalIds.has(element.id)) {
      throw new RangeError('Natural element ids must be unique.');
    }

    naturalIds.add(element.id);

    const inside =
      Number.isInteger(element.x) &&
      Number.isInteger(element.y) &&
      element.x >= 0 &&
      element.y >= 0 &&
      element.x < world.width &&
      element.y < world.height;

    if (!inside) {
      throw new RangeError('Natural elements must lie inside the world.');
    }
  }
}

function validateCatalog(catalog: readonly FacilityDefinition[]): void {
  if (catalog.length === 0) {
    throw new RangeError('Stage facility catalog is required.');
  }

  const kinds = new Set<string>();

  for (const facility of catalog) {
    requireText(facility.kind, 'Facility kind');

    if (!isPositiveInteger(facility.width) || !isPositiveInteger(facility.depth)) {
      throw new RangeError('Facility width and depth must be positive integers.');
    }

    if (typeof facility.rotationAllowed !== 'boolean') {
      throw new RangeError('Facility rotationAllowed is required.');
    }

    if (kinds.has(facility.kind)) {
      throw new RangeError('Facility kinds must be unique.');
    }

    kinds.add(facility.kind);
  }
}

function emptyConstruction(): ConstructionState {
  return {
    nextOrder: 1,
    nextRoad: 1,
    facilities: [],
    orders: [],
    roads: [],
  };
}

export function createInitialWorld(stage: StageDefinition): {
  world: WorldState;
  construction: ConstructionState;
} {
  validateWorld(stage.world);
  validateCatalog(stage.facilityCatalog);

  if (!Number.isFinite(stage.roadSpeedMultiplier) || stage.roadSpeedMultiplier <= 0) {
    throw new RangeError('Road speed multiplier must be a positive finite number.');
  }

  const world: WorldState = {
    width: stage.world.width,
    height: stage.world.height,
    cellSize: stage.world.cellSize,
    terrain: copyTerrain(stage.world.terrain),
    naturalElements: copyNaturalElements(stage.world.naturalElements),
  };
  const facilities: ConstructionState['facilities'][number][] = [];
  const ids = new Set<string>();

  for (const initial of stage.initialFacilities) {
    requireText(initial.id, 'Initial facility id');

    if (ids.has(initial.id)) {
      throw new RangeError('Initial facility ids must be unique.');
    }

    ids.add(initial.id);
    const check = checkFacilityPlacement(
      stage.facilityCatalog,
      world,
      { ...emptyConstruction(), facilities },
      {
        kind: initial.kind,
        anchor: initial.anchor,
        rotation: initial.rotation,
      },
    );

    if (!check.ok) {
      throw new RangeError(`Initial facility ${initial.id} is not a valid placement.`);
    }

    facilities.push(toFacility(initial, check.cells));
  }

  return {
    world,
    construction: { ...emptyConstruction(), facilities },
  };
}

function toFacility(
  initial: InitialFacilityPlacement,
  cells: readonly { x: number; y: number }[],
): ConstructionState['facilities'][number] {
  return {
    id: initial.id,
    kind: initial.kind,
    anchor: { x: initial.anchor.x, y: initial.anchor.y },
    rotation: initial.rotation,
    cells: cells.map((cell) => ({ x: cell.x, y: cell.y })),
  };
}
