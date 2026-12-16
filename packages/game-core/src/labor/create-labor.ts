import type { FacilityInstance } from '../construction/types';
import type { StageDefinition } from '../time/types';
import type {
  AcquiredHero,
  FacilityLaborState,
  HeroDefinition,
  LaborDefinition,
  LaborEligibilityRecord,
  LaborState,
} from './types';

function requireText(value: string, label: string): void {
  if (value.trim() === '') {
    throw new RangeError(`${label} is required.`);
  }
}

function positiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function validateCatalogs(stage: StageDefinition): void {
  const kinds = new Set<string>();

  for (const definition of stage.laborCatalog) {
    requireText(definition.facilityKind, 'Labor facility kind');

    if (kinds.has(definition.facilityKind)) {
      throw new RangeError('Labor facility kinds must be unique.');
    }

    if (!positiveInteger(definition.maxWorkers)) {
      throw new RangeError('Labor maxWorkers must be a positive safe integer.');
    }

    kinds.add(definition.facilityKind);
  }

  const heroes = new Set<string>();

  for (const hero of stage.heroCatalog) {
    requireText(hero.id, 'Hero id');

    if (heroes.has(hero.id)) {
      throw new RangeError('Hero ids must be unique.');
    }

    heroes.add(hero.id);
  }
}

function copyAcquiredHeroes(stage: StageDefinition): readonly AcquiredHero[] {
  const defined = new Set(stage.heroCatalog.map((hero) => hero.id));
  const seen = new Set<string>();

  return Object.freeze(
    stage.initialAcquiredHeroes.map((hero) => {
      requireText(hero.id, 'Acquired hero id');

      if (!defined.has(hero.id) || seen.has(hero.id)) {
        throw new RangeError('Acquired heroes must be unique defined heroes.');
      }

      if (hero.cityId !== stage.cityId) {
        throw new RangeError('Acquired heroes belong to this city.');
      }

      seen.add(hero.id);
      return Object.freeze({ id: hero.id, cityId: hero.cityId });
    }),
  );
}

function copyEligibility(
  stage: StageDefinition,
  heroes: readonly AcquiredHero[],
): readonly LaborEligibilityRecord[] {
  const known = new Set([
    ...stage.residents.map((resident) => resident.id),
    ...heroes.map((hero) => hero.id),
  ]);
  const seen = new Set<string>();

  return Object.freeze(
    stage.initialLaborEligibility.map((record) => {
      requireText(record.residentId, 'Labor eligibility id');

      if (!known.has(record.residentId) || seen.has(record.residentId)) {
        throw new RangeError('Labor eligibility must refer to a unique resident or acquired hero.');
      }

      if (typeof record.eligible !== 'boolean') {
        throw new RangeError('Labor eligibility must be boolean.');
      }

      seen.add(record.residentId);
      return Object.freeze({ residentId: record.residentId, eligible: record.eligible });
    }),
  );
}

function emptyFacility(facilityId: string): FacilityLaborState {
  return {
    facilityId,
    generalTarget: 0,
    generalAssignedIds: Object.freeze([]),
    assignedHeroIds: Object.freeze([]),
  };
}

export function laborSites(
  catalog: readonly LaborDefinition[],
  facilities: readonly FacilityInstance[],
): readonly FacilityLaborState[] {
  const kinds = new Set(catalog.map((definition) => definition.facilityKind));

  return Object.freeze(
    facilities
      .filter((facility) => kinds.has(facility.kind))
      .map((facility) => emptyFacility(facility.id))
      .sort((left, right) => (left.facilityId < right.facilityId ? -1 : 1)),
  );
}

/** Copies start snapshots. Later commands do not write back into the stage. */
export function createInitialLabor(
  stage: StageDefinition,
  facilities: readonly FacilityInstance[],
): { acquiredHeroes: readonly AcquiredHero[]; labor: LaborState } {
  validateCatalogs(stage);
  const acquiredHeroes = copyAcquiredHeroes(stage);

  return {
    acquiredHeroes,
    labor: {
      eligibility: copyEligibility(stage, acquiredHeroes),
      facilities: laborSites(stage.laborCatalog, facilities),
      queue: Object.freeze([]),
      nextSequence: 1,
    },
  };
}

export function copyLaborCatalog(catalog: readonly LaborDefinition[]): readonly LaborDefinition[] {
  return Object.freeze(
    catalog.map((definition) =>
      Object.freeze({
        facilityKind: definition.facilityKind,
        maxWorkers: definition.maxWorkers,
      }),
    ),
  );
}

export function copyHeroCatalog(catalog: readonly HeroDefinition[]): readonly HeroDefinition[] {
  return Object.freeze(catalog.map((hero) => Object.freeze({ id: hero.id })));
}
