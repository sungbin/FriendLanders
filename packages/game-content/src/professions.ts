export type Profession = {
  id: string;
  facilityKind: string;
  action: 'build' | 'process' | 'gather' | 'farm' | 'forestry';
  depth?: number;
  extra?: boolean;
  recipe?: {
    jobId: string;
    inputs: { resourceId: string; quantity: number }[];
    outputs: { resourceId: string; quantity: number }[];
    outputCapacity: number;
  };
};
export const millRecipe = {
  jobId: 'morning-saw',
  inputs: [{ resourceId: 'wood', quantity: 1 }],
  outputs: [{ resourceId: 'plank', quantity: 1 }],
  outputCapacity: 4,
};
export const professions: readonly Profession[] = [
  { id: 'fisher', facilityKind: 'fishing-hut', action: 'gather' },
  { id: 'builder', facilityKind: 'builders-workshop', action: 'build' },
  { id: 'lumberjack', facilityKind: 'test-gather', action: 'gather', extra: true },
  { id: 'sawyer', facilityKind: 'test-mill', action: 'process', extra: true },
  { id: 'miner', facilityKind: 'quarry', action: 'gather', extra: true },
  { id: 'farmer', facilityKind: 'farm', action: 'farm', extra: true },
  { id: 'forester', facilityKind: 'forestry-office', action: 'forestry', extra: true, depth: 3 },
  { id: 'camp-worker', facilityKind: 'lumbercamp', action: 'gather' },
  { id: 'mill-worker', facilityKind: 'sawmill', action: 'process' },
];

export const stoneGather = {
  facilityKind: 'quarry',
  resourceId: 'stone',
  naturalKind: 'rock',
} as const;

export const timberGather = {
  facilityKind: 'test-gather',
  resourceId: 'wood',
  naturalKind: 'timber',
} as const;

export const fishGather = {
  facilityKind: 'fishing-hut',
  naturalKind: 'shoal',
  connectedTerrain: 'water',
  exclusiveApproach: true,
  deliverToWorkplace: true,
  resourceId: 'fish',
  durationTicks: 30,
} as const;

export const fishingHut = {
  kind: fishGather.facilityKind,
  width: 2,
  depth: 2,
  rotationAllowed: true,
  adjacentTerrain: fishGather.connectedTerrain,
  outputStore: { resourceId: fishGather.resourceId, capacity: 6, autoTransfer: true },
} as const;
