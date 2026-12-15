import type { FacilityDefinition, InitialFacilityPlacement } from '../construction/types';
import { createEconomy } from '../economy/create-economy';
import { storeResource } from '../economy/commands';
import type {
  InitialStorageStock,
  ResourceDefinition,
  StorageFacilityDefinition,
} from '../economy/types';
import { createResidents } from '../resident/create-residents';
import { assertExactStepDurations } from '../resident/duration';
import { createInitialWorld } from '../world/create-world';
import type { WorldDefinition } from '../world/types';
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
    definition.facilityCatalog.map((facility) => ({ ...facility })),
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

  return {
    stageId: definition.stageId,
    realSecondsPerDay: definition.realSecondsPerDay,
    ticksPerDay: definition.ticksPerDay,
    speeds: Object.freeze(speeds),
    world,
    facilityCatalog,
    initialFacilities,
    roadSpeedMultiplier: definition.roadSpeedMultiplier,
    gameMinutesPerCell: definition.gameMinutesPerCell,
    cityId: definition.cityId,
    resourceCatalog,
    storageCatalog,
    initialStorage,
    residents: Object.freeze(
      definition.residents.map((resident) => ({
        id: resident.id,
        x: resident.x,
        y: resident.y,
      })),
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

  const stage = copyStage(definition, speeds);
  const initial = createInitialWorld(stage);
  assertExactStepDurations(stage);

  let state: GameState = {
    playId: options.playId,
    stageId: definition.stageId,
    stage,
    world: initial.world,
    construction: initial.construction,
    residents: createResidents(stage, initial.world),
    economy: createEconomy(stage, initial.construction.facilities),
    time: {
      day: 1,
      minuteOfDay: 0,
      paused: false,
      speed: 1,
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

  return state;
}
