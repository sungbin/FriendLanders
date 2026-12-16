import { bestApproach, cellKey } from '../logistics/approach';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import type { HousingDefinition } from './types';

/** Stable index into the houses that still have room. The distribution itself is not a new rule. */
export function housingChoice(seed: number, residentId: string, count: number): number {
  let hash = seed | 0;

  for (let index = 0; index < residentId.length; index += 1) {
    hash = Math.imul(hash ^ residentId.charCodeAt(index), 0x5bd1e995);
  }

  return (hash >>> 0) % count;
}

/**
 * Fills empty homes from the stage resident order.
 * Occupancy is counted from `homeFacilityId`. A missing house clears that id.
 */
export function assignHomes(state: GameState): GameState {
  const capacities = new Map(
    state.stage.housingCatalog.map((item) => [item.facilityKind, item.residentCapacity]),
  );
  const houses = state.construction.facilities
    .filter((facility) => capacities.has(facility.kind))
    .slice()
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  const houseIds = new Set(houses.map((house) => house.id));
  let residents = state.residents.map((resident) =>
    resident.homeFacilityId !== null && !houseIds.has(resident.homeFacilityId)
      ? { ...resident, homeFacilityId: null }
      : resident,
  );
  const occupancy = new Map<string, number>();

  for (const resident of residents) {
    if (resident.homeFacilityId === null) {
      continue;
    }

    occupancy.set(resident.homeFacilityId, (occupancy.get(resident.homeFacilityId) ?? 0) + 1);
  }

  const living = new Set(residents.map((resident) => resident.id));
  const order = state.stage.residents.map((resident) => resident.id).filter((id) => living.has(id));

  for (const resident of residents) {
    if (!order.includes(resident.id)) {
      order.push(resident.id);
    }
  }

  for (const id of order) {
    const resident = residents.find((item) => item.id === id);

    if (resident === undefined || resident.homeFacilityId !== null) {
      continue;
    }

    const open = houses.filter(
      (house) => (occupancy.get(house.id) ?? 0) < (capacities.get(house.kind) ?? 0),
    );

    if (open.length === 0) {
      continue;
    }

    const chosen = open[housingChoice(state.stage.housingSeed, id, open.length)];

    if (chosen === undefined) {
      continue;
    }

    occupancy.set(chosen.id, (occupancy.get(chosen.id) ?? 0) + 1);
    residents = residents.map((item) =>
      item.id === id ? { ...item, homeFacilityId: chosen.id } : item,
    );
  }

  return residents === state.residents ? state : { ...state, residents };
}

export function homeApproach(state: GameState, residentId: string): GridCoord | null {
  const resident = state.residents.find((item) => item.id === residentId);
  const house =
    resident?.homeFacilityId === undefined || resident.homeFacilityId === null
      ? undefined
      : state.construction.facilities.find((facility) => facility.id === resident.homeFacilityId);

  if (resident === undefined || house === undefined) {
    return null;
  }

  const blocked = new Set(house.cells.map((cell) => cellKey(cell.x, cell.y)));
  return bestApproach(state, resident.cell, house.cells, blocked)?.cell ?? null;
}

export function validateHousingCatalog(catalog: readonly HousingDefinition[], seed: number): void {
  if (!Number.isSafeInteger(seed)) {
    throw new RangeError('Housing seed must be a safe integer.');
  }

  const kinds = new Set<string>();

  for (const definition of catalog) {
    if (definition.facilityKind.trim() === '') {
      throw new RangeError('Housing facility kind is required.');
    }

    if (kinds.has(definition.facilityKind)) {
      throw new RangeError('Housing facility kinds must be unique.');
    }

    if (!Number.isSafeInteger(definition.residentCapacity) || definition.residentCapacity < 1) {
      throw new RangeError('Housing capacity must be a positive safe integer.');
    }

    kinds.add(definition.facilityKind);
  }
}
