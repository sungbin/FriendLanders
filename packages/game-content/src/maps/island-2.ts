import { timberGather } from '../professions';
import { paintRows } from './terrain';
import type { CampaignMap } from './types';

const WIDTH = 40;
const HEIGHT = 32;

/** Open farmland east of the village, with a walkable haul strip. */
export const island2Map: CampaignMap = {
  islandId: '2',
  stageId: 'island-2',
  title: '황금빛 들판',
  summary:
    '임시 목표입니다. 최종 농사·제빵 콘텐츠가 준비되기 전까지 농장 1개 완공으로 다음 섬 해금을 확인합니다.',
  prerequisiteStageId: 'island-1',
  nextStageId: 'island-3',
  requiredGoals: [
    {
      id: 'island-2-farm',
      kind: 'facility-complete',
      title: '농장 1개 건설 (임시)',
      facilityKind: 'farm',
      count: 1,
    },
  ],
  optionalGoals: [],
  width: WIDTH,
  height: HEIGHT,
  rows: paintRows(WIDTH, HEIGHT, ({ fill }) => {
    fill(12, 8, 36, 8, '=');
    fill(24, 8, 24, 28, '=');
  }),
  naturalElements: [
    { id: 'tree-1', x: 3, y: 26, kind: 'timber' },
    { id: 'tree-2', x: 5, y: 27, kind: 'timber' },
    { id: 'mill-site', x: 30, y: 18, kind: 'unspecified' },
    { id: 'bakery-site', x: 20, y: 18, kind: 'unspecified' },
  ],
  initialFacilities: [
    { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 5, y: 8 }, rotation: 0 },
    { id: 'storage-1', kind: 'storage', anchor: { x: 9, y: 8 }, rotation: 0 },
  ],
  residents: [
    { id: 'resident-1', x: 7, y: 11, sex: 'female' },
    { id: 'resident-2', x: 8, y: 11, sex: 'male' },
    { id: 'resident-3', x: 6, y: 12, sex: 'female' },
  ],
  initialSources: [
    { id: 'tree-1', x: 3, y: 26, kind: 'timber', resourceId: 'wood', quantity: 3 },
    { id: 'tree-2', x: 5, y: 27, kind: 'timber', resourceId: 'wood', quantity: 3 },
  ],
  initialStorage: [
    { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 28 },
    { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'stone', quantity: 12 },
    { facilityId: 'storage-1', slotId: 'storage-1:slot-3', resourceId: 'food', quantity: 12 },
  ],
  gathering: [timberGather],
};
