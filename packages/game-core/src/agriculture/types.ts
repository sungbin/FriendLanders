import type { GridCoord } from '../world/types';

/** A stage crop. Growth minutes and yield are provisional, not a product rule. */
export type CropDefinition = {
  cropId: string;
  resourceId: string;
  growthGameMinutes: number;
  yieldQuantity: number;
};

export type PlotPhase = 'empty' | 'growing' | 'mature';

/** A registered cultivation cell. Harvest does not remove the plot. */
export type FarmPlot = {
  id: string;
  x: number;
  y: number;
  cropId: string | null;
  repeatCropId?: string;
  sownAt: number | null;
  phase: PlotPhase;
};

/** Goods sitting on a plot. This is not city stock. */
export type FieldYield = {
  plotId: string;
  resourceId: string;
  quantity: number;
};

/**
 * A harvest load. The quantity fields match a gather carry.
 * The array stays outside logistics.carries so gather delivery does not claim it.
 */
export type HarvestCarry = {
  residentId: string;
  resourceId: string;
  quantity: number;
  plotId: string;
};

export type PlotTaskPurpose = 'sow' | 'harvest';

/** Standing work on a plot. Units match the forestry cut timer. */
export type FieldWork = {
  kind: 'till' | 'sow';
  units: bigint;
  fraction: number;
};

export type PlotTaskPhase = 'to-plot' | 'to-storage' | 'awaiting-storage';

/** One reservation for one plot. A missing resident id is waiting for a worker. */
export type PlotTask = {
  plotId: string;
  residentId: string | null;
  purpose: PlotTaskPurpose;
  phase: PlotTaskPhase;
  approach: GridCoord | null;
  cropId: string | null;
  storageId: string | null;
  /** Set when a harvest asks for inbound space. Null for sowing. */
  haulTaskId: string | null;
  /** Present while the farmer is tilling or sowing. Absent for a walk. */
  work?: FieldWork;
};

export type AgricultureState = {
  plots: readonly FarmPlot[];
  yields: readonly FieldYield[];
  carries: readonly HarvestCarry[];
  tasks: readonly PlotTask[];
};

export type AgricultureRejection =
  | 'crops-disabled'
  | 'invalid-cell'
  | 'not-cultivable'
  | 'occupied'
  | 'natural-element'
  | 'plot-exists'
  | 'unknown-plot'
  | 'unknown-crop'
  | 'not-empty'
  | 'yield-remaining'
  | 'reserved'
  | 'not-mature';

export function emptyAgricultureState(): AgricultureState {
  return {
    plots: [],
    yields: [],
    carries: [],
    tasks: [],
  };
}
