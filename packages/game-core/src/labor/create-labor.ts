import type { FacilityInstance } from '../construction/types';
import type { StageDefinition } from '../time/types';
import type {
  FacilityLaborState,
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
}

function copyEligibility(stage: StageDefinition): readonly LaborEligibilityRecord[] {
  const known = new Set(stage.residents.map((resident) => resident.id));
  const seen = new Set<string>();

  return Object.freeze(
    stage.initialLaborEligibility.map((record) => {
      requireText(record.residentId, 'Labor eligibility id');

      if (!known.has(record.residentId) || seen.has(record.residentId)) {
        throw new RangeError('Labor eligibility must refer to a unique resident.');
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
): LaborState {
  validateCatalogs(stage);

  return {
    eligibility: copyEligibility(stage),
    facilities: laborSites(stage.laborCatalog, facilities),
    queue: Object.freeze([]),
    nextSequence: 1,
  };
}

export function copyLaborCatalog(catalog: readonly LaborDefinition[]): readonly LaborDefinition[] {
  return Object.freeze(
    catalog.map((definition) =>
      Object.freeze({
        facilityKind: definition.facilityKind,
        maxWorkers: definition.maxWorkers,
        ...(definition.professionId && { professionId: definition.professionId }),
        ...(definition.workAction && { workAction: definition.workAction }),
        ...(definition.shift && { shift: Object.freeze({ ...definition.shift }) }),
      }),
    ),
  );
}
