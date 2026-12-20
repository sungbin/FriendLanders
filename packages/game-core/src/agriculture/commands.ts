import type { CommandResult, GameState } from '../time/types';
import { cropsEnabled, fieldYieldQuantity, queryAgricultureCell } from './query';
import type { AgricultureRejection, FarmPlot, PlotTask } from './types';

function reject(state: GameState, reason: AgricultureRejection): CommandResult {
  return { ok: false, state, reason };
}

/** Register one empty cultivation cell. Terrain and natural elements stay unchanged. */
export function registerPlot(
  state: GameState,
  request: { plotId: string; x: number; y: number },
): CommandResult {
  if (!cropsEnabled(state.stage)) {
    return reject(state, 'crops-disabled');
  }

  if (request.plotId.trim() === '') {
    return reject(state, 'invalid-cell');
  }

  if (state.agriculture.plots.some((plot) => plot.id === request.plotId)) {
    return reject(state, 'plot-exists');
  }

  const cell = queryAgricultureCell(state, request.x, request.y);

  if (cell.reason === 'Outside the map') {
    return reject(state, 'invalid-cell');
  }

  if (cell.reason === 'Not cultivable') {
    return reject(state, 'not-cultivable');
  }

  if (cell.reason === 'Occupied') {
    return reject(state, 'occupied');
  }

  if (cell.reason === 'Natural element' || cell.reason === 'Already a plot') {
    return reject(state, cell.reason === 'Already a plot' ? 'plot-exists' : 'natural-element');
  }

  if (cell.reason === 'Forestry') {
    return reject(state, 'occupied');
  }

  const plot: FarmPlot = {
    id: request.plotId,
    x: request.x,
    y: request.y,
    cropId: null,
    sownAt: null,
    phase: 'empty',
  };

  return {
    ok: true,
    state: {
      ...state,
      agriculture: { ...state.agriculture, plots: [...state.agriculture.plots, plot] },
    },
  };
}

/** Reserve sowing. The crop is written when a resident arrives and the plot is still empty. */
export function sowCrop(
  state: GameState,
  request: { plotId: string; cropId: string; repeat?: boolean },
): CommandResult {
  if (!cropsEnabled(state.stage)) {
    return reject(state, 'crops-disabled');
  }

  const plot = state.agriculture.plots.find((item) => item.id === request.plotId);

  if (plot === undefined) {
    return reject(state, 'unknown-plot');
  }

  if (state.stage.cropCatalog.every((crop) => crop.cropId !== request.cropId)) {
    return reject(state, 'unknown-crop');
  }

  if (state.agriculture.tasks.some((task) => task.plotId === plot.id)) {
    return reject(state, 'reserved');
  }

  if (fieldYieldQuantity(state, plot.id) > 0) {
    return reject(state, 'yield-remaining');
  }

  if (plot.phase !== 'empty' || plot.cropId !== null) {
    return reject(state, 'not-empty');
  }

  const ordered = {
    ...state,
    agriculture: {
      ...state.agriculture,
      plots: state.agriculture.plots.map((p) =>
        p === plot ? { ...p, repeatCropId: request.repeat ? request.cropId : undefined } : p,
      ),
    },
  };
  return { ok: true, state: withTask(ordered, reservation(plot.id, 'sow', request.cropId)) };
}

/** Reserve harvest. Goods appear only after arrival while the plot is still mature. */
export function harvestCrop(state: GameState, plotId: string): CommandResult {
  if (!cropsEnabled(state.stage)) {
    return reject(state, 'crops-disabled');
  }

  const plot = state.agriculture.plots.find((item) => item.id === plotId);

  if (plot === undefined) {
    return reject(state, 'unknown-plot');
  }

  if (state.agriculture.tasks.some((task) => task.plotId === plot.id)) {
    return reject(state, 'reserved');
  }

  if (fieldYieldQuantity(state, plot.id) > 0) {
    return reject(state, 'yield-remaining');
  }

  if (plot.phase !== 'mature') {
    return reject(state, 'not-mature');
  }

  return { ok: true, state: withTask(state, reservation(plot.id, 'harvest', null)) };
}

function reservation(plotId: string, purpose: 'sow' | 'harvest', cropId: string | null): PlotTask {
  return {
    plotId,
    residentId: null,
    purpose,
    phase: 'to-plot',
    approach: null,
    cropId,
    storageId: null,
    haulTaskId: null,
  };
}

function withTask(state: GameState, task: PlotTask): GameState {
  return {
    ...state,
    agriculture: { ...state.agriculture, tasks: [...state.agriculture.tasks, task] },
  };
}

/** Finish the current cycle without scheduling another sowing. */
export function stopResowing(state: GameState, plotId: string): CommandResult {
  if (!state.agriculture.plots.some((p) => p.id === plotId)) return reject(state, 'unknown-plot');
  return {
    ok: true,
    state: {
      ...state,
      agriculture: {
        ...state.agriculture,
        plots: state.agriculture.plots.map((p) =>
          p.id === plotId ? { ...p, repeatCropId: undefined } : p,
        ),
      },
    },
  };
}
