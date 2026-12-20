import { stoneGather, timberGather } from '../professions';
import { paintRows } from './terrain';
import type { CampaignGatherSource, CampaignMap, CampaignNaturalElement } from './types';

const WIDTH = 48;
const HEIGHT = 36;

function timberPatch(): { elements: CampaignNaturalElement[]; sources: CampaignGatherSource[] } {
  const spots = [
    [3, 8],
    [5, 10],
    [4, 14],
    [7, 16],
    [3, 20],
    [6, 22],
    [4, 26],
    [8, 28],
    [5, 30],
    [9, 12],
  ] as const;
  return {
    elements: spots.map(([x, y], i) => ({ id: `tree-${i + 1}`, x, y, kind: 'timber' })),
    sources: spots.map(([x, y], i) => ({
      id: `tree-${i + 1}`,
      x,
      y,
      kind: 'timber',
      resourceId: 'wood',
      quantity: 3,
    })),
  };
}

function rockPatch(): { elements: CampaignNaturalElement[]; sources: CampaignGatherSource[] } {
  const spots = [
    [38, 8],
    [41, 10],
    [39, 14],
    [43, 16],
    [37, 20],
    [42, 22],
    [40, 26],
    [44, 28],
  ] as const;
  return {
    elements: spots.map(([x, y], i) => ({ id: `rock-${i + 1}`, x, y, kind: 'rock' })),
    sources: spots.map(([x, y], i) => ({
      id: `rock-${i + 1}`,
      x,
      y,
      kind: 'rock',
      resourceId: 'stone',
      quantity: 8,
    })),
  };
}

const timber = timberPatch();
const rocks = rockPatch();

/** Forest west, rocks east, open village center for later civic buildings. */
export const island3Map: CampaignMap = {
  islandId: '3',
  stageId: 'island-3',
  title: '숲과 돌의 마을',
  summary:
    '임시 목표입니다. 최종 교육 시설이 준비되기 전까지 채석장 1개 완공으로 마지막 섬 클리어를 확인합니다.',
  prerequisiteStageId: 'island-2',
  nextStageId: null,
  requiredGoals: [
    {
      id: 'island-3-quarry',
      kind: 'facility-complete',
      title: '채석장 1개 건설 (임시)',
      facilityKind: 'quarry',
      count: 1,
    },
  ],
  optionalGoals: [],
  width: WIDTH,
  height: HEIGHT,
  rows: paintRows(WIDTH, HEIGHT, ({ fill }) => {
    fill(14, 6, 14, 30, '=');
    fill(33, 6, 33, 30, '=');
    fill(14, 16, 33, 16, '=');
  }),
  naturalElements: [...timber.elements, ...rocks.elements],
  initialFacilities: [
    { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 21, y: 18 }, rotation: 0 },
    { id: 'storage-1', kind: 'storage', anchor: { x: 26, y: 18 }, rotation: 0 },
  ],
  residents: [
    { id: 'resident-1', x: 23, y: 21, sex: 'female' },
    { id: 'resident-2', x: 24, y: 21, sex: 'male' },
    { id: 'resident-3', x: 25, y: 21, sex: 'female' },
  ],
  initialSources: [...timber.sources, ...rocks.sources],
  initialStorage: [
    { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 20 },
    { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'stone', quantity: 18 },
    { facilityId: 'storage-1', slotId: 'storage-1:slot-3', resourceId: 'food', quantity: 10 },
  ],
  gathering: [timberGather, stoneGather],
};
