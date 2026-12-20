import { applyTownBalance, productTownBalance } from './town-balance';
import { cancelTargets, type GameState, type StageDefinition } from 'game-core';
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
  apple: '사과',
};

export const FOOD_ITEM_IDS = ['wheat', 'carrot', 'apple', 'food'] as const;

export function isFoodItem(resourceId: string): boolean {
  return (FOOD_ITEM_IDS as readonly string[]).includes(resourceId);
}

export function foodQuantity(resources: readonly { id: string; quantity: number }[]): number {
  return resources.reduce((sum, item) => sum + (isFoodItem(item.id) ? item.quantity : 0), 0);
}

const TOWN_GOODS = ['wood', 'stone', 'plank', 'wheat', 'carrot', 'apple'] as const;

function cropGood(cropId: string, resourceId: string): string {
  if (resourceId !== 'food') return resourceId;
  return cropId === 'carrot' ? 'carrot' : 'wheat';
}

/** Town stock keeps each good apart. HUD food is the sum of the edible goods. */
function distinguishTownGoods(stage: StageDefinition): StageDefinition {
  const unitVolume = stage.resourceCatalog[0]?.unitVolume ?? 1;
  const kept = stage.resourceCatalog.filter((resource) => resource.id !== 'food');
  const resourceCatalog = [
    ...kept,
    ...TOWN_GOODS.filter((id) => !kept.some((resource) => resource.id === id)).map((id) => ({
      id,
      unitVolume,
    })),
  ];
  const satiety = stage.foodCatalog[0]?.satietyGameMinutes;
  return {
    ...stage,
    resourceCatalog,
    cropCatalog: stage.cropCatalog.map((crop) => ({
      ...crop,
      resourceId: cropGood(crop.cropId, crop.resourceId),
    })),
    treeCatalog: stage.treeCatalog.map((tree) => ({
      ...tree,
      fruitResourceId: tree.fruitResourceId === 'food' ? 'apple' : tree.fruitResourceId,
    })),
    foodCatalog:
      stage.foodCatalog.length === 0 || satiety === undefined
        ? stage.foodCatalog
        : (['wheat', 'carrot', 'apple'] as const).map((resourceId) => ({
            resourceId,
            satietyGameMinutes: satiety,
          })),
    initialStorage: stage.initialStorage.map((slot) => ({
      ...slot,
      resourceId: slot.resourceId === 'food' ? 'wheat' : slot.resourceId,
    })),
    storageCatalog: stage.storageCatalog.map((storage) => ({
      ...storage,
      slotCount: Math.max(storage.slotCount, TOWN_GOODS.length),
      ...(storage.facilityKind === 'storage' && storage.sharedCapacityVolume !== undefined
        ? { sharedCapacityVolume: storage.sharedCapacityVolume }
        : {}),
      allowedResourceIds: [
        ...new Set([...storage.allowedResourceIds.filter((id) => id !== 'food'), ...TOWN_GOODS]),
      ],
    })),
    gatheringCatalog: stage.gatheringCatalog.map((entry) => ({
      ...entry,
      resourceId: entry.resourceId === 'food' ? 'wheat' : entry.resourceId,
    })),
    initialSources: stage.initialSources.map((source) => ({
      ...source,
      resourceId: source.resourceId === 'food' ? 'wheat' : source.resourceId,
    })),
  };
}
export function townStage(
  base: StageDefinition,
  demo: boolean,
  override?: unknown,
): StageDefinition {
  const built = distinguishTownGoods(baseTownStage(base, demo));
  const balance = productTownBalance(built.stageId, override);
  return applyTownBalance(built, balance);
}

// Village 10's fixed scenario still uses the aggregate food id and four storage slots.
export function baseTownStage(base: StageDefinition, demo: boolean): StageDefinition {
  const extra = ['test-gather', 'test-mill', 'quarry', 'farm', 'forestry-office']
    .filter((kind) => !base.facilityCatalog.some((x) => x.kind === kind))
    .map((kind) => ({
      kind,
      width: 2,
      depth: kind === 'forestry-office' ? 3 : 2,
      rotationAllowed: true,
    }));
  const facilities = base.facilityCatalog.concat(extra);
  return {
    ...base,
    workplaceEntry: true,
    stageId: demo ? 'village-nine' : base.stageId,
    facilityCatalog: [...facilities, { kind: 'road', width: 1, depth: 1, rotationAllowed: false }],
    treeCatalog: base.treeCatalog.length
      ? base.treeCatalog
      : [
          {
            speciesId: 'pine',
            growthGameMinutes: 60,
            woodResourceId: 'wood',
            woodQuantity: 1,
            fruitResourceId: null,
            fruitQuantity: 0,
            fruitRegenGameMinutes: 0,
          },
          {
            speciesId: 'birch',
            growthGameMinutes: 60,
            woodResourceId: 'wood',
            woodQuantity: 1,
            fruitResourceId: null,
            fruitQuantity: 0,
            fruitRegenGameMinutes: 0,
          },
          {
            speciesId: 'fruit',
            growthGameMinutes: 60,
            woodResourceId: 'wood',
            woodQuantity: 1,
            fruitResourceId: 'food',
            fruitQuantity: 1,
            fruitRegenGameMinutes: base.ticksPerDay,
          },
        ],
    ...(demo
      ? {
          world: {
            ...base.world,
            naturalElements: [
              ...base.world.naturalElements,
              { id: 'rock-9', kind: 'rock', x: 10, y: 3 },
            ],
          },
          resourceCatalog: [...base.resourceCatalog, { id: 'stone', unitVolume: 1 }],
          gatheringCatalog: [
            ...base.gatheringCatalog,
            { facilityKind: 'quarry', resourceId: 'stone', naturalKind: 'rock' },
          ],
          initialSources: [
            ...base.initialSources,
            { id: 'rock-9', kind: 'rock', resourceId: 'stone', x: 10, y: 3, quantity: 8 },
          ],
          foodCatalog: [{ resourceId: 'food', satietyGameMinutes: 240 }],
          mealQuantity: 1,
          initialFood: base.residents.map((r, i) => ({
            residentId: r.id,
            hungryAt: 480 + (i === 2 ? 0 : 1440),
            lastMealAt: 480,
          })),
          storageCatalog: base.storageCatalog.map((c) => ({
            ...c,
            slotCount: 4,
            allowedResourceIds: [...c.allowedResourceIds, 'food', 'stone'],
          })),
        }
      : {}),
    initialFacilities: demo
      ? [
          ...base.initialFacilities,
          ...['farm', 'quarry', 'forestry-office'].map((kind, i) => ({
            kind,
            id: kind + '-1',
            anchor: { x: 6 + i * 3, y: 1 },
            rotation: 0 as const,
          })),
        ]
      : base.initialFacilities,
    initialLaborEligibility: demo
      ? base.initialLaborEligibility.map((x, i) => ({ ...x, eligible: i < 8 }))
      : base.initialLaborEligibility.length
        ? base.initialLaborEligibility
        : base.residents.map((r) => ({ residentId: r.id, eligible: true })),
    laborCatalog: [
      ...base.laborCatalog,
      ...facilities
        .filter(
          (f) =>
            !['simple-facility', 'storage'].includes(f.kind) &&
            !base.laborCatalog.some((l) => l.facilityKind === f.kind),
        )
        .map((f) => ({ facilityKind: f.kind, maxWorkers: 3 })),
    ],
    housingCatalog: base.housingCatalog.length
      ? base.housingCatalog
      : [{ facilityKind: 'simple-facility', residentCapacity: 4 }],
    fieldTillGameMinutes: 60,
    fieldSowGameMinutes: 60,
    cropCatalog: base.cropCatalog.length
      ? base.cropCatalog
      : [
          {
            cropId: 'grain',
            resourceId: 'food',
            growthGameMinutes: base.ticksPerDay * 2,
            yieldQuantity: 1,
          },
          {
            cropId: 'carrot',
            resourceId: 'food',
            growthGameMinutes: base.ticksPerDay * 2,
            yieldQuantity: 1,
          },
        ],
    constructionCatalog: [
      ...base.constructionCatalog,
      ...facilities
        .filter((f) => !base.constructionCatalog.some((l) => l.facilityKind === f.kind))
        .map((f) => ({
          facilityKind: f.kind,
          resourceId: 'wood',
          quantity: f.width * f.depth,
        })),
    ],
  };
}
export function objects(s: GameState) {
  return [
    ...s.construction.facilities.map((f) => ({ ...f, type: 'facility' })),
    ...s.construction.orders.map((f) => ({ ...f, type: 'order' })),
    ...s.construction.roads.map((r) => ({ id: r.id, type: 'road', kind: 'road', cells: [r] })),
    ...s.agriculture.plots.map((p) => ({ id: p.id, type: 'plot', kind: 'plot', cells: [p] })),
    ...s.forestry.tasks
      .filter((task) => task.purpose === 'plant')
      .map((task) => ({
        id: task.id,
        type: 'plant',
        kind: 'plant',
        cells: [{ x: task.x, y: task.y }],
      })),
  ];
}
export type Item = ReturnType<typeof objects>[number];

export const key = (o: Item) => o.type + ':' + o.id;
export function removeBatch(s: GameState, keys: Set<string>): GameState | null {
  const chosen = objects(s).filter((o) => keys.has(key(o)));
  if (!chosen.length || chosen.length !== keys.size) return null;
  return cancelTargets(
    s,
    chosen.map((item) => {
      const cell = item.cells[0];
      return {
        type: item.type,
        id: item.id,
        x: 'anchor' in item ? item.anchor.x : (cell?.x ?? 0),
        y: 'anchor' in item ? item.anchor.y : (cell?.y ?? 0),
      };
    }),
  );
}
export function prioritize(s: GameState, id: string) {
  const orders = [...s.construction.orders].sort((a, b) => a.sequence - b.sequence);
  const seq = orders.map((o) => o.sequence);
  orders.sort((a, b) => Number(b.id === id) - Number(a.id === id));
  return {
    ...s,
    construction: {
      ...s.construction,
      orders: orders.map((o, i) => ({ ...o, sequence: seq[i]! })),
    },
  };
}
