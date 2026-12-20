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
  /** Provisional. One open-ground cell costs this many game minutes. Roads cost half. */
  gameMinutesPerCell: 15,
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
  initialLaborEligibility: Object.freeze([]),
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
  /** UR-06-006 and UR-10-018. 08:00, 17:00, 23:00, 08:00. */
  daylight: Object.freeze({ start: 360, end: 1140 }),
  workStartMinute: 8 * 60,
  workEndMinute: 17 * 60,
  sleepStartMinute: 23 * 60,
  sleepEndMinute: 8 * 60,
  housingCatalog: Object.freeze([]),
  housingSeed: 1,
  adultAtMinute: 0,
  elderlyAtMinute: 1_000_000_000,
  populationSeed: 1,
  birthChancePerDay: 0,
  agingDeathChancePerDay: 0,
  maxBirthsPerJudgment: 1,
  cropCatalog: Object.freeze([]),
  treeCatalog: Object.freeze([]),
  /**
   * Provisional. Not a product balance.
   * 400/1000 leave at 17:00 so a fixed seed can show both early sleep and wandering.
   * Radius 4, wait 12 game minutes, food search gap 30 game minutes.
   */
  lifeSeed: 1,
  lifeEarlyReturnPermille: 400,
  lifeWanderRadius: 4,
  lifeWanderWaitMinutes: 12,
  lifeFoodResearchMinutes: 30,
});
