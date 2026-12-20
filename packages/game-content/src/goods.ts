export const titles: Record<string, string> = {
  'simple-facility': '주택',
  'builders-workshop': '건축소',
  storage: '창고',
  'test-gather': '벌목소',
  'test-mill': '제재소',
  quarry: '채석장',
  farm: '농장',
  'forestry-office': '임업소',
  road: '도로',
  plot: '경작지',
  plant: '식재',
  carrot: '당근',
  pine: '소나무',
  birch: '자작나무',
  fruit: '과일나무',
  wood: '목재',
  stone: '석재',
  food: '식량',
  plank: '판자',
  wheat: '밀',
  campfire: '모닥불',
  'fishing-hut': '낚시 오두막',
  fish: '생선',
  apple: '사과',
};

export const FOOD_ITEM_IDS = ['wheat', 'carrot', 'apple', 'fish', 'food'] as const;
export const TOWN_GOODS = ['wood', 'stone', 'plank', 'wheat', 'carrot', 'apple'] as const;

/** Stock tabs. Add a new resource here when it should appear in village stock. */
export type ResourceCategory = 'food' | 'raw' | 'processed';

export const RESOURCE_CATEGORIES: Readonly<Record<string, ResourceCategory>> = {
  wheat: 'food',
  carrot: 'food',
  apple: 'food',
  fish: 'food',
  food: 'food',
  wood: 'raw',
  stone: 'raw',
  plank: 'processed',
};

export function resourceCategory(resourceId: string): ResourceCategory {
  return RESOURCE_CATEGORIES[resourceId] ?? 'raw';
}

export function resourceTitle(resourceId: string): string {
  return titles[resourceId] ?? resourceId;
}
