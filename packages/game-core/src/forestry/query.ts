import { inboundCapacity } from '../economy/commands';
import { fruitCount } from './fruit';
import { absoluteGameMinute } from '../food/sources';
import { growthClock } from '../time/growth';
import type { GameState, StageDefinition } from '../time/types';
import type {
  ForestryTask,
  ForestryTaskPhase,
  ForestryTaskPurpose,
  TreeDefinition,
  TreeInstance,
  TreePhase,
} from './types';

export type ForestryTaskView = {
  taskId: string;
  purpose: ForestryTaskPurpose;
  phase: ForestryTaskPhase;
  residentId: string | null;
  haulTaskId: string | null;
  queueSequence: number | null;
  inboundReserved: boolean;
  reservationId: string | null;
  destinationSlotId: string | null;
  waitingReason: 'storage' | 'worker' | null;
  carrying: boolean;
};

export type TreeView = {
  treeId: string;
  x: number;
  y: number;
  speciesId: string;
  phase: TreePhase;
  plantedAt: number;
  progress: number;
  remainingGameMinutes: number;
  woodResourceId: string;
  expectedWood: number;
  fruitCount: number;
  fruitReady: boolean;
  fruitRemainingGameMinutes: number | null;
  fruitResourceId: string | null;
  expectedFruit: number;
};

export type ForestryCellView = {
  plantable: boolean;
  reason: string;
  tree: TreeView | null;
  yieldId: string | null;
  yieldQuantity: number;
  yieldResourceId: string | null;
  task: ForestryTaskView | null;
};

export type PlantBlock =
  | 'invalid-cell'
  | 'not-plantable'
  | 'occupied'
  | 'natural-element'
  | 'gather-source'
  | 'farm-plot'
  | 'tree-exists'
  | 'reserved'
  | 'yield-remaining';

export function treesEnabled(stage: StageDefinition): boolean {
  return stage.treeCatalog.length > 0;
}

export function copyTreeCatalog(definition: StageDefinition): readonly TreeDefinition[] {
  const resources = new Set(definition.resourceCatalog.map((resource) => resource.id));
  const seen = new Set<string>();

  return Object.freeze(
    definition.treeCatalog.map((species) => {
      if (species.speciesId.trim() === '') {
        throw new RangeError('Tree species id is required.');
      }

      if (seen.has(species.speciesId)) {
        throw new RangeError('Tree species ids must be unique.');
      }

      if (!resources.has(species.woodResourceId)) {
        throw new RangeError('Tree catalog must refer to defined resources.');
      }

      if (!Number.isSafeInteger(species.growthGameMinutes) || species.growthGameMinutes <= 0) {
        throw new RangeError('Tree growth must be a positive safe integer.');
      }

      if (!Number.isSafeInteger(species.woodQuantity) || species.woodQuantity <= 0) {
        throw new RangeError('Tree wood quantity must be a positive safe integer.');
      }

      for (const value of [species.cutsRequired ?? 1, species.cutMinutes ?? 1]) {
        if (!Number.isSafeInteger(value) || value <= 0)
          throw new RangeError('Cut count and duration must be positive integers.');
      }
      if (species.fruitResourceId === null) {
        if (species.fruitQuantity !== 0 || species.fruitRegenGameMinutes !== 0) {
          throw new RangeError('A species without fruit has no fruit quantity or regen.');
        }
      } else if (!resources.has(species.fruitResourceId)) {
        throw new RangeError('Tree catalog must refer to defined resources.');
      } else if (!Number.isSafeInteger(species.fruitQuantity) || species.fruitQuantity <= 0) {
        throw new RangeError('Fruit quantity must be a positive safe integer.');
      } else if (
        !Number.isSafeInteger(species.fruitRegenGameMinutes) ||
        species.fruitRegenGameMinutes <= 0
      ) {
        throw new RangeError('Fruit regen must be a positive safe integer.');
      }

      seen.add(species.speciesId);
      return Object.freeze({
        speciesId: species.speciesId,
        growthGameMinutes: species.growthGameMinutes,
        woodResourceId: species.woodResourceId,
        woodQuantity: species.woodQuantity,
        cutsRequired: species.cutsRequired ?? 1,
        cutMinutes: species.cutMinutes ?? 1,
        fruitResourceId: species.fruitResourceId,
        fruitQuantity: species.fruitQuantity,
        fruitRegenGameMinutes: species.fruitRegenGameMinutes,
      });
    }),
  );
}

export function holdsForestryWork(state: GameState, residentId: string): boolean {
  return (
    state.forestry.tasks.some((task) => task.residentId === residentId) ||
    state.forestry.carries.some((carry) => carry.residentId === residentId)
  );
}

export function forestryCarriedQuantity(state: GameState, resourceId: string): number {
  let total = 0;

  for (const carry of state.forestry.carries) {
    if (carry.resourceId === resourceId) {
      total += carry.quantity;
    }
  }

  return total;
}

/** Tree, reservation, or ground pile. Walkability is not part of this check. */
export function forestryBlocksCell(state: GameState, x: number, y: number): boolean {
  return (
    state.forestry.trees.some((tree) => tree.x === x && tree.y === y) ||
    state.forestry.tasks.some((task) => task.x === x && task.y === y) ||
    state.forestry.yields.some((pile) => pile.x === x && pile.y === y && pile.quantity > 0)
  );
}

export function plantBlock(
  state: GameState,
  x: number,
  y: number,
  ignoreTaskId: string | null,
): PlantBlock | null {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !inBounds(state, x, y)) {
    return 'invalid-cell';
  }

  const terrain = state.world.terrain[y * state.world.width + x];

  if (terrain === undefined || !terrain.walkable || !terrain.buildable) {
    return 'not-plantable';
  }

  if (occupied(state, x, y)) {
    return 'occupied';
  }

  if (state.world.naturalElements.some((element) => element.x === x && element.y === y)) {
    return 'natural-element';
  }

  if (state.logistics.sources.some((source) => source.x === x && source.y === y)) {
    return 'gather-source';
  }

  if (state.nursery?.pots.some((p) => p.x === x && p.y === y)) return 'occupied';
  if (
    state.nursery?.tasks.some(
      (t) => t.id !== ignoreTaskId && t.purpose === 'plant' && t.x === x && t.y === y,
    )
  )
    return 'occupied';
  if (state.agriculture.plots.some((plot) => plot.x === x && plot.y === y)) {
    return 'farm-plot';
  }

  if (state.forestry.trees.some((tree) => tree.x === x && tree.y === y)) {
    return 'tree-exists';
  }

  if (
    state.forestry.tasks.some((task) => task.x === x && task.y === y && task.id !== ignoreTaskId)
  ) {
    return 'reserved';
  }

  if (state.forestry.yields.some((pile) => pile.x === x && pile.y === y && pile.quantity > 0)) {
    return 'yield-remaining';
  }

  return null;
}

/** Cells reserved for planting. The tree does not exist until a resident arrives. */
export function queryPlantReservations(
  state: GameState,
): readonly { taskId: string; x: number; y: number; speciesId: string | null }[] {
  return state.forestry.tasks
    .filter((task) => task.purpose === 'plant')
    .map((task) => ({
      taskId: task.id,
      x: task.x,
      y: task.y,
      speciesId: task.speciesId,
    }));
}

export function queryTrees(state: GameState): readonly TreeView[] {
  return state.forestry.trees.map((tree) => treeView(state, tree));
}

export function queryForestryYields(
  state: GameState,
): readonly { id: string; x: number; y: number; resourceId: string; quantity: number }[] {
  return state.forestry.yields
    .filter((pile) => pile.quantity > 0)
    .map((pile) => ({
      id: pile.id,
      x: pile.x,
      y: pile.y,
      resourceId: pile.resourceId,
      quantity: pile.quantity,
    }));
}

export function queryForestryCell(state: GameState, x: number, y: number): ForestryCellView {
  const tree = state.forestry.trees.find((item) => item.x === x && item.y === y);
  const pile = state.forestry.yields.find(
    (item) => item.x === x && item.y === y && item.quantity > 0,
  );
  const task = state.forestry.tasks.find((item) => item.x === x && item.y === y);
  const block = plantBlock(state, x, y, null);

  return {
    plantable: block === null,
    reason: plantReason(block),
    tree: tree === undefined ? null : treeView(state, tree),
    yieldId: pile?.id ?? null,
    yieldQuantity: pile?.quantity ?? 0,
    yieldResourceId: pile?.resourceId ?? null,
    task: task === undefined ? null : taskView(state, task),
  };
}

export function issueForestryId(
  state: GameState,
  prefix: string,
): { state: GameState; id: string } {
  const id = `${prefix}-${state.forestry.nextSerial}`;
  return {
    id,
    state: {
      ...state,
      forestry: { ...state.forestry, nextSerial: state.forestry.nextSerial + 1 },
    },
  };
}

function taskView(state: GameState, task: ForestryTask): ForestryTaskView {
  const wait = state.economy.inboundWaits.find((item) => item.haulTaskId === task.id);
  const reservation = state.economy.inboundReservations.find((item) => item.haulTaskId === task.id);
  const carrying =
    task.residentId !== null &&
    state.forestry.carries.some((carry) => carry.residentId === task.residentId);
  const open =
    wait !== undefined &&
    state.economy.storage.some((storage) =>
      storage.slots.some(
        (slot) =>
          (slot.resourceId === null || slot.resourceId === wait.resourceId) &&
          (inboundCapacity(state, storage.facilityId, slot.id)?.availableIncomingVolume ?? 0) > 0,
      ),
    );

  return {
    taskId: task.id,
    purpose: task.purpose,
    phase: task.phase,
    residentId: task.residentId,
    haulTaskId: wait !== undefined || reservation !== undefined ? task.id : null,
    queueSequence: wait?.waitingSequence ?? null,
    inboundReserved: reservation !== undefined,
    reservationId: reservation?.reservationId ?? null,
    destinationSlotId: reservation?.destinationSlotId ?? null,
    waitingReason:
      wait === undefined
        ? task.residentId === null
          ? 'worker'
          : null
        : open
          ? 'worker'
          : 'storage',
    carrying,
  };
}

function treeView(state: GameState, tree: TreeInstance): TreeView {
  const species = state.stage.treeCatalog.find((item) => item.speciesId === tree.speciesId);
  const now = absoluteGameMinute(state.time.day, state.time.minuteOfDay, state.stage.ticksPerDay);
  const duration = species?.growthGameMinutes ?? 1;
  const clock =
    tree.phase === 'mature'
      ? { progress: 1, remainingGameMinutes: 0 }
      : growthClock(now - tree.plantedAt, duration);
  const fruitResourceId = species?.fruitResourceId ?? null;

  return {
    treeId: tree.id,
    x: tree.x,
    y: tree.y,
    speciesId: tree.speciesId,
    phase: tree.phase,
    plantedAt: tree.plantedAt,
    progress: clock.progress,
    remainingGameMinutes: clock.remainingGameMinutes,
    woodResourceId: species?.woodResourceId ?? '',
    expectedWood: species?.woodQuantity ?? 0,
    fruitCount: fruitCount(tree, species, now),
    fruitReady:
      fruitResourceId !== null &&
      tree.phase === 'mature' &&
      tree.fruitReadyAt !== null &&
      now >= tree.fruitReadyAt,
    fruitRemainingGameMinutes:
      fruitResourceId === null || tree.fruitReadyAt === null
        ? null
        : Math.max(0, tree.fruitReadyAt - now),
    fruitResourceId,
    expectedFruit: species?.fruitQuantity ?? 0,
  };
}

function plantReason(block: PlantBlock | null): string {
  switch (block) {
    case null:
      return 'Plantable';
    case 'invalid-cell':
      return 'Outside the map';
    case 'not-plantable':
      return 'Not plantable';
    case 'occupied':
      return 'Occupied';
    case 'natural-element':
      return 'Natural element';
    case 'gather-source':
      return 'Gather source';
    case 'farm-plot':
      return 'Farm plot';
    case 'tree-exists':
      return 'Tree';
    case 'reserved':
      return 'Reserved';
    case 'yield-remaining':
      return 'Yield remaining';
  }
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
