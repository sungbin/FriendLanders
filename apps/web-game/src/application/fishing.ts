import type { StageDefinition } from 'game-core';
import { bindProfessions } from './professions';
import {
  professions,
  fishGather,
  fishingHut,
} from '../../../../packages/game-content/src/professions';
export function withFishing(s: StageDefinition, demo: boolean): StageDefinition {
  const { width, height } = s.world;
  const pond = demo && width === 20 && height === 12 ? ['..##', '.###', '.##.', '.##.'] : [];
  const lake = ['..###..', '.#####.', '#######', '#####..', '.###...'];
  const paintMvpLake = !demo && s.stageId === 'mvp-single-city';
  const terrain = s.world.terrain.map((c, i) =>
    pond[Math.floor(i / width) - 1]?.[i % width] === '#' ||
    (paintMvpLake && lake[Math.floor(i / width) - 9]?.[(i % width) - 5] === '#')
      ? { kind: 'water', walkable: false, buildable: false }
      : c,
  );
  const sources = terrain.flatMap((c, i) =>
    c.kind === 'water' &&
    [
      i - width,
      i + width,
      ...(i % width ? [i - 1] : []),
      ...(i % width < width - 1 ? [i + 1] : []),
    ].some((j) => terrain[j]?.walkable)
      ? [
          {
            id: 'shoal-' + i,
            x: i % width,
            y: Math.floor(i / width),
            kind: 'shoal',
            resourceId: 'fish',
            quantity: 24,
          },
        ]
      : [],
  );
  if (!sources.length) return s;
  const kind = 'fishing-hut';
  return bindProfessions(
    {
      ...s,
      world: { ...s.world, terrain },
      initialFacilities: pond.length
        ? [...s.initialFacilities, { id: 'fishery-1', kind, anchor: { x: 4, y: 1 }, rotation: 0 }]
        : s.initialFacilities,
      facilityCatalog: [...s.facilityCatalog, fishingHut],
      laborCatalog: [...s.laborCatalog, { facilityKind: kind, maxWorkers: 2 }],
      constructionCatalog: [
        ...s.constructionCatalog,
        { facilityKind: kind, resourceId: 'wood', quantity: 4 },
      ],
      gatheringCatalog: [...s.gatheringCatalog, fishGather],
      initialSources: [...s.initialSources, ...sources],
      resourceCatalog: [...s.resourceCatalog, { id: 'fish', unitVolume: 1 }],
      foodCatalog: s.foodCatalog.length
        ? [...s.foodCatalog, { resourceId: 'fish', satietyGameMinutes: 240 }]
        : s.foodCatalog,
      storageCatalog: s.storageCatalog.map((d) => ({
        ...d,
        slotCount: Math.max(d.slotCount, d.allowedResourceIds.length + 1),
        allowedResourceIds: [...d.allowedResourceIds, 'fish'],
      })),
    },
    professions.filter((d) => d.id === 'fisher'),
  );
}
