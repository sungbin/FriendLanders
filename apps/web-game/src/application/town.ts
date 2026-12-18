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
};
export function townStage(base: StageDefinition, demo: boolean): StageDefinition {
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
