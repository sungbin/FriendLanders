import { PALETTE } from './palette';

/** One stored unit drawn in a shed. Presentation only; slots stay the quantity source. */
export type StoredSlotQuantity = {
  facilityId: string;
  slotId: string;
  resourceId: string | null;
  quantity: number;
};

export type WorldModelType = 'log' | 'rock' | 'sack' | 'box';

export type HudIconId = 'wood' | 'stone' | 'food' | 'neutral';

export type UnitPlacement = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
};

export type ResourceVisual = {
  resourceId: string;
  displayName: string;
  hudIcon: HudIconId;
  worldModelType: WorldModelType;
  primaryColor: string;
  secondaryColor: string;
  unitSize: { x: number; y: number; z: number };
  stack: {
    columns: number;
    rows: number;
    pitchX: number;
    pitchY: number;
    pitchZ: number;
    originX: number;
    originZ: number;
  };
  /** False when this id has no designed model and uses the neutral box. */
  defined: boolean;
};

export type SlotStack = {
  facilityId: string;
  slotId: string;
  resourceId: string;
  worldModelType: WorldModelType;
  units: readonly UnitPlacement[];
};

/** Inside the storehouse posts. The 2×2 shed inset is wider than this. */
export const INTERIOR_LIMIT = 0.78;

/** Top of the shed floor, in the facility's local space. */
export const STACK_FLOOR_Y = 0.08;

const VISUALS: Readonly<Record<string, ResourceVisual>> = {
  wood: {
    resourceId: 'wood',
    displayName: 'Wood',
    hudIcon: 'wood',
    worldModelType: 'log',
    primaryColor: PALETTE.timber,
    secondaryColor: PALETTE.workshopDoor,
    unitSize: { x: 0.34, y: 0.07, z: 0.07 },
    stack: {
      columns: 1,
      rows: 4,
      pitchX: 0,
      pitchY: 0.078,
      pitchZ: 0.085,
      originX: -0.4,
      originZ: -0.28,
    },
    defined: true,
  },
  stone: {
    resourceId: 'stone',
    displayName: 'Stone',
    hudIcon: 'stone',
    worldModelType: 'rock',
    primaryColor: PALETTE.restricted,
    secondaryColor: PALETTE.neutralRoof,
    unitSize: { x: 0.09, y: 0.07, z: 0.08 },
    stack: {
      columns: 4,
      rows: 2,
      pitchX: 0.13,
      pitchY: 0.09,
      pitchZ: 0.12,
      originX: 0.38,
      originZ: -0.24,
    },
    defined: true,
  },
  food: {
    resourceId: 'food',
    displayName: 'Food',
    hudIcon: 'food',
    worldModelType: 'sack',
    primaryColor: PALETTE.destination,
    secondaryColor: PALETTE.natural,
    unitSize: { x: 0.13, y: 0.1, z: 0.11 },
    stack: {
      columns: 2,
      rows: 2,
      pitchX: 0.16,
      pitchY: 0.12,
      pitchZ: 0.14,
      originX: 0,
      originZ: -0.55,
    },
    defined: true,
  },
  plank: {
    resourceId: 'plank',
    displayName: 'Plank',
    hudIcon: 'neutral',
    worldModelType: 'box',
    primaryColor: PALETTE.timber,
    secondaryColor: PALETTE.workshopDoor,
    unitSize: { x: 0.28, y: 0.04, z: 0.1 },
    stack: {
      columns: 2,
      rows: 3,
      pitchX: 0.16,
      pitchY: 0.05,
      pitchZ: 0.12,
      originX: 0.2,
      originZ: 0.2,
    },
    defined: true,
  },
  wheat: {
    resourceId: 'wheat',
    displayName: 'Wheat',
    hudIcon: 'food',
    worldModelType: 'sack',
    primaryColor: PALETTE.destination,
    secondaryColor: PALETTE.natural,
    unitSize: { x: 0.13, y: 0.1, z: 0.11 },
    stack: {
      columns: 2,
      rows: 2,
      pitchX: 0.16,
      pitchY: 0.12,
      pitchZ: 0.14,
      originX: 0,
      originZ: -0.55,
    },
    defined: true,
  },
  carrot: {
    resourceId: 'carrot',
    displayName: 'Carrot',
    hudIcon: 'food',
    worldModelType: 'sack',
    primaryColor: PALETTE.destination,
    secondaryColor: PALETTE.natural,
    unitSize: { x: 0.13, y: 0.1, z: 0.11 },
    stack: {
      columns: 2,
      rows: 2,
      pitchX: 0.16,
      pitchY: 0.12,
      pitchZ: 0.14,
      originX: 0,
      originZ: -0.55,
    },
    defined: true,
  },
  fish: {
    resourceId: 'fish',
    displayName: '생선',
    hudIcon: 'food',
    worldModelType: 'box',
    primaryColor: '#599895',
    secondaryColor: '#f3ce86',
    unitSize: { x: 0.16, y: 0.085, z: 0.09 },
    stack: {
      columns: 2,
      rows: 2,
      pitchX: 0.17,
      pitchY: 0.1,
      pitchZ: 0.11,
      originX: 0,
      originZ: -0.36,
    },
    defined: true,
  },
  apple: {
    resourceId: 'apple',
    displayName: 'Apple',
    hudIcon: 'food',
    worldModelType: 'sack',
    primaryColor: PALETTE.destination,
    secondaryColor: PALETTE.natural,
    unitSize: { x: 0.13, y: 0.1, z: 0.11 },
    stack: {
      columns: 2,
      rows: 2,
      pitchX: 0.16,
      pitchY: 0.12,
      pitchZ: 0.14,
      originX: 0,
      originZ: -0.55,
    },
    defined: true,
  },
};

export function hasResourceVisual(resourceId: string): boolean {
  return VISUALS[resourceId] !== undefined;
}

/** Known resources use their model. Any other id stays visible as a neutral box. */
export function resourceVisual(resourceId: string): ResourceVisual {
  return (
    VISUALS[resourceId] ?? {
      resourceId,
      displayName: resourceId,
      hudIcon: 'neutral',
      worldModelType: 'box',
      primaryColor: PALETTE.neutralWall,
      secondaryColor: PALETTE.neutralRoof,
      unitSize: { x: 0.12, y: 0.1, z: 0.12 },
      stack: {
        columns: 3,
        rows: 3,
        pitchX: 0.14,
        pitchY: 0.12,
        pitchZ: 0.14,
        originX: 0,
        originZ: -0.2,
      },
      defined: false,
    }
  );
}

/**
 * One placement per stored unit. Index 0..n-1 does not depend on later units,
 * so a smaller count keeps the same piles in front.
 */
export function unitPlacements(visual: ResourceVisual, quantity: number): UnitPlacement[] {
  if (quantity <= 0) {
    return [];
  }

  const { columns, rows, pitchX, pitchY, pitchZ, originX, originZ } = visual.stack;
  const perLayer = columns * rows;
  const units: UnitPlacement[] = [];

  for (let index = 0; index < quantity; index += 1) {
    const layer = Math.floor(index / perLayer);
    const within = index % perLayer;
    const column = within % columns;
    const row = Math.floor(within / columns);
    const varied = variation(visual.worldModelType, index);
    units.push({
      x: originX + (column - (columns - 1) / 2) * pitchX,
      y: STACK_FLOOR_Y + (visual.unitSize.y * varied.scale) / 2 + layer * pitchY,
      z: originZ + (row - (rows - 1) / 2) * pitchZ,
      yaw: varied.yaw,
      scale: varied.scale,
    });
  }

  return units;
}

/** One stack per occupied slot. Empty slots are omitted. Slot rows are not merged. */
export function slotStacks(slots: readonly StoredSlotQuantity[]): SlotStack[] {
  const stacks: SlotStack[] = [];

  for (const slot of slots) {
    if (slot.resourceId === null || slot.quantity <= 0) {
      continue;
    }

    const visual = resourceVisual(slot.resourceId);
    stacks.push({
      facilityId: slot.facilityId,
      slotId: slot.slotId,
      resourceId: slot.resourceId,
      worldModelType: visual.worldModelType,
      units: unitPlacements(visual, slot.quantity),
    });
  }

  stacks.sort(
    (left, right) =>
      left.facilityId.localeCompare(right.facilityId) || left.slotId.localeCompare(right.slotId),
  );
  return stacks;
}

export function horizontalReach(
  visual: ResourceVisual,
  unit: UnitPlacement,
): { x: number; z: number } {
  const yaw = Math.abs(unit.yaw);
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  const halfX = (visual.unitSize.x * unit.scale) / 2;
  const halfZ = (visual.unitSize.z * unit.scale) / 2;
  return {
    x: Math.abs(halfX * cosine) + Math.abs(halfZ * sine),
    z: Math.abs(halfX * sine) + Math.abs(halfZ * cosine),
  };
}

function variation(type: WorldModelType, index: number): { yaw: number; scale: number } {
  if (type === 'rock') {
    return {
      yaw: ((index % 5) - 2) * 0.1,
      scale: 0.92 + (index % 3) * 0.04,
    };
  }

  return { yaw: 0, scale: 1 };
}
