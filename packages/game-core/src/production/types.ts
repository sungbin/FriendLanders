import type { GridCoord } from '../world/types';

export type ProductionIngredient = {
  resourceId: string;
  quantity: number;
};

/**
 * A recipe attached to a finished facility kind.
 * Arrays allow later multi-ingredient jobs. This slice runs only a single input and output.
 */
export type ProductionDefinition = {
  facilityKind: string;
  jobId: string;
  inputs: readonly ProductionIngredient[];
  outputs: readonly ProductionIngredient[];
  outputCapacity: number;
};

/** Input goods already set down at a production facility. Not a storage slot. */
export type InputStock = {
  facilityId: string;
  resourceId: string;
  quantity: number;
};

/** Finished goods waiting inside the facility. Not a storage slot. */
export type OutputBuffer = {
  facilityId: string;
  resourceId: string;
  quantity: number;
};

export type ProductionCarryDirection = 'input' | 'output';

/** Goods a producer is carrying for one facility. Separate from gather and construction loads. */
export type ProductionCarry = {
  residentId: string;
  facilityId: string;
  direction: ProductionCarryDirection;
  resourceId: string;
  quantity: number;
};

export type ProductionTaskPhase = 'to-storage' | 'to-facility';

/** A producer walking to pick up or deliver. This is not a labor assignment. */
export type ProductionTask = {
  /** A completed output owned by this trip until pickup. */
  direct?: boolean;
  /** Stable haul id. Output inbound reservations follow this, not the worker. */
  id: string;
  /** Null while an output haul is waiting for inbound space and has not picked the goods up. */
  residentId: string | null;
  facilityId: string;
  resourceId: string;
  direction: ProductionCarryDirection;
  phase: ProductionTaskPhase;
  storageId: string | null;
  approach: GridCoord;
};

/** Remaining production time after every required input is at the facility. */
export type ProductionWork = {
  /** External destination reserved before processing, one id per trip. */
  trips?: readonly string[];
  facilityId: string;
  jobId: string;
  remainingUnits: bigint;
  remainingFraction: number;
};

export type ProductionProgress = {
  transferRequests?: readonly string[];
  inputStock: readonly InputStock[];
  outputBuffer: readonly OutputBuffer[];
  carries: readonly ProductionCarry[];
  tasks: readonly ProductionTask[];
  work: readonly ProductionWork[];
};

export function emptyProductionProgress(): ProductionProgress {
  return { inputStock: [], outputBuffer: [], carries: [], tasks: [], work: [] };
}
