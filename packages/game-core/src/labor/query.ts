import { canWork } from '../population/life';
import type { GameState } from '../time/types';
import type { LaborState, StaffingRequest } from './types';

export type FacilityLaborView = {
  facilityId: string;
  generalTarget: number;
  generalAssignedIds: readonly string[];
  assignedHeroIds: readonly string[];
  shortage: number;
  availableGeneralCount: number;
  acquiredHeroCount: number;
  maxWorkers: number;
};

/** Eligible, not an acquired hero, and not already in a general assignment. */
export function availableGeneralIds(state: GameState, labor: LaborState = state.labor): string[] {
  const heroes = new Set(state.acquiredHeroes.map((hero) => hero.id));
  const assigned = new Set(
    labor.facilities.flatMap((facility) => [...facility.generalAssignedIds]),
  );
  const eligible = new Set(
    labor.eligibility.filter((record) => record.eligible).map((record) => record.residentId),
  );

  return state.residents
    .map((resident) => resident.id)
    .filter((id) => eligible.has(id) && !heroes.has(id) && !assigned.has(id) && canWork(state, id))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

export function queryFacilityLabor(state: GameState, facilityId: string): FacilityLaborView | null {
  const facility = state.labor.facilities.find((item) => item.facilityId === facilityId);

  if (facility === undefined) {
    return null;
  }

  const site = state.construction.facilities.find((item) => item.id === facilityId);
  const definition = state.stage.laborCatalog.find((item) => item.facilityKind === site?.kind);
  const assigned = facility.generalAssignedIds.length;

  return {
    facilityId,
    generalTarget: facility.generalTarget,
    generalAssignedIds: facility.generalAssignedIds,
    assignedHeroIds: facility.assignedHeroIds,
    shortage: Math.max(0, facility.generalTarget - assigned),
    availableGeneralCount: availableGeneralIds(state).length,
    acquiredHeroCount: state.acquiredHeroes.length,
    maxWorkers: definition?.maxWorkers ?? 0,
  };
}

export function queryLaborQueue(state: GameState): readonly StaffingRequest[] {
  return [...state.labor.queue].sort((left, right) => left.sequence - right.sequence);
}
