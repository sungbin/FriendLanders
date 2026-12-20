import { townCapacity } from '../../application/storage-settings';
import { bayCount, tierCount } from '../../presentation/stock/packing';
import { stockStage, type StockStage } from '../../presentation/stock/stock-stage';
import { stockLabel } from '../../presentation/stock/building-stock';

/** One display bay, not a per-resource storage limit. */
export const STORAGE_SLOT_CAPACITY = Math.ceil(townCapacity / bayCount);

/** MVP resource catalog ids. Town storage may also hold plank. */
export const RESOURCE_IDS = ['wood', 'stone', 'food'] as const;
export type ResourceId = (typeof RESOURCE_IDS)[number];

export const LOAD_COUNTS = [1, 3, 6, 9] as const;

/** Warehouse stack rows. food stays a town aggregate; these ids match authored crates. */
export const STACK_GOODS = [
  { id: 'wood', slot: 'stored-log', label: '원목' },
  { id: 'plank', slot: 'stored-plank', label: '판재' },
  { id: 'stone', slot: 'stored-stone', label: '석재' },
  { id: 'wheat', slot: 'stored-wheat', label: '밀' },
  { id: 'carrot', slot: 'stored-carrot', label: '당근' },
  { id: 'apple', slot: 'stored-apple', label: '사과' },
] as const;

export const STACK_QUANTITIES = Array.from({ length: tierCount + 1 }, (_, i) =>
  Math.floor((i * STORAGE_SLOT_CAPACITY) / tierCount),
);
export function distribute(amount: number, index: number, parts: number) {
  return Math.floor(amount / parts) + Number(index < amount % parts);
}

export function stackCaption(label: string, quantity: number, capacity = STORAGE_SLOT_CAPACITY) {
  const stage = loadStage(quantity, capacity);
  return quantity <= 0 ? label + ' · 빈 상태' : label + ' · ' + stage + '단계';
}

/** Town fills an empty tree catalog with these species. */
export const TREE_SPECIES = [
  { id: 'pine', label: '소나무', fruitResourceId: null },
  { id: 'birch', label: '자작나무', fruitResourceId: null },
  { id: 'fruit', label: '과일나무', fruitResourceId: 'food' },
] as const;

export const TREE_STAGES = [
  { id: 'sapling', label: '묘목', phase: 'growing' as const, progress: 0, fruitReady: false },
  { id: 'growing', label: '성장', phase: 'growing' as const, progress: 0.7, fruitReady: false },
  { id: 'mature', label: '성목', phase: 'mature' as const, progress: 1, fruitReady: false },
  { id: 'fruit', label: '열매', phase: 'mature' as const, progress: 1, fruitReady: true },
] as const;

export function loadStage(quantity: number, capacity = STORAGE_SLOT_CAPACITY): StockStage {
  return stockStage(quantity, capacity);
}

export function loadCaption(
  resourceId: string,
  quantity: number,
  capacity = STORAGE_SLOT_CAPACITY,
) {
  const stage = loadStage(quantity, capacity);
  return stockLabel(resourceId) + ' · ' + quantity + '개 · ' + stage + '단계';
}

export function fruitSupported(speciesId: string): boolean {
  return TREE_SPECIES.some(
    (species) => species.id === speciesId && species.fruitResourceId !== null,
  );
}

type Slot = [string, 'stored' | 'input' | 'output'];
const workshopSlots: Record<string, Slot[]> = {
  'builders-workshop': [
    ['plank', 'input'],
    ['stone', 'input'],
  ],
  'test-mill': [
    ['wood', 'input'],
    ['plank', 'output'],
  ],
  'test-gather': [['wood', 'output']],
  quarry: [['stone', 'output']],
  farm: [
    ['carrot', 'output'],
    ['wheat', 'output'],
  ],
};
export function stockSlots(kind: string, filter: string): Slot[] {
  if (kind === 'storage')
    return STACK_GOODS.filter((g) => filter === 'all' || filter === g.id).map((g) => [
      g.id,
      'stored',
    ]);
  return workshopSlots[kind] ?? [];
}
