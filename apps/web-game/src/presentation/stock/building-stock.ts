import {
  sharedCapacityVolume,
  sharedAvailableVolume,
  storageCapacityVolume,
  inboundCapacity,
  type GameState,
} from 'game-core';

import { stockStage, type StockStage } from './stock-stage';

export type StockStatus = 'empty' | 'short' | 'ok' | 'full';

export type StockRole = 'stored' | 'input' | 'output';

export type StockLine = {
  resourceId: string;
  role: StockRole;
  storedVolume?: number;
  label: string;
  /** Physical quantity still in the building. Reservations are not removed from this. */
  quantity: number;
  reserved: number;
  available: number;
  inTransit: number;
  /** Null when this line has no usable capacity. The UI must not invent one. */
  capacity: number | null;
  stage: StockStage;
  status: StockStatus;
  modelId: string;
};

export type BuildingStock = {
  facilityId: string;
  sharedFreeVolume?: number;
  usedVolume: number;
  capacityVolume: number | null;
  lines: readonly StockLine[];
};

const LABELS: Readonly<Record<string, string>> = {
  wood: '목재',
  stone: '석재',
  food: '식량',
  plank: '판자',
  wheat: '밀',
  carrot: '당근',
  apple: '사과',
};

/** wood uses the log stack. A single food id uses one crate and keeps the 식량 label. */
const MODELS: Readonly<Record<string, string>> = {
  wood: 'log',
  stone: 'stone',
  food: 'wheat',
  plank: 'plank',
  wheat: 'wheat',
  carrot: 'carrot',
  apple: 'apple',
};

export function stockLabel(resourceId: string): string {
  return LABELS[resourceId] ?? resourceId;
}

export function stockModelId(resourceId: string): string {
  return MODELS[resourceId] ?? 'wheat';
}

export function stockStatus(line: {
  quantity: number;
  reserved: number;
  available: number;
  inTransit: number;
  capacity: number | null;
}): StockStatus {
  if (line.capacity !== null && line.capacity > 0 && line.available <= 0 && line.quantity > 0) {
    return 'full';
  }

  if (line.quantity <= 0 && line.inTransit <= 0 && line.reserved <= 0) {
    return 'empty';
  }

  if (line.quantity <= 0 && (line.inTransit > 0 || line.reserved > 0)) {
    return 'short';
  }

  return 'ok';
}

export const STOCK_STATUS_LABEL: Readonly<Record<StockStatus, string>> = {
  empty: '비어 있음',
  short: '자재 부족',
  ok: '정상',
  full: '보관 공간 부족',
};

function unitVolume(state: GameState, resourceId: string): number | null {
  const resource = state.stage.resourceCatalog.find((item) => item.id === resourceId);

  if (resource === undefined || !(resource.unitVolume > 0)) {
    return null;
  }

  return resource.unitVolume;
}

function volumeToQuantity(volume: number, volumePerUnit: number | null): number {
  if (volumePerUnit === null || volumePerUnit <= 0) {
    return 0;
  }

  return Math.floor(volume / volumePerUnit);
}

function transitToward(state: GameState, facilityId: string): Map<string, number> {
  const totals = new Map<string, number>();

  const add = (resourceId: string, quantity: number): void => {
    totals.set(resourceId, (totals.get(resourceId) ?? 0) + quantity);
  };

  const logistics = state.logistics;
  const activities = logistics?.activities ?? [];
  const logisticsCarries = logistics?.carries ?? [];

  for (const activity of activities) {
    if (activity.storageId !== facilityId || activity.residentId === null) {
      continue;
    }

    if (activity.phase !== 'to-storage' && activity.phase !== 'awaiting-storage') {
      continue;
    }

    const carry = logisticsCarries.find((item) => item.residentId === activity.residentId);

    if (carry !== undefined) {
      add(carry.resourceId, carry.quantity);
    }
  }

  for (const task of state.forestry?.tasks ?? []) {
    if (task.storageId !== facilityId || task.residentId === null) {
      continue;
    }

    if (task.phase !== 'to-storage' && task.phase !== 'awaiting-storage') {
      continue;
    }

    const carry = (state.forestry?.carries ?? []).find(
      (item) => item.residentId === task.residentId,
    );

    if (carry !== undefined) {
      add(carry.resourceId, carry.quantity);
    }
  }

  for (const task of state.agriculture?.tasks ?? []) {
    if (task.storageId !== facilityId || task.residentId === null) {
      continue;
    }

    if (task.phase !== 'to-storage' && task.phase !== 'awaiting-storage') {
      continue;
    }

    const carry = (state.agriculture?.carries ?? []).find(
      (item) => item.residentId === task.residentId,
    );

    if (carry !== undefined) {
      add(carry.resourceId, carry.quantity);
    }
  }

  for (const task of state.production?.tasks ?? []) {
    if (task.residentId === null) {
      continue;
    }

    const toward =
      (task.storageId === facilityId && task.phase === 'to-storage') ||
      (task.facilityId === facilityId && task.phase === 'to-facility');

    if (!toward) {
      continue;
    }

    const carry = (state.production?.carries ?? []).find(
      (item) => item.residentId === task.residentId,
    );

    if (carry !== undefined) {
      add(carry.resourceId, carry.quantity);
    }
  }

  for (const task of state.constructionProgress?.tasks ?? []) {
    if (task.storageId !== facilityId || task.residentId === null || task.phase !== 'to-storage') {
      continue;
    }

    const carry = (state.constructionProgress?.carries ?? []).find(
      (item) => item.residentId === task.residentId,
    );

    if (carry !== undefined) {
      add(carry.resourceId, carry.quantity);
    }
  }

  return totals;
}

/** One read model for the stock panel and the 3D stacks. Reservations stay in the pile. */
export function buildingStock(state: GameState, facilityId: string): BuildingStock | null {
  const facility = state.economy.storage.find((item) => item.facilityId === facilityId);

  if (facility === undefined) {
    return productionStock(state, facilityId);
  }

  const transit = transitToward(state, facilityId);
  let usedVolume = 0;
  const capacityVolume =
    sharedCapacityVolume(state, facilityId) ?? storageCapacityVolume(state, facilityId);
  const sharedFreeVolume = sharedAvailableVolume(state, facilityId);
  let capacityKnown = true;
  const lines: StockLine[] = [];

  for (const slot of facility.slots) {
    if (slot.resourceId === null || slot.quantity <= 0) {
      continue;
    }

    const capacity = inboundCapacity(state, facilityId, slot.id);
    const perUnit = unitVolume(state, slot.resourceId);
    const reserved =
      capacity === null ? 0 : volumeToQuantity(capacity.reservedIncomingVolume, perUnit);
    const available =
      capacity === null ? 0 : volumeToQuantity(capacity.availableIncomingVolume, perUnit);
    const slotCapacity =
      sharedFreeVolume !== null || perUnit === null
        ? null
        : Math.floor(slot.capacityVolume / perUnit);
    const inTransit = transit.get(slot.resourceId) ?? 0;
    transit.delete(slot.resourceId);

    if (capacity === null || perUnit === null) {
      capacityKnown = false;
    } else {
      usedVolume += capacity.storedVolume;
    }

    const line = {
      resourceId: slot.resourceId,
      quantity: slot.quantity,
      reserved,
      available,
      inTransit,
      capacity: slotCapacity,
    };

    lines.push({
      ...line,
      role: 'stored',
      label: stockLabel(slot.resourceId),
      storedVolume: capacity?.storedVolume,
      stage:
        sharedFreeVolume === null
          ? stockStage(slot.quantity, slotCapacity)
          : stockStage(capacity?.storedVolume ?? 0, capacityVolume),
      status: sharedFreeVolume === 0 ? 'full' : stockStatus(line),
      modelId: stockModelId(slot.resourceId),
    });
  }

  for (const [resourceId, inTransit] of transit) {
    const line = {
      resourceId,
      quantity: 0,
      reserved: 0,
      available: 0,
      inTransit,
      capacity: null,
    };

    lines.push({
      ...line,
      role: 'stored',
      label: stockLabel(resourceId),
      stage: 0,
      status: stockStatus(line),
      modelId: stockModelId(resourceId),
    });
  }

  return {
    facilityId,
    usedVolume,
    ...(sharedFreeVolume === null ? {} : { sharedFreeVolume }),
    capacityVolume: capacityKnown ? capacityVolume : null,
    lines,
  };
}

function productionStock(state: GameState, facilityId: string): BuildingStock | null {
  const inputs = (state.production?.inputStock ?? []).filter(
    (item) => item.facilityId === facilityId,
  );
  const outputs = (state.production?.outputBuffer ?? []).filter(
    (item) => item.facilityId === facilityId,
  );

  if (inputs.length === 0 && outputs.length === 0) {
    return null;
  }

  const kind = state.construction?.facilities.find((item) => item.id === facilityId)?.kind;
  const recipe =
    kind === undefined
      ? undefined
      : state.stage.productionCatalog.find((item) => item.facilityKind === kind);
  const lines: StockLine[] = [];

  for (const stock of inputs) {
    const display =
      kind === undefined
        ? null
        : (state.stage.displayReferences?.[kind]?.[stock.resourceId] ?? null);
    lines.push(processLine(stock.resourceId, stock.quantity, null, 'input', display));
  }

  for (const stock of outputs) {
    const capacity =
      state.stage.facilityCatalog.find((f) => f.kind === kind)?.outputStore?.capacity ??
      recipe?.outputCapacity ??
      null;
    lines.push(processLine(stock.resourceId, stock.quantity, capacity, 'output'));
  }

  return { facilityId, usedVolume: 0, capacityVolume: null, lines };
}

function processLine(
  resourceId: string,
  quantity: number,
  capacity: number | null,
  role: StockRole,
  display = capacity,
): StockLine {
  const line = { quantity, reserved: 0, available: 0, inTransit: 0, capacity };
  const prefix = role === 'input' ? '원재료 ' : role === 'output' ? '생산품 ' : '';

  return {
    ...line,
    resourceId,
    role,
    label: `${prefix}${stockLabel(resourceId)}`,
    stage: stockStage(quantity, display),
    status: stockStatus(line),
    modelId: stockModelId(resourceId),
  };
}
