import { noteProductionHaul } from '../production/progress';
import { releaseHaul } from '../work/transport';
import { clearQueuedPath } from '../resident/commands';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import { freeToAssign, holdsWork, isCarrying } from '../life/query';
import { mirrorHaulOccupant } from './inbound-queue';
import type {
  GatheringDefinition,
  GatherSource,
  InitialGatherSource,
  LogisticsState,
} from './types';

function requireText(value: string, label: string): void {
  if (value.trim() === '') {
    throw new RangeError(`${label} is required.`);
  }
}

function copyDefinitions(stage: StageDefinition): readonly GatheringDefinition[] {
  const resources = new Set(stage.resourceCatalog.map((resource) => resource.id));
  const seen = new Set<string>();

  return Object.freeze(
    stage.gatheringCatalog.map((definition) => {
      requireText(definition.facilityKind, 'Gathering facility kind');
      requireText(definition.resourceId, 'Gathering resource id');
      requireText(definition.naturalKind, 'Gathering natural kind');

      if (!resources.has(definition.resourceId)) {
        throw new RangeError('Gathering definitions must refer to defined resources.');
      }

      const key = `${definition.facilityKind}\0${definition.resourceId}\0${definition.naturalKind}`;

      if (seen.has(key)) {
        throw new RangeError('Gathering definitions must be unique.');
      }

      if (
        definition.durationTicks !== undefined &&
        (!Number.isSafeInteger(definition.durationTicks) || definition.durationTicks < 1)
      )
        throw new RangeError('Gathering duration must be a positive tick count');
      if (definition.connectedTerrain !== undefined)
        requireText(definition.connectedTerrain, 'Connected terrain');
      if (
        definition.deliverToWorkplace &&
        !stage.facilityCatalog.some(
          (f) =>
            f.kind === definition.facilityKind &&
            f.outputStore?.resourceId === definition.resourceId,
        )
      )
        throw new RangeError('Gathering requires matching workplace output storage');
      seen.add(key);
      return Object.freeze({ ...definition });
    }),
  );
}

function copySources(stage: StageDefinition): readonly GatherSource[] {
  const resources = new Set(stage.resourceCatalog.map((resource) => resource.id));
  const seen = new Set<string>();

  return Object.freeze(
    stage.initialSources.map((source) => {
      requireText(source.id, 'Gather source id');
      requireText(source.kind, 'Gather source kind');
      requireText(source.resourceId, 'Gather source resource id');

      if (seen.has(source.id)) {
        throw new RangeError('Gather source ids must be unique.');
      }

      if (!resources.has(source.resourceId)) {
        throw new RangeError('Gather sources must refer to defined resources.');
      }

      if (
        !Number.isSafeInteger(source.x) ||
        !Number.isSafeInteger(source.y) ||
        !Number.isSafeInteger(source.quantity) ||
        source.quantity < 0
      ) {
        throw new RangeError('Gather source coordinates and quantity must be safe integers.');
      }

      if (
        source.unitsPerStone !== undefined &&
        (!Number.isSafeInteger(source.unitsPerStone) ||
          source.unitsPerStone < 1 ||
          source.kind !== 'rock')
      )
        throw new RangeError('Only rock sources support a positive unitsPerStone.');
      seen.add(source.id);
      const copied: GatherSource = {
        id: source.id,
        x: source.x,
        y: source.y,
        kind: source.kind,
        resourceId: source.resourceId,
        quantity: source.quantity,
        ...(source.unitsPerStone === undefined ? {} : { unitsPerStone: source.unitsPerStone }),
      };
      return Object.freeze(copied);
    }),
  );
}

export function copyGatheringCatalog(stage: StageDefinition): readonly GatheringDefinition[] {
  return copyDefinitions(stage);
}

export function copyInitialSources(stage: StageDefinition): readonly InitialGatherSource[] {
  return copySources(stage).map((source) =>
    Object.freeze({
      id: source.id,
      x: source.x,
      y: source.y,
      kind: source.kind,
      resourceId: source.resourceId,
      quantity: source.quantity,
      ...(source.unitsPerStone === undefined ? {} : { unitsPerStone: source.unitsPerStone }),
    }),
  );
}

export function createLogistics(stage: StageDefinition): LogisticsState {
  return {
    sources: copySources(stage),
    carries: [],
    activities: [],
    hauls: [],
    recoveryHauls: [],
    nextHaulSerial: 1,
  };
}

/** Moves one haul to another resident. The haul id and its inbound hold stay. */
export function reassignHaulWorker(
  state: GameState,
  haulTaskId: string,
  residentId: string,
): CommandResult {
  const activity = state.logistics.activities.find((item) => item.id === haulTaskId);
  const resident = state.residents.find((item) => item.id === residentId);

  const output = state.production.tasks.find(
    (t) => t.id === haulTaskId && t.direction === 'output' && t.phase === 'to-storage',
  );
  if (!activity && output && resident && output.residentId) {
    const old = output.residentId;
    const carry = state.production.carries.find(
      (c) => c.residentId === old && c.facilityId === output.facilityId && c.direction === 'output',
    );
    if (!carry) return { ok: false, state, reason: 'unknown-haul' };
    if (old === residentId) return { ok: true, state };
    if (
      holdsWork(state, residentId) ||
      isCarrying(state, residentId) ||
      !freeToAssign(state, resident) ||
      state.production.tasks.some((t) => t.residentId === residentId) ||
      !state.labor.eligibility.some((r) => r.residentId === residentId && r.eligible)
    )
      return { ok: false, state, reason: 'resident-unavailable' };
    const released = releaseHaul(clearQueuedPath(state, old), old, 'wu-13');
    const moved = {
      ...released,
      production: {
        ...released.production,
        tasks: released.production.tasks.map((t) => (t === output ? { ...t, residentId } : t)),
        carries: released.production.carries.map((c) => (c === carry ? { ...c, residentId } : c)),
      },
    };
    return {
      ok: true,
      state: noteProductionHaul(mirrorHaulOccupant(moved, haulTaskId, residentId), residentId),
    };
  }
  if (activity === undefined || resident === undefined) {
    return { ok: false, state, reason: 'unknown-haul' };
  }

  if (activity.residentId === residentId) {
    return { ok: true, state };
  }

  const other = state.logistics.activities.find((item) => item.residentId === residentId);
  const busy =
    !freeToAssign(state, resident) ||
    state.logistics.carries.some((carry) => carry.residentId === residentId) ||
    (other !== undefined && other.phase !== 'awaiting-capacity');

  if (busy) {
    return { ok: false, state, reason: 'resident-unavailable' };
  }

  if (other !== undefined) {
    const swapped: GameState = {
      ...state,
      logistics: {
        ...state.logistics,
        activities: state.logistics.activities.map((item) => {
          if (item.id === haulTaskId) {
            return { ...item, residentId };
          }

          if (item.id === other.id) {
            return { ...item, residentId: activity.residentId };
          }

          return item;
        }),
      },
    };

    return {
      ok: true,
      state: mirrorHaulOccupant(
        mirrorHaulOccupant(swapped, haulTaskId, residentId),
        other.id,
        activity.residentId,
      ),
    };
  }

  const moved: GameState = {
    ...state,
    logistics: {
      ...state.logistics,
      carries: state.logistics.carries.map((carry) =>
        carry.residentId === activity.residentId ? { ...carry, residentId } : carry,
      ),
      activities: state.logistics.activities.map((item) =>
        item.id === haulTaskId ? { ...item, residentId } : item,
      ),
    },
  };

  return { ok: true, state: mirrorHaulOccupant(moved, haulTaskId, residentId) };
}
