import type { FacilityDefinition, InitialFacilityPlacement } from '../construction/types';
import { createEconomy } from '../economy/create-economy';
import { storeResource } from '../economy/commands';
import type {
  InitialStorageStock,
  ResourceDefinition,
  StorageFacilityDefinition,
} from '../economy/types';
import { copyLaborCatalog, createInitialLabor } from '../labor/create-labor';
import { emptyConstructionProgress } from '../construction/types';
import { emptyProductionProgress } from '../production/types';
import { copyProductionCatalog } from '../production/requirements';
import { emptyAgricultureState } from '../agriculture/types';
import { copyCropCatalog } from '../agriculture/query';
import { emptyForestryState } from '../forestry/types';
import { copyTreeCatalog } from '../forestry/query';
import {
  copyFoodCatalog,
  copyInitialFood,
  copyInitialOutput,
  createFoodState,
} from '../food/sources';
import { copyConstructionCatalog } from '../construction/requirements';
import { copyGatheringCatalog, copyInitialSources, createLogistics } from '../logistics/commands';
import type { LaborDefinition, LaborEligibilityRecord } from '../labor/types';
import { assignHomes, validateHousingCatalog } from '../housing/assign';
import { initialLife } from '../life/advance';
import { validatePopulationSettings } from '../population/life';
import { createHealthState } from '../wellbeing/health';
import { copyHappinessSettings } from '../wellbeing/settings';
import { createResidents } from '../resident/create-residents';
import { assertExactStepDurations } from '../resident/duration';
import { createInitialWorld } from '../world/create-world';
import type { WorldDefinition } from '../world/types';
import { copyCampaignDefinition, emptyCampaignAttempt, settleCampaign } from '../campaign/progress';
import { unitsPerTick } from './scale';
import type { GameState, StageDefinition } from './types';

function copyStage(definition: StageDefinition, speeds: readonly number[]): StageDefinition {
  const world: WorldDefinition = {
    width: definition.world.width,
    height: definition.world.height,
    cellSize: definition.world.cellSize,
    terrain: Object.freeze(definition.world.terrain.map((cell) => ({ ...cell }))),
    naturalElements: Object.freeze(
      definition.world.naturalElements.map((element) => ({ ...element })),
    ),
  };
  const facilityCatalog: readonly FacilityDefinition[] = Object.freeze(
    definition.facilityCatalog.map((facility) => {
      const store = facility.outputStore;
      if (!store) return { ...facility };
      if (
        !Number.isSafeInteger(store.capacity) ||
        store.capacity <= 0 ||
        !definition.resourceCatalog.some((r) => r.id === store.resourceId)
      )
        throw new RangeError('Invalid output store');
      const recipe = definition.productionCatalog.find((r) => r.facilityKind === facility.kind);
      if (
        recipe &&
        (recipe.outputs[0]?.resourceId !== store.resourceId ||
          recipe.outputCapacity !== store.capacity)
      )
        throw new RangeError('Conflicting output store and recipe');
      return { ...facility, outputStore: Object.freeze({ ...store }) };
    }),
  );
  const initialFacilities: readonly InitialFacilityPlacement[] = Object.freeze(
    definition.initialFacilities.map((facility) => ({
      ...facility,
      anchor: { ...facility.anchor },
    })),
  );
  const resourceCatalog: readonly ResourceDefinition[] = Object.freeze(
    definition.resourceCatalog.map((resource) =>
      Object.freeze({ id: resource.id, unitVolume: resource.unitVolume }),
    ),
  );
  const storageCatalog: readonly StorageFacilityDefinition[] = Object.freeze(
    definition.storageCatalog.map((storage) =>
      Object.freeze({
        facilityKind: storage.facilityKind,
        slotCount: storage.slotCount,
        slotCapacityVolume: storage.slotCapacityVolume,
        allowedResourceIds: Object.freeze([...storage.allowedResourceIds]),
        ...(storage.sharedCapacityVolume === undefined
          ? {}
          : { sharedCapacityVolume: storage.sharedCapacityVolume }),
      }),
    ),
  );
  const initialStorage: readonly InitialStorageStock[] = Object.freeze(
    definition.initialStorage.map((stock) =>
      Object.freeze({
        facilityId: stock.facilityId,
        slotId: stock.slotId,
        resourceId: stock.resourceId,
        quantity: stock.quantity,
      }),
    ),
  );
  for (const span of [definition.daylight, ...definition.laborCatalog.map((j) => j.shift)]) {
    if (span && [span.start, span.end].some((v) => !Number.isInteger(v) || v < 0 || v >= 1440))
      throw new RangeError('Invalid schedule minute');
  }
  const laborCatalog: readonly LaborDefinition[] = copyLaborCatalog(definition.laborCatalog);
  const initialLaborEligibility: readonly LaborEligibilityRecord[] = Object.freeze(
    definition.initialLaborEligibility.map((record) =>
      Object.freeze({ residentId: record.residentId, eligible: record.eligible }),
    ),
  );
  const gatheringCatalog = copyGatheringCatalog(definition);
  const initialSources = copyInitialSources(definition);
  const constructionCatalog = copyConstructionCatalog(definition);
  const productionCatalog = copyProductionCatalog(definition);
  const foodCatalog = copyFoodCatalog(definition);
  const initialFood = copyInitialFood(definition);
  const initialOutputBuffer = copyInitialOutput(definition);
  const cropCatalog = copyCropCatalog(definition);
  const treeCatalog = copyTreeCatalog(definition);

  if (!Number.isSafeInteger(definition.mealQuantity) || definition.mealQuantity < 0) {
    throw new RangeError('Meal quantity must be a non-negative safe integer.');
  }

  if (!Number.isSafeInteger(definition.initialDay) || definition.initialDay < 1) {
    throw new RangeError('Initial day must be a positive safe integer.');
  }

  if (
    !Number.isSafeInteger(definition.initialMinuteOfDay) ||
    definition.initialMinuteOfDay < 0 ||
    definition.initialMinuteOfDay >= definition.ticksPerDay
  ) {
    throw new RangeError('Initial minute must lie inside the stage day.');
  }

  for (const minutes of [definition.fieldTillGameMinutes, definition.fieldSowGameMinutes]) {
    if (minutes !== undefined && (!Number.isSafeInteger(minutes) || minutes < 0)) {
      throw new RangeError('Field work minutes must be a non-negative safe integer.');
    }
  }

  for (const minute of [
    definition.workStartMinute,
    definition.workEndMinute,
    definition.sleepStartMinute,
    definition.sleepEndMinute,
  ]) {
    if (!Number.isSafeInteger(minute) || minute < 0 || minute >= definition.ticksPerDay) {
      throw new RangeError('Schedule minutes must lie inside the stage day.');
    }
  }

  validateHousingCatalog(definition.housingCatalog, definition.housingSeed);
  validatePopulationSettings(definition);

  return {
    stageId: definition.stageId,
    realSecondsPerDay: definition.realSecondsPerDay,
    ticksPerDay: definition.ticksPerDay,
    speeds: Object.freeze(speeds),
    ...(definition.defaultSpeed === undefined ? {} : { defaultSpeed: definition.defaultSpeed }),
    ...(definition.displayReferences === undefined
      ? {}
      : {
          displayReferences: Object.freeze(
            Object.fromEntries(
              Object.entries(definition.displayReferences).map(([id, refs]) => [
                id,
                Object.freeze({ ...refs }),
              ]),
            ),
          ),
        }),
    world,
    facilityCatalog,
    initialFacilities,
    roadSpeedMultiplier: definition.roadSpeedMultiplier,
    gameMinutesPerCell: definition.gameMinutesPerCell,
    cityId: definition.cityId,
    resourceCatalog,
    storageCatalog,
    initialStorage,
    laborCatalog,
    initialLaborEligibility,
    gatheringCatalog,
    initialSources,
    constructionCatalog,
    productionCatalog,
    foodCatalog,
    mealQuantity: definition.mealQuantity,
    initialFood,
    initialOutputBuffer,
    initialDay: definition.initialDay,
    initialMinuteOfDay: definition.initialMinuteOfDay,
    ...(definition.daylight && { daylight: Object.freeze({ ...definition.daylight }) }),
    workStartMinute: definition.workStartMinute,
    workEndMinute: definition.workEndMinute,
    sleepStartMinute: definition.sleepStartMinute,
    sleepEndMinute: definition.sleepEndMinute,
    ...(definition.sleepPlaybackRate === undefined
      ? {}
      : { sleepPlaybackRate: definition.sleepPlaybackRate }),
    housingCatalog: Object.freeze(
      definition.housingCatalog.map((item) =>
        Object.freeze({
          facilityKind: item.facilityKind,
          residentCapacity: item.residentCapacity,
        }),
      ),
    ),
    housingSeed: definition.housingSeed,
    adultAtMinute: definition.adultAtMinute,
    elderlyAtMinute: definition.elderlyAtMinute,
    populationSeed: definition.populationSeed,
    birthChancePerDay: definition.birthChancePerDay,
    agingDeathChancePerDay: definition.agingDeathChancePerDay,
    maxBirthsPerJudgment: definition.maxBirthsPerJudgment,
    cropCatalog,
    ...(definition.fieldTillGameMinutes === undefined
      ? {}
      : { fieldTillGameMinutes: definition.fieldTillGameMinutes }),
    ...(definition.fieldSowGameMinutes === undefined
      ? {}
      : { fieldSowGameMinutes: definition.fieldSowGameMinutes }),
    treeCatalog,
    ...(definition.lifeSeed === undefined ? {} : { lifeSeed: definition.lifeSeed }),
    ...(definition.lifeEarlyReturnPermille === undefined
      ? {}
      : { lifeEarlyReturnPermille: definition.lifeEarlyReturnPermille }),
    ...(definition.lifeWanderRadius === undefined
      ? {}
      : { lifeWanderRadius: definition.lifeWanderRadius }),
    ...(definition.lifeWanderWaitMinutes === undefined
      ? {}
      : { lifeWanderWaitMinutes: definition.lifeWanderWaitMinutes }),
    ...(definition.lifeFoodResearchMinutes === undefined
      ? {}
      : { lifeFoodResearchMinutes: definition.lifeFoodResearchMinutes }),
    ...(definition.campaign === undefined
      ? {}
      : { campaign: copyCampaignDefinition(definition.campaign) }),
    ...(definition.happiness === undefined
      ? {}
      : { happiness: copyHappinessSettings(definition.happiness) }),
    residents: Object.freeze(
      definition.residents.map((resident) =>
        Object.freeze({
          id: resident.id,
          x: resident.x,
          y: resident.y,
          ...(resident.sex === undefined ? {} : { sex: resident.sex }),
          ...(resident.bornAtMinute === undefined ? {} : { bornAtMinute: resident.bornAtMinute }),
        }),
      ),
    ),
  };
}

export function createPlay(definition: StageDefinition, options: { playId: string }): GameState {
  if (options.playId.trim() === '') {
    throw new RangeError('playId is required.');
  }

  if (definition.stageId.trim() === '') {
    throw new RangeError('stageId is required.');
  }

  const speeds = [...definition.speeds];

  if (
    speeds.length === 0 ||
    speeds.some((speed) => !Number.isFinite(speed) || speed <= 0) ||
    new Set(speeds).size !== speeds.length
  ) {
    throw new RangeError('Stage speeds must be unique positive finite numbers.');
  }

  if (!speeds.includes(1)) {
    throw new RangeError('Stage speeds must include 1.');
  }

  unitsPerTick(definition.realSecondsPerDay, definition.ticksPerDay);

  if (!speeds.includes(definition.defaultSpeed ?? 1))
    throw new RangeError('Default speed must be in stage speeds.');
  const stage = copyStage(definition, speeds);
  const initial = createInitialWorld(stage);
  assertExactStepDurations(stage);
  const labor = createInitialLabor(stage, initial.construction.facilities);

  let state: GameState = {
    ...(definition.workplaceEntry ? { workplaceVisits: [] } : {}),
    playId: options.playId,
    stageId: definition.stageId,
    stage,
    world: initial.world,
    construction: initial.construction,
    residents: createResidents(stage, initial.world),
    economy: createEconomy(stage, initial.construction.facilities),
    labor,
    logistics: createLogistics(stage),
    constructionProgress: emptyConstructionProgress(),
    production: {
      ...emptyProductionProgress(),
      outputBuffer: stage.initialOutputBuffer.map((stock) => ({ ...stock })),
    },
    agriculture: emptyAgricultureState(),
    forestry: emptyForestryState(),
    food: createFoodState(
      stage,
      stage.residents.map((resident) => resident.id),
      stage.initialDay,
      stage.initialMinuteOfDay,
    ),
    nextResidentSerial: 1,
    life: { residents: [] },
    time: {
      day: stage.initialDay,
      minuteOfDay: stage.initialMinuteOfDay,
      paused: false,
      speed: stage.defaultSpeed ?? 1,
      accumulatorUnits: 0n,
      accumulatorFraction: 0,
    },
  };

  for (const stock of stage.initialStorage) {
    const stored = storeResource(state, stock);

    if (!stored.ok) {
      throw new RangeError(
        `Initial storage for ${stock.facilityId} was rejected (${stored.reason}).`,
      );
    }

    state = stored.state;
  }

  state = assignHomes(state);
  state = { ...state, life: initialLife(state.residents), health: createHealthState(state) };
  if (stage.campaign !== undefined) {
    state = settleCampaign({ ...state, campaign: emptyCampaignAttempt() });
  }
  return state;
}
