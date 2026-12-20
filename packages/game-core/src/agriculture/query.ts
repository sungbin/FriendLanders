import { absoluteGameMinute } from '../food/sources';
import { forestryBlocksCell } from '../forestry/query';
import { growthClock } from '../time/growth';
import type { GameState, StageDefinition } from '../time/types';
import type { CropDefinition, FarmPlot, PlotPhase, PlotTaskPhase, PlotTaskPurpose } from './types';

export type PlotTaskView = {
  purpose: PlotTaskPurpose;
  phase: PlotTaskPhase;
  residentId: string | null;
  work: 'till' | 'sow' | null;
};

export type PlotView = {
  plotId: string;
  x: number;
  y: number;
  repeatCropId?: string;
  phase: PlotPhase;
  cropId: string | null;
  resourceId: string | null;
  sownAt: number | null;
  reserved: boolean;
  yieldQuantity: number;
  yieldResourceId: string | null;
  expectedYield: number | null;
  remainingGameMinutes: number | null;
  progress: number;
  task: PlotTaskView | null;
};

export type AgricultureCellView = {
  cultivable: boolean;
  reason: string;
  plot: PlotView | null;
};

export function cropsEnabled(stage: StageDefinition): boolean {
  return stage.cropCatalog.length > 0;
}

export function copyCropCatalog(definition: StageDefinition): readonly CropDefinition[] {
  const resources = new Set(definition.resourceCatalog.map((resource) => resource.id));
  const seen = new Set<string>();

  return Object.freeze(
    definition.cropCatalog.map((crop) => {
      if (crop.cropId.trim() === '') {
        throw new RangeError('Crop id is required.');
      }

      if (seen.has(crop.cropId)) {
        throw new RangeError('Crop ids must be unique.');
      }

      if (!resources.has(crop.resourceId)) {
        throw new RangeError('Crop catalog must refer to defined resources.');
      }

      if (!Number.isSafeInteger(crop.growthGameMinutes) || crop.growthGameMinutes <= 0) {
        throw new RangeError('Crop growth must be a positive safe integer.');
      }

      if (!Number.isSafeInteger(crop.yieldQuantity) || crop.yieldQuantity <= 0) {
        throw new RangeError('Crop yield must be a positive safe integer.');
      }

      seen.add(crop.cropId);
      return Object.freeze({
        cropId: crop.cropId,
        resourceId: crop.resourceId,
        growthGameMinutes: crop.growthGameMinutes,
        yieldQuantity: crop.yieldQuantity,
      });
    }),
  );
}

export function holdsPlotWork(state: GameState, residentId: string): boolean {
  return (
    state.agriculture.tasks.some((task) => task.residentId === residentId) ||
    state.agriculture.carries.some((carry) => carry.residentId === residentId)
  );
}

export function harvestCarriedQuantity(state: GameState, resourceId: string): number {
  let total = 0;

  for (const carry of state.agriculture.carries) {
    if (carry.resourceId === resourceId) {
      total += carry.quantity;
    }
  }

  return total;
}

export function fieldYieldQuantity(state: GameState, plotId: string): number {
  return state.agriculture.yields.find((field) => field.plotId === plotId)?.quantity ?? 0;
}

/** Farms that tend this plot. One farm tends every plot. A tie shares it. */
export function farmsManagingPlot(
  farms: readonly { id: string; cells: readonly { x: number; y: number }[] }[],
  plot: { x: number; y: number },
): readonly string[] {
  if (farms.length <= 1) {
    return farms.map((farm) => farm.id);
  }

  let best = Number.POSITIVE_INFINITY;
  const distances = farms.map((farm) => {
    const distance = farm.cells.reduce(
      (min, cell) => Math.min(min, Math.abs(cell.x - plot.x) + Math.abs(cell.y - plot.y)),
      Number.POSITIVE_INFINITY,
    );
    best = Math.min(best, distance);
    return { id: farm.id, distance };
  });

  return distances.filter((item) => item.distance === best).map((item) => item.id);
}

export function queryPlots(state: GameState): readonly PlotView[] {
  return state.agriculture.plots.map((plot) => plotView(state, plot));
}

export function queryPlot(state: GameState, plotId: string): PlotView | null {
  const plot = state.agriculture.plots.find((item) => item.id === plotId);
  return plot === undefined ? null : plotView(state, plot);
}

export function queryAgricultureCell(state: GameState, x: number, y: number): AgricultureCellView {
  const plot = state.agriculture.plots.find((item) => item.x === x && item.y === y);

  if (plot !== undefined) {
    return { cultivable: false, reason: 'Already a plot', plot: plotView(state, plot) };
  }

  if (!Number.isInteger(x) || !Number.isInteger(y) || !inBounds(state, x, y)) {
    return { cultivable: false, reason: 'Outside the map', plot: null };
  }

  const terrain = state.world.terrain[y * state.world.width + x];

  if (terrain === undefined || !terrain.walkable || !terrain.buildable) {
    return { cultivable: false, reason: 'Not cultivable', plot: null };
  }

  if (occupied(state, x, y)) {
    return { cultivable: false, reason: 'Occupied', plot: null };
  }

  if (state.world.naturalElements.some((element) => element.x === x && element.y === y)) {
    return { cultivable: false, reason: 'Natural element', plot: null };
  }

  if (forestryBlocksCell(state, x, y)) {
    return { cultivable: false, reason: 'Forestry', plot: null };
  }

  return { cultivable: true, reason: 'Cultivable', plot: null };
}

function plotView(state: GameState, plot: FarmPlot): PlotView {
  const crop =
    plot.cropId === null
      ? undefined
      : state.stage.cropCatalog.find((item) => item.cropId === plot.cropId);
  const field = state.agriculture.yields.find((item) => item.plotId === plot.id);
  const task = state.agriculture.tasks.find((item) => item.plotId === plot.id);
  const clock = plotGrowth(state, plot, crop);

  return {
    plotId: plot.id,
    x: plot.x,
    y: plot.y,
    repeatCropId: plot.repeatCropId,
    phase: plot.phase,
    cropId: plot.cropId,
    resourceId: crop?.resourceId ?? null,
    sownAt: plot.sownAt,
    reserved: task !== undefined,
    yieldQuantity: field?.quantity ?? 0,
    yieldResourceId: field !== undefined && field.quantity > 0 ? field.resourceId : null,
    expectedYield: crop?.yieldQuantity ?? null,
    remainingGameMinutes: clock.remainingGameMinutes,
    progress: clock.progress,
    task:
      task === undefined
        ? null
        : {
            purpose: task.purpose,
            phase: task.phase,
            residentId: task.residentId,
            work: task.work?.kind ?? null,
          },
  };
}

function plotGrowth(
  state: GameState,
  plot: FarmPlot,
  crop: CropDefinition | undefined,
): { progress: number; remainingGameMinutes: number | null } {
  if (plot.phase === 'mature') {
    return { progress: 1, remainingGameMinutes: 0 };
  }

  if (plot.phase !== 'growing' || plot.sownAt === null || crop === undefined) {
    return { progress: 0, remainingGameMinutes: null };
  }

  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
  const elapsed = now - plot.sownAt;
  const clock = growthClock(elapsed, crop.growthGameMinutes);
  return {
    progress: clock.progress,
    remainingGameMinutes: clock.remainingGameMinutes,
  };
}

function inBounds(state: GameState, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < state.world.width && y < state.world.height;
}

function occupied(state: GameState, x: number, y: number): boolean {
  const covers = (cells: readonly { x: number; y: number }[]): boolean =>
    cells.some((cell) => cell.x === x && cell.y === y);

  return (
    state.construction.facilities.some((facility) => covers(facility.cells)) ||
    state.construction.orders.some((order) => covers(order.cells)) ||
    state.construction.roads.some((road) => road.x === x && road.y === y)
  );
}
