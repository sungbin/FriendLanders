import {
  mvpFacilityCatalog,
  mvpInitialFacilities,
  mvpResidents,
  mvpWorldDefinition,
} from '../world/mvp-world';
import type { StageDefinition } from './types';

export const MVP_STAGE: StageDefinition = Object.freeze({
  stageId: 'mvp-single-city',
  realSecondsPerDay: 60,
  ticksPerDay: 1_440,
  speeds: Object.freeze([1, 2, 4]),
  world: mvpWorldDefinition(),
  facilityCatalog: mvpFacilityCatalog(),
  initialFacilities: mvpInitialFacilities(),
  roadSpeedMultiplier: 2,
  /** Provisional value. The movement rule reads this setting; 30 is not a final speed. */
  gameMinutesPerCell: 30,
  residents: mvpResidents(),
  cityId: 'mvp-city',
  /**
   * Provisional HUD content. These ids, volumes, and quantities are not an approved
   * resource list or balance. `food` is one bucket, not a meal or nutrition rule.
   */
  resourceCatalog: Object.freeze([
    Object.freeze({ id: 'wood', unitVolume: 1 }),
    Object.freeze({ id: 'stone', unitVolume: 1 }),
    Object.freeze({ id: 'food', unitVolume: 1 }),
  ]),
  storageCatalog: Object.freeze([
    Object.freeze({
      facilityKind: 'storage',
      slotCount: 3,
      slotCapacityVolume: 40,
      allowedResourceIds: Object.freeze(['wood', 'stone', 'food']),
    }),
  ]),
  initialStorage: Object.freeze([
    Object.freeze({
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-1',
      resourceId: 'wood',
      quantity: 24,
    }),
    Object.freeze({
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-2',
      resourceId: 'stone',
      quantity: 16,
    }),
    Object.freeze({
      facilityId: 'storage-1',
      slotId: 'storage-1:slot-3',
      resourceId: 'food',
      quantity: 8,
    }),
  ]),
  laborCatalog: Object.freeze([]),
  heroCatalog: Object.freeze([]),
  initialLaborEligibility: Object.freeze([]),
  initialAcquiredHeroes: Object.freeze([]),
  gatheringCatalog: Object.freeze([]),
  initialSources: Object.freeze([]),
  constructionCatalog: Object.freeze([]),
  productionCatalog: Object.freeze([]),
  foodCatalog: Object.freeze([]),
  mealQuantity: 0,
  initialFood: Object.freeze([]),
  initialOutputBuffer: Object.freeze([]),
  initialDay: 1,
  initialMinuteOfDay: 0,
  cropCatalog: Object.freeze([]),
  treeCatalog: Object.freeze([]),
});
