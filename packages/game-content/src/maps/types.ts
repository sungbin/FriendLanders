export type TerrainGlyph = '.' | '~' | '=';

export type MapPoint = {
  x: number;
  y: number;
};

export type CampaignNaturalElement = {
  id: string;
  x: number;
  y: number;
  kind: string;
};

export type CampaignFacilityPlacement = {
  id: string;
  kind: string;
  anchor: MapPoint;
  rotation: 0 | 90 | 180 | 270;
};

export type CampaignResident = {
  id: string;
  x: number;
  y: number;
  sex?: 'male' | 'female';
};

export type CampaignGatherSource = {
  id: string;
  x: number;
  y: number;
  kind: string;
  resourceId: string;
  quantity: number;
};

export type CampaignStorageStock = {
  facilityId: string;
  slotId: string;
  resourceId: string;
  quantity: number;
};

export type CampaignGathering = {
  facilityKind: string;
  resourceId: string;
  naturalKind: string;
};

export type CampaignGoalKind = 'facility-complete' | 'grill-fish' | 'no-starvation';

/** Stage mission. Optional goals never unlock the next island. */
export type CampaignGoal = {
  id: string;
  kind: CampaignGoalKind;
  title: string;
  facilityKind?: string;
  count?: number;
};

/** Authored campaign island. Terrain rows start at y = 0 (south) and run west to east. */
export type CampaignMap = {
  islandId: string;
  stageId: string;
  title: string;
  summary: string;
  /** Previous campaign stageId. `null` means the island is open on a fresh record. */
  prerequisiteStageId: string | null;
  nextStageId: string | null;
  requiredGoals: readonly CampaignGoal[];
  optionalGoals: readonly CampaignGoal[];
  width: number;
  height: number;
  rows: readonly string[];
  naturalElements: readonly CampaignNaturalElement[];
  initialFacilities: readonly CampaignFacilityPlacement[];
  residents: readonly CampaignResident[];
  initialSources: readonly CampaignGatherSource[];
  initialStorage: readonly CampaignStorageStock[];
  gathering: readonly CampaignGathering[];
};
