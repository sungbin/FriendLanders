import type { StageDefinition } from '../time/types';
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

      seen.add(key);
      return Object.freeze({
        facilityKind: definition.facilityKind,
        resourceId: definition.resourceId,
        naturalKind: definition.naturalKind,
      });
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

      seen.add(source.id);
      const copied: GatherSource = {
        id: source.id,
        x: source.x,
        y: source.y,
        kind: source.kind,
        resourceId: source.resourceId,
        quantity: source.quantity,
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
    }),
  );
}

export function createLogistics(stage: StageDefinition): LogisticsState {
  return {
    sources: copySources(stage),
    carries: [],
    activities: [],
  };
}
