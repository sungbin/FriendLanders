import { unitsPerTick } from '../time/scale';
import type { GameState, StageDefinition } from '../time/types';
import type { ConstructionOrder, ConstructionRequirement } from './types';

/** Finished workshop kind. Labor assignment here is what makes a resident a builder. */
export const WORKSHOP_KIND = 'builders-workshop';

export type ConstructionLine = {
  resourceId: string;
  required: number;
  delivered: number;
  carrying: number;
  unmet: number;
};

export type ConstructionOrderStatus = 'short' | 'queued' | 'selected' | 'hauling' | 'building';

export type ConstructionOrderView = {
  orderId: string;
  kind: string;
  sequence: number;
  status: ConstructionOrderStatus;
  lines: readonly ConstructionLine[];
  progress: number;
};

function requireText(value: string, label: string): void {
  if (value.trim() === '') {
    throw new RangeError(`${label} is required.`);
  }
}

export function copyConstructionCatalog(
  definition: StageDefinition,
): readonly ConstructionRequirement[] {
  const resources = new Set(definition.resourceCatalog.map((resource) => resource.id));
  const seen = new Set<string>();

  return Object.freeze(
    definition.constructionCatalog.map((requirement) => {
      requireText(requirement.facilityKind, 'Construction facility kind');
      requireText(requirement.resourceId, 'Construction resource id');

      if (!resources.has(requirement.resourceId)) {
        throw new RangeError('Construction requirements must refer to defined resources.');
      }

      if (!Number.isSafeInteger(requirement.quantity) || requirement.quantity <= 0) {
        throw new RangeError('Construction quantity must be a positive safe integer.');
      }

      const key = `${requirement.facilityKind}\0${requirement.resourceId}`;

      if (seen.has(key)) {
        throw new RangeError('Construction requirements must be unique.');
      }

      seen.add(key);
      return Object.freeze({
        facilityKind: requirement.facilityKind,
        resourceId: requirement.resourceId,
        quantity: requirement.quantity,
      });
    }),
  );
}

export function deliveredQuantity(state: GameState, orderId: string, resourceId: string): number {
  let total = 0;

  for (const stock of state.constructionProgress.siteStock) {
    if (stock.orderId === orderId && stock.resourceId === resourceId) {
      total += stock.quantity;
    }
  }

  return total;
}

export function carryingQuantity(state: GameState, orderId: string, resourceId: string): number {
  let total = 0;

  for (const carry of state.constructionProgress.carries) {
    if (carry.orderId === orderId && carry.resourceId === resourceId) {
      total += carry.quantity;
    }
  }

  return total;
}

/** Required units not yet on site and not already carried for this order. */
export function unmetQuantity(state: GameState, orderId: string, resourceId: string): number {
  const order = state.construction.orders.find((item) => item.id === orderId);

  if (order === undefined) {
    return 0;
  }

  const required = requiredOf(state, order.kind, resourceId);
  const unmet =
    required -
    deliveredQuantity(state, orderId, resourceId) -
    carryingQuantity(state, orderId, resourceId);
  return unmet > 0 ? unmet : 0;
}

export function constructionHeldQuantity(state: GameState, resourceId: string): number {
  let total = 0;

  for (const stock of state.constructionProgress.siteStock) {
    if (stock.resourceId === resourceId) {
      total += stock.quantity;
    }
  }

  for (const carry of state.constructionProgress.carries) {
    if (carry.resourceId === resourceId) {
      total += carry.quantity;
    }
  }

  return total;
}

export function orderLines(state: GameState, order: ConstructionOrder): ConstructionLine[] {
  const requirements = state.stage.constructionCatalog.filter(
    (item) => item.facilityKind === order.kind,
  );

  return requirements.map((requirement) => {
    const delivered = deliveredQuantity(state, order.id, requirement.resourceId);
    const carrying = carryingQuantity(state, order.id, requirement.resourceId);
    const unmet = unmetQuantity(state, order.id, requirement.resourceId);

    return {
      resourceId: requirement.resourceId,
      required: requirement.quantity,
      delivered,
      carrying,
      unmet,
    };
  });
}

export function orderIsShort(state: GameState, order: ConstructionOrder): boolean {
  const lines = orderLines(state, order);

  if (lines.length === 0) {
    return false;
  }

  return lines.some((line) => line.unmet > newSupply(state, line.resourceId));
}

export function orderIsBuildable(state: GameState, order: ConstructionOrder): boolean {
  if (order.kind === 'road') return true;
  const lines = orderLines(state, order);

  if (lines.length === 0) {
    return false;
  }

  return lines.every((line) => line.unmet <= newSupply(state, line.resourceId));
}

export function siteIsSupplied(state: GameState, order: ConstructionOrder): boolean {
  if (order.kind === 'road') return true;
  const lines = orderLines(state, order);

  if (lines.length === 0) {
    return false;
  }

  const carrying = state.constructionProgress.carries.some((carry) => carry.orderId === order.id);
  return !carrying && lines.every((line) => line.delivered >= line.required);
}

/** The order builders stay with once any unit has moved, otherwise the next feasible order. */
export function activeOrder(state: GameState): ConstructionOrder | null {
  const started = new Set<string>();

  for (const stock of state.constructionProgress.siteStock) {
    started.add(stock.orderId);
  }

  for (const carry of state.constructionProgress.carries) {
    started.add(carry.orderId);
  }

  for (const task of state.constructionProgress.tasks) {
    started.add(task.orderId);
  }

  for (const work of state.constructionProgress.work) {
    started.add(work.orderId);
  }

  const orders = [...state.construction.orders].sort(
    (left, right) => left.sequence - right.sequence,
  );

  if (started.size > 0) {
    return orders.find((order) => started.has(order.id)) ?? null;
  }

  return orders.find((order) => orderIsBuildable(state, order)) ?? null;
}

export function queryConstructionOrders(state: GameState): readonly ConstructionOrderView[] {
  const active = activeOrder(state);

  return [...state.construction.orders]
    .filter((order) => order.kind === 'road' || orderLines(state, order).length > 0)
    .sort((left, right) => left.sequence - right.sequence)
    .map((order) => ({
      orderId: order.id,
      kind: order.kind,
      sequence: order.sequence,
      status: orderStatus(state, order, active?.id ?? null),
      lines: orderLines(state, order),
      progress: buildProgress(state, order.id),
    }));
}

function orderStatus(
  state: GameState,
  order: ConstructionOrder,
  activeId: string | null,
): ConstructionOrderStatus {
  if (state.constructionProgress.work.some((work) => work.orderId === order.id)) {
    return 'building';
  }

  const hauling =
    state.constructionProgress.carries.some((carry) => carry.orderId === order.id) ||
    state.constructionProgress.tasks.some((task) => task.orderId === order.id);

  if (hauling) {
    return 'hauling';
  }

  if (orderIsShort(state, order)) {
    return 'short';
  }

  if (activeId === order.id) {
    return 'selected';
  }

  return 'queued';
}

function buildProgress(state: GameState, orderId: string): number {
  const work = state.constructionProgress.work.find((item) => item.orderId === orderId);

  if (work === undefined) {
    return 0;
  }

  const duration = buildDurationUnits(
    state,
    state.construction.orders.find((o) => o.id === orderId)?.kind,
  );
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

export function buildDurationUnits(state: GameState, kind?: string): bigint {
  return (
    unitsPerTick(state.stage.realSecondsPerDay, state.stage.ticksPerDay) *
    (kind === 'road' ? 30n : 1n)
  );
}

/** Matches availableForNewSupply without importing the economy query module. */
function newSupply(state: GameState, resourceId: string): number {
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

function requiredOf(state: GameState, kind: string, resourceId: string): number {
  const requirement = state.stage.constructionCatalog.find(
    (item) => item.facilityKind === kind && item.resourceId === resourceId,
  );
  return requirement?.quantity ?? 0;
}
