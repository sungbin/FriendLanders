/** A finished facility kind that can hold a worker target. Orders are not labor sites. */
export type LaborDefinition = {
  facilityKind: string;
  maxWorkers: number;
};

/** A hero definition. Acquisition conditions stay unresolved and are not stored here. */
export type HeroDefinition = {
  id: string;
};

/**
 * Explicit labor eligibility. A missing record is unknown, not an adult,
 * and is not a general-worker candidate.
 */
export type LaborEligibilityRecord = {
  residentId: string;
  eligible: boolean;
};

/** A hero acquired during play and the city they belong to. */
export type AcquiredHero = {
  id: string;
  cityId: string;
};

export type FacilityLaborState = {
  facilityId: string;
  generalTarget: number;
  generalAssignedIds: readonly string[];
  assignedHeroIds: readonly string[];
};

/** A labor staffing request. `sequence` is not the construction order sequence. */
export type StaffingRequest = {
  sequence: number;
  facilityId: string;
  seats: number;
};

export type LaborState = {
  eligibility: readonly LaborEligibilityRecord[];
  facilities: readonly FacilityLaborState[];
  queue: readonly StaffingRequest[];
  nextSequence: number;
};

export type LaborRejection =
  | 'unknown-facility'
  | 'not-labor'
  | 'invalid-target'
  | 'capacity-exceeded'
  | 'unknown-hero'
  | 'hero-ineligible'
  | 'already-assigned'
  | 'not-assigned'
  | 'unknown-resident';
