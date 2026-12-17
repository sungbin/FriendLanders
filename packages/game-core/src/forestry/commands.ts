import { setDestination } from '../resident/commands';
import type { CommandResult, GameState } from '../time/types';
import { absoluteGameMinute } from '../food/sources';
import { issueForestryId, plantBlock, treesEnabled, type PlantBlock } from './query';
import { holdsForestryWork } from './query';
import type { ForestryRejection, ForestryTask } from './types';

function reject(state: GameState, reason: ForestryRejection): CommandResult {
  return { ok: false, state, reason };
}

/** Player move. Forestry progress calls setDestination directly and is not rejected here. */
export function playerSetDestination(
  state: GameState,
  residentId: string,
  cell: { x: number; y: number },
): CommandResult {
  if (holdsForestryWork(state, residentId)) {
    return { ok: false, state, reason: 'forestry-busy' };
  }

  return setDestination(state, residentId, cell);
}

/** Reserve planting. The tree is created when a resident arrives and the cell is still open. */
export function plantTree(
  state: GameState,
  request: { x: number; y: number; speciesId: string },
): CommandResult {
  if (!treesEnabled(state.stage)) {
    return reject(state, 'trees-disabled');
  }

  if (state.stage.treeCatalog.every((species) => species.speciesId !== request.speciesId)) {
    return reject(state, 'unknown-species');
  }

  const block = plantBlock(state, request.x, request.y, null);

  if (block !== null) {
    return reject(state, blockReason(block));
  }

  const issued = issueForestryId(state, 'task');
  const task: ForestryTask = {
    id: issued.id,
    x: request.x,
    y: request.y,
    residentId: null,
    purpose: 'plant',
    phase: 'to-site',
    approach: null,
    speciesId: request.speciesId,
    treeId: null,
    yieldId: null,
    storageId: null,
  };

  return { ok: true, state: withTask(issued.state, task) };
}

/** Reserve felling one tree id. Goods appear only after arrival while that id is still mature. */
export function fellTree(state: GameState, treeId: string): CommandResult {
  if (!treesEnabled(state.stage)) {
    return reject(state, 'trees-disabled');
  }

  const tree = state.forestry.trees.find((item) => item.id === treeId);

  if (tree === undefined) {
    return reject(state, 'unknown-tree');
  }

  if (state.forestry.tasks.some((task) => task.x === tree.x && task.y === tree.y)) {
    return reject(state, 'reserved');
  }

  if (
    state.forestry.yields.some(
      (pile) => pile.x === tree.x && pile.y === tree.y && pile.quantity > 0,
    )
  ) {
    return reject(state, 'yield-remaining');
  }

  if (tree.phase !== 'mature') {
    return reject(state, 'not-mature');
  }

  const issued = issueForestryId(state, 'task');

  return {
    ok: true,
    state: withTask(issued.state, siteTask(issued.id, tree.x, tree.y, 'fell', tree.id)),
  };
}

/** Reserve fruit harvest for one tree id. The tree stays. */
export function pickFruit(state: GameState, treeId: string): CommandResult {
  if (!treesEnabled(state.stage)) {
    return reject(state, 'trees-disabled');
  }

  const tree = state.forestry.trees.find((item) => item.id === treeId);

  if (tree === undefined) {
    return reject(state, 'unknown-tree');
  }

  const species = state.stage.treeCatalog.find((item) => item.speciesId === tree.speciesId);

  if (species === undefined || species.fruitResourceId === null) {
    return reject(state, 'not-fruit');
  }

  if (state.forestry.tasks.some((task) => task.x === tree.x && task.y === tree.y)) {
    return reject(state, 'reserved');
  }

  if (
    state.forestry.yields.some(
      (pile) => pile.x === tree.x && pile.y === tree.y && pile.quantity > 0,
    )
  ) {
    return reject(state, 'yield-remaining');
  }

  if (tree.phase !== 'mature') {
    return reject(state, 'not-mature');
  }

  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);

  if (tree.fruitReadyAt === null || now < tree.fruitReadyAt) {
    return reject(state, 'fruit-not-ready');
  }

  const issued = issueForestryId(state, 'task');

  return {
    ok: true,
    state: withTask(issued.state, siteTask(issued.id, tree.x, tree.y, 'pick', tree.id)),
  };
}

function siteTask(
  id: string,
  x: number,
  y: number,
  purpose: 'fell' | 'pick',
  treeId: string,
): ForestryTask {
  return {
    id,
    x,
    y,
    residentId: null,
    purpose,
    phase: 'to-site',
    approach: null,
    speciesId: null,
    treeId,
    yieldId: null,
    storageId: null,
  };
}

function withTask(state: GameState, task: ForestryTask): GameState {
  return {
    ...state,
    forestry: { ...state.forestry, tasks: [...state.forestry.tasks, task] },
  };
}

function blockReason(block: PlantBlock): ForestryRejection {
  return block;
}
