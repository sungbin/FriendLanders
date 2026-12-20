/** A finished facility kind that can hold a worker target. Orders are not labor sites. */
export type LaborDefinition = {
  professionId?: string;
  workAction?: 'build' | 'process' | 'gather' | 'farm' | 'forestry';
  facilityKind: string;
  maxWorkers: number;
  shift?: Readonly<{ start: number; end: number }>;
};

/**
 * Explicit labor eligibility. A missing record is unknown, not an adult,
 * and is not a general-worker candidate.
 */
export type LaborEligibilityRecord = {
  residentId: string;
  eligible: boolean;
};

export type FacilityLaborState = {
  facilityId: string;
  generalTarget: number;
  generalAssignedIds: readonly string[];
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
  | 'already-assigned'
  | 'not-assigned'
  | 'unknown-resident';
