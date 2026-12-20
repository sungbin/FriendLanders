import { seedLog001 } from './log-001';

export const slot = {
  createStage() {
    return {
      ...seedLog001.createStage(),
      stageId: 'dev-fg09',
      resourceCatalog: [
        { id: 'wood', unitVolume: 1 },
        { id: 'food', unitVolume: 2 },
      ],
      storageCatalog: [
        {
          facilityKind: 'storage',
          slotCount: 2,
          slotCapacityVolume: 4,
          allowedResourceIds: ['wood', 'food'],
        },
      ],
    };
  },
};
