import type { FacilityDefinition, InitialFacilityPlacement } from '../construction/types';
import type { ResidentDefinition } from '../resident/types';
import type { TerrainCell, WorldDefinition } from './types';

export const PLAYER_FACILITY_KIND = 'simple-facility';

function terrain(kind: string, buildable: boolean, walkable: boolean): TerrainCell {
  return { kind, buildable, walkable };
}

export function mvpWorldDefinition(): WorldDefinition {
  const width = 16;
  const height = 16;
  const cells = Array.from({ length: width * height }, () => terrain('ground', true, true));
  const set = (x: number, y: number, cell: TerrainCell): void => {
    cells[y * width + x] = cell;
  };

  set(0, 0, terrain('water', false, false));
  set(1, 0, terrain('water', false, false));
  set(0, 1, terrain('water', false, false));
  set(14, 14, terrain('restricted', false, true));
  set(15, 14, terrain('restricted', false, true));
  set(15, 15, terrain('restricted', false, true));

  return {
    width,
    height,
    cellSize: 1,
    terrain: cells,
    naturalElements: [{ id: 'natural-1', x: 8, y: 8, kind: 'unspecified' }],
  };
}

export function mvpFacilityCatalog(): readonly FacilityDefinition[] {
  return [
    { kind: 'builders-workshop', width: 2, depth: 2, rotationAllowed: true },
    { kind: PLAYER_FACILITY_KIND, width: 2, depth: 1, rotationAllowed: true },
    { kind: 'storage', width: 2, depth: 2, rotationAllowed: true },
  ];
}

export function mvpInitialFacilities(): readonly InitialFacilityPlacement[] {
  return [
    { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 2, y: 2 }, rotation: 0 },
    { id: 'storage-1', kind: 'storage', anchor: { x: 10, y: 2 }, rotation: 0 },
  ];
}

/** Provisional stage content for checking movement. This is not a population rule. */
export function mvpResidents(): readonly ResidentDefinition[] {
  return [
    { id: 'resident-1', x: 4, y: 4 },
    { id: 'resident-2', x: 6, y: 5 },
  ];
}
