import { timberGather } from '../professions';
import { paintRows } from './terrain';
import type { CampaignMap } from './types';

const WIDTH = 32;
const HEIGHT = 24;

/** South coast fishing village. Water occupies y = 0..3. */
export const island1Map: CampaignMap = {
  islandId: '1',
  stageId: 'island-1',
  title: '작은 어촌의 저녁',
  summary: '해안 마을에서 낚시 오두막과 모닥불을 짓고, 주민이 굶주리지 않게 생선을 굽습니다.',
  prerequisiteStageId: null,
  nextStageId: 'island-2',
  requiredGoals: [
    {
      id: 'island-1-hut',
      kind: 'facility-complete',
      title: '낚시 오두막 1개 건설',
      facilityKind: 'fishing-hut',
      count: 1,
    },
    {
      id: 'island-1-fire',
      kind: 'facility-complete',
      title: '모닥불 1개 건설',
      facilityKind: 'campfire',
      count: 1,
    },
    {
      id: 'island-1-grill',
      kind: 'grill-fish',
      title: '생선 10마리 굽기',
      count: 10,
    },
    {
      id: 'island-1-fed',
      kind: 'no-starvation',
      title: '클리어까지 주민이 한 명도 굶주림으로 사망하지 않기',
    },
  ],
  optionalGoals: [],
  width: WIDTH,
  height: HEIGHT,
  rows: paintRows(WIDTH, HEIGHT, ({ fill }) => {
    fill(0, 0, WIDTH - 1, 3, '~');
  }),
  naturalElements: [
    { id: 'tree-1', x: 4, y: 20, kind: 'timber' },
    { id: 'tree-2', x: 6, y: 21, kind: 'timber' },
    { id: 'tree-3', x: 27, y: 20, kind: 'timber' },
  ],
  initialFacilities: [
    { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 8, y: 9 }, rotation: 0 },
    { id: 'storage-1', kind: 'storage', anchor: { x: 13, y: 9 }, rotation: 0 },
  ],
  residents: [
    { id: 'resident-1', x: 10, y: 12, sex: 'female' },
    { id: 'resident-2', x: 11, y: 12, sex: 'male' },
    { id: 'resident-3', x: 12, y: 12, sex: 'female' },
  ],
  initialSources: [
    { id: 'tree-1', x: 4, y: 20, kind: 'timber', resourceId: 'wood', quantity: 3 },
    { id: 'tree-2', x: 6, y: 21, kind: 'timber', resourceId: 'wood', quantity: 3 },
    { id: 'tree-3', x: 27, y: 20, kind: 'timber', resourceId: 'wood', quantity: 3 },
  ],
  initialStorage: [
    { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 24 },
    { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'stone', quantity: 16 },
    { facilityId: 'storage-1', slotId: 'storage-1:slot-3', resourceId: 'food', quantity: 10 },
  ],
  gathering: [timberGather],
};
