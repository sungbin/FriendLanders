import type { GridCoord } from '../world/types';

/** A stage species. Durations and quantities are provisional, not a product rule. */
export type TreeDefinition = {
  speciesId: string;
  growthGameMinutes: number;
  woodResourceId: string;
  woodQuantity: number;
  /** Number of timed cuts required, independent of the pile quantity. */
  cutsRequired?: number;
  cutMinutes?: number;
  fruitResourceId: string | null;
  fruitQuantity: number;
  fruitRegenGameMinutes: number;
};

export type TreePhase = 'growing' | 'mature';

/** One planted tree. Felling removes this object. Fruit harvest does not. */
export type TreeInstance = {
  id: string;
  x: number;
  y: number;
  speciesId: string;
  plantedAt: number;
  phase: TreePhase;
  /** Absolute minute when the next fruit harvest is allowed. Null when the species has no fruit. */
  fruitReadyAt: number | null;
  /** Confirmed fell units. The tree remains until this reaches the required cut count. */
  cuts?: number;
};

/** Goods sitting on a cell. This is not city stock. */
export type ForestryYield = {
  id: string;
  x: number;
  y: number;
  resourceId: string;
  quantity: number;
};

/**
 * A forestry load. The quantity fields match a gather carry.
 * The array stays outside logistics.carries so gather delivery does not claim it.
 */
export type ForestryCarry = {
  residentId: string;
  resourceId: string;
  quantity: number;
  yieldId: string;
};

export type ForestryTaskPurpose = 'plant' | 'fell' | 'pick' | 'haul';

export type ForestryTaskPhase = 'to-site' | 'to-storage' | 'awaiting-storage';

/** One reservation for one cell. A missing resident id is waiting for a worker. */
export type ForestryTask = {
  id: string;
  x: number;
  y: number;
  residentId: string | null;
  purpose: ForestryTaskPurpose;
  supply?: { resourceId: string; quantity: number };
  cut?: { units: bigint; fraction: number };
  phase: ForestryTaskPhase;
  approach: GridCoord | null;
  speciesId: string | null;
  treeId: string | null;
  yieldId: string | null;
  storageId: string | null;
};

export type ForestryState = {
  trees: readonly TreeInstance[];
  yields: readonly ForestryYield[];
  carries: readonly ForestryCarry[];
  tasks: readonly ForestryTask[];
  /** Ids already handed out in this play. A removed tree does not free its id. */
  nextSerial: number;
};

export type ForestryRejection =
  | 'trees-disabled'
  | 'invalid-cell'
  | 'not-plantable'
  | 'occupied'
  | 'natural-element'
  | 'gather-source'
  | 'farm-plot'
  | 'tree-exists'
  | 'yield-remaining'
  | 'reserved'
  | 'unknown-species'
  | 'unknown-tree'
  | 'not-mature'
  | 'not-fruit'
  | 'fruit-not-ready'
  | 'onsite-only';

export function emptyForestryState(): ForestryState {
  return {
    trees: [],
    yields: [],
    carries: [],
    tasks: [],
    nextSerial: 1,
  };
}
