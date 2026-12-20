import { workCatalog } from '../work/catalog';
import { incomingOutput } from '../economy/output-store';
import { unitsPerTick } from '../time/scale';
import type { GameState, StageDefinition } from '../time/types';
import type { ProductionDefinition, ProductionIngredient } from './types';

export type ProductionStatus =
  | 'needs-input'
  | 'hauling-input'
  | 'producing'
  | 'output-full'
  | 'hauling-output'
  | 'awaiting-storage';

export type ProductionSiteView = {
  facilityId: string;
  kind: string;
  jobId: string;
  status: ProductionStatus;
  inputResourceId: string;
  inputRequired: number;
  inputDelivered: number;
  inputCarrying: number;
  inputUnmet: number;
  outputResourceId: string;
  outputStored: number;
  outputCapacity: number;
  outputCarrying: number;
  progress: number;
  reason: string;
};

function requireText(value: string, label: string): void {
  if (value.trim() === '') {
    throw new RangeError(`${label} is required.`);
  }
}

function copyIngredient(
  ingredient: ProductionIngredient,
  resources: ReadonlySet<string>,
): ProductionIngredient {
  requireText(ingredient.resourceId, 'Production resource id');

  if (!resources.has(ingredient.resourceId)) {
    throw new RangeError('Production recipes must refer to defined resources.');
  }

  if (!Number.isSafeInteger(ingredient.quantity) || ingredient.quantity <= 0) {
    throw new RangeError('Production quantity must be a positive safe integer.');
  }

  return Object.freeze({ resourceId: ingredient.resourceId, quantity: ingredient.quantity });
}

export function copyProductionCatalog(
  definition: StageDefinition,
): readonly ProductionDefinition[] {
  const resources = new Set(definition.resourceCatalog.map((resource) => resource.id));
  const seen = new Set<string>();

  return Object.freeze(
    definition.productionCatalog.map((recipe) => {
      requireText(recipe.facilityKind, 'Production facility kind');
      requireText(recipe.jobId, 'Production job id');

      if (!Number.isSafeInteger(recipe.outputCapacity) || recipe.outputCapacity <= 0) {
        throw new RangeError('Production output capacity must be a positive safe integer.');
      }

      if (recipe.inputs.length === 0 || recipe.outputs.length === 0) {
        throw new RangeError('Production recipes need at least one input and one output.');
      }

      const key = `${recipe.facilityKind}\0${recipe.jobId}`;

      if (seen.has(key)) {
        throw new RangeError('Production recipes must be unique.');
      }

      seen.add(key);
      return Object.freeze({
        facilityKind: recipe.facilityKind,
        jobId: recipe.jobId,
        inputs: Object.freeze(recipe.inputs.map((item) => copyIngredient(item, resources))),
        outputs: Object.freeze(recipe.outputs.map((item) => copyIngredient(item, resources))),
        outputCapacity: recipe.outputCapacity,
      });
    }),
  );
}

/** Goods at a production facility or on a production haul. Each unit is counted once. */
export function productionHeldQuantity(state: GameState, resourceId: string): number {
  let total = 0;

  for (const t of state.production.tasks)
    if (t.direct && t.phase === 'to-facility' && t.resourceId === resourceId) total += 1;
  for (const stock of state.production.inputStock) {
    if (stock.resourceId === resourceId) {
      total += stock.quantity;
    }
  }

  for (const stock of state.production.outputBuffer) {
    if (stock.resourceId === resourceId) {
      total += stock.quantity;
    }
  }

  for (const carry of state.production.carries) {
    if (carry.resourceId === resourceId) {
      total += carry.quantity;
    }
  }

  return total;
}

export function inputDelivered(state: GameState, facilityId: string, resourceId: string): number {
  let total = 0;

  for (const stock of state.production.inputStock) {
    if (stock.facilityId === facilityId && stock.resourceId === resourceId) {
      total += stock.quantity;
    }
  }

  return total;
}

export function inputCarrying(state: GameState, facilityId: string, resourceId: string): number {
  let total = 0;

  for (const carry of state.production.carries) {
    if (
      carry.facilityId === facilityId &&
      carry.direction === 'input' &&
      carry.resourceId === resourceId
    ) {
      total += carry.quantity;
    }
  }

  return total;
}

export function outputStored(state: GameState, facilityId: string, resourceId: string): number {
  let total = 0;

  for (const stock of state.production.outputBuffer) {
    if (stock.facilityId === facilityId && stock.resourceId === resourceId) {
      total += stock.quantity;
    }
  }

  return total;
}

export function outputCarrying(state: GameState, facilityId: string, resourceId: string): number {
  let total = 0;

  for (const carry of state.production.carries) {
    if (
      carry.facilityId === facilityId &&
      carry.direction === 'output' &&
      carry.resourceId === resourceId
    ) {
      total += carry.quantity;
    }
  }

  return total;
}

/** Required input not yet at the facility and not already carried there. */
export function unmetInput(state: GameState, facilityId: string, resourceId: string): number {
  const recipe = runnableRecipe(state, facilityId);
  const required = recipe?.inputs.find((item) => item.resourceId === resourceId)?.quantity ?? 0;
  const unmet =
    required -
    inputDelivered(state, facilityId, resourceId) -
    inputCarrying(state, facilityId, resourceId);
  return unmet > 0 ? unmet : 0;
}

/**
 * The one recipe this slice will run.
 * Several jobs, or a job with more than one input or output, stays stored and does not run.
 */
export function runnableRecipe(state: GameState, facilityId: string): ProductionDefinition | null {
  const facility = state.construction.facilities.find((item) => item.id === facilityId);

  if (facility === undefined) {
    return null;
  }

  const recipes = workCatalog(state.stage).recipes.get(facility.kind) ?? [];

  if (recipes.length !== 1) {
    return null;
  }

  const recipe = recipes[0];

  if (recipe === undefined || recipe.inputs.length !== 1 || recipe.outputs.length !== 1) {
    return null;
  }

  return recipe;
}

export function queryProductionSite(
  state: GameState,
  facilityId: string,
): ProductionSiteView | null {
  const facility = state.construction.facilities.find((item) => item.id === facilityId);
  const recipe = runnableRecipe(state, facilityId);
  const input = recipe?.inputs[0];
  const output = recipe?.outputs[0];

  if (facility === undefined || recipe === null || input === undefined || output === undefined) {
    return null;
  }

  const delivered = inputDelivered(state, facilityId, input.resourceId);
  const carrying = inputCarrying(state, facilityId, input.resourceId);
  const unmet = unmetInput(state, facilityId, input.resourceId);
  const stored = outputStored(state, facilityId, output.resourceId);
  const carryingOut = outputCarrying(state, facilityId, output.resourceId);
  const status = siteStatus(state, facilityId, recipe, stored);

  return {
    facilityId,
    kind: facility.kind,
    jobId: recipe.jobId,
    status,
    inputResourceId: input.resourceId,
    inputRequired: input.quantity,
    inputDelivered: delivered,
    inputCarrying: carrying,
    inputUnmet: unmet,
    outputResourceId: output.resourceId,
    outputStored: stored,
    outputCapacity: recipe.outputCapacity,
    outputCarrying: carryingOut,
    progress: productionProgress(state, facilityId),
    reason: reasonFor(status, input.resourceId, output.resourceId),
  };
}

function siteStatus(
  state: GameState,
  facilityId: string,
  recipe: ProductionDefinition,
  stored: number,
): ProductionStatus {
  const outputId = recipe.outputs[0]?.resourceId ?? '';
  const haulingOut =
    outputCarrying(state, facilityId, outputId) > 0 ||
    state.production.tasks.some(
      (task) => task.facilityId === facilityId && task.direction === 'output',
    );

  if (haulingOut && stored === 0 && outputCarrying(state, facilityId, outputId) > 0) {
    const waiting = state.production.tasks.some(
      (task) =>
        task.facilityId === facilityId &&
        task.direction === 'output' &&
        task.phase === 'to-storage' &&
        task.storageId === null,
    );

    if (waiting) {
      return 'awaiting-storage';
    }
  }

  if (haulingOut) {
    return 'hauling-output';
  }

  if (state.production.work.some((w) => w.facilityId === facilityId && w.trips)) return 'producing';
  if (
    stored + incomingOutput(state, facilityId) + (recipe.outputs[0]?.quantity ?? 0) >
    recipe.outputCapacity
  ) {
    return 'output-full';
  }

  const haulingIn =
    state.production.tasks.some(
      (task) => task.facilityId === facilityId && task.direction === 'input',
    ) ||
    state.production.carries.some(
      (carry) => carry.facilityId === facilityId && carry.direction === 'input',
    );

  if (haulingIn) {
    return 'hauling-input';
  }

  if (state.production.work.some((work) => work.facilityId === facilityId)) {
    return 'producing';
  }

  return 'needs-input';
}

function reasonFor(status: ProductionStatus, inputId: string, outputId: string): string {
  if (status === 'needs-input') {
    return `Needs ${inputId}`;
  }

  if (status === 'hauling-input') {
    return `Hauling ${inputId}`;
  }

  if (status === 'producing') {
    return 'Producing';
  }

  if (status === 'output-full') {
    return 'Output full';
  }

  if (status === 'hauling-output') {
    return `Hauling ${outputId}`;
  }

  return 'Awaiting storage';
}

function productionProgress(state: GameState, facilityId: string): number {
  const work = state.production.work.find((item) => item.facilityId === facilityId);

  if (work === undefined) {
    return 0;
  }

  const duration = unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay);
  const remaining = Number(work.remainingUnits);

  if (!Number.isFinite(remaining) || duration <= 0n) {
    return 0;
  }

  const ratio = 1 - remaining / Number(duration);

  if (ratio < 0) {
    return 0;
  }

  if (ratio > 1) {
    return 1;
  }

  return ratio;
}

/** Matches availableForNewSupply without importing the economy query module. */
export function newSupply(state: GameState, resourceId: string): number {
  let stored = state.production.outputBuffer.reduce(
    (n, b) => n + (b.resourceId === resourceId ? b.quantity : 0),
    0,
  );

  for (const facility of state.economy.storage) {
    for (const slot of facility.slots) {
      if (slot.resourceId === resourceId) {
        stored += slot.quantity;
      }
    }
  }

  let reserved = 0;

  for (const reservation of state.economy.reservations) {
    if (reservation.resourceId === resourceId) {
      reserved += reservation.quantity;
    }
  }

  const available = stored - reserved;
  return available > 0 ? available : 0;
}
