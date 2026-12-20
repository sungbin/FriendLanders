import { island1Map } from './island-1';
import { island2Map } from './island-2';
import { island3Map } from './island-3';
import type { CampaignMap } from './types';

export type { CampaignGoal, CampaignGoalKind, CampaignMap } from './types';
export { parseTerrainRows, paintRows, TERRAIN_FLAGS } from './terrain';
export { island1Map } from './island-1';
export { island2Map } from './island-2';
export { island3Map } from './island-3';

export const CAMPAIGN_MAPS: readonly CampaignMap[] = [island1Map, island2Map, island3Map];

export function campaignMapByIslandId(islandId: string | null): CampaignMap | undefined {
  if (islandId === null) return undefined;
  return CAMPAIGN_MAPS.find((map) => map.islandId === islandId);
}

export function campaignMapByStageId(stageId: string): CampaignMap | undefined {
  return CAMPAIGN_MAPS.find((map) => map.stageId === stageId);
}
