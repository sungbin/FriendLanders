/** Build menu groups. Kinds that are not listed stay in the workshop group. */
export const BUILD_CATEGORIES = [
  { id: 'basic', label: '기본건물' },
  { id: 'housing', label: '주택' },
  { id: 'workshop', label: '작업장' },
  { id: 'food', label: '음식건물' },
  { id: 'crop', label: '작물' },
  { id: 'tree', label: '나무' },
  { id: 'need', label: '욕구시설' },
  { id: 'road', label: '도로' },
] as const;

export type BuildCategoryId = (typeof BUILD_CATEGORIES)[number]['id'];

const KIND_CATEGORY: Record<string, BuildCategoryId> = {
  campfire: 'need',
  storage: 'basic',
  hall: 'basic',
  'fixed-block': 'basic',
  'simple-facility': 'housing',
  house: 'housing',
  'builders-workshop': 'workshop',
  'test-mill': 'workshop',
  'test-gather': 'workshop',
  lumbercamp: 'workshop',
  quarry: 'workshop',
  'fishing-hut': 'food',
  farm: 'food',
  'forestry-office': 'workshop',
  road: 'road',
};

export function categoryOf(kind: string): BuildCategoryId {
  return KIND_CATEGORY[kind] ?? 'workshop';
}

export type CropOffer = {
  cropId: string;
  label: string;
  enabled: boolean;
  note: string;
};

const CROP_LABEL: Record<string, string> = {
  grain: '벼 경작지',
  carrot: '당근 경작지',
};

/**
 * Rice and carrot are offered when the stage catalog lists them.
 * Both use that catalog's growth and yield. A missing id stays disabled.
 */
export function cropOffers(ids: readonly string[]): CropOffer[] {
  const has = new Set(ids);
  const offers: CropOffer[] = ['grain', 'carrot'].map((cropId) => ({
    cropId,
    label: CROP_LABEL[cropId] ?? cropId,
    enabled: has.has(cropId),
    note: has.has(cropId) ? '비용 없음' : '작물 목록에 없습니다',
  }));

  for (const cropId of ids) {
    if (cropId === 'grain' || cropId === 'carrot') continue;
    offers.push({ cropId, label: cropId, enabled: true, note: '1×1' });
  }

  return offers;
}

/** A village keeps at least one builders workshop. */
export function workshopRemovalAllowed(total: number, removing: number): boolean {
  return total === 0 || total - removing >= 1;
}

export function housingFigures(
  homes: readonly { capacity: number; residents: number }[],
  population: number,
): { homes: number; capacity: number; occupied: number; vacant: number; homeless: number } {
  const capacity = homes.reduce((sum, home) => sum + home.capacity, 0);
  const occupied = homes.reduce((sum, home) => sum + home.residents, 0);
  return {
    homes: homes.length,
    capacity,
    occupied,
    vacant: Math.max(0, capacity - occupied),
    homeless: Math.max(0, population - occupied),
  };
}
