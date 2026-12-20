import type { GameState } from '../time/types';
import { forestryBlocksCell } from '../forestry/query';
import { footprintCells, inspectCell } from '../world/grid';
import type { Rotation, WorldState } from '../world/types';
import type {
  ConstructionState,
  FacilityCheck,
  FacilityDefinition,
  FacilityPlacementRequest,
} from './types';

function isRotation(value: number): value is Rotation {
  return value === 0 || value === 90 || value === 180 || value === 270;
}

function findKind(
  catalog: readonly FacilityDefinition[],
  kind: string,
): FacilityDefinition | undefined {
  return catalog.find((facility) => facility.kind === kind);
}

/**
 * Spatial facility check. Natural elements are visible on the cell inspection
 * and are intentionally not read here: their effect on placement is undefined.
 * The first failing footprint cell, in unrotated dx/dy order, supplies the reason.
 */
export function checkFacilityPlacement(
  catalog: readonly FacilityDefinition[],
  world: WorldState,
  construction: ConstructionState,
  request: FacilityPlacementRequest,
): FacilityCheck {
  const definition = findKind(catalog, request.kind);

  if (definition === undefined) {
    return { ok: false, reason: 'unknown-kind', cells: [] };
  }

  if (!isRotation(request.rotation) || (!definition.rotationAllowed && request.rotation !== 0)) {
    return { ok: false, reason: 'rotation-not-allowed', cells: [] };
  }

  const cells = footprintCells(
    request.anchor,
    definition.width,
    definition.depth,
    request.rotation,
  );

  for (const cell of cells) {
    const inspected = inspectCell(world, construction, cell.x, cell.y);

    if (!inspected.inBounds) {
      return { ok: false, reason: 'out-of-bounds', cells };
    }

    if (!inspected.buildable) {
      return { ok: false, reason: 'not-buildable', cells };
    }

    if (inspected.occupied) {
      return { ok: false, reason: 'occupied', cells };
    }
  }

  if (
    definition.adjacentTerrain !== undefined &&
    !cells.some(({ x, y }) =>
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(
        ([dx, dy]) =>
          inspectCell(world, construction, x + dx!, y + dy!).terrainKind ===
          definition.adjacentTerrain,
      ),
    )
  )
    return { ok: false, reason: 'not-buildable', cells };
  return { ok: true, cells };
}

export function canBuildFacility(
  state: GameState,
  request: FacilityPlacementRequest,
): FacilityCheck {
  const placed = checkFacilityPlacement(
    state.stage.facilityCatalog,
    state.world,
    state.construction,
    request,
  );

  if (!placed.ok) {
    return placed;
  }

  if (placed.cells.some((cell) => forestryBlocksCell(state, cell.x, cell.y))) {
    return { ok: false, reason: 'occupied', cells: placed.cells };
  }

  return placed;
}
