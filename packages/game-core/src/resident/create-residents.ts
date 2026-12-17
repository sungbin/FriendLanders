import type { StageDefinition } from '../time/types';
import type { WorldState } from '../world/types';
import { idleResident } from './move';
import type { Resident } from './types';

export function createResidents(stage: StageDefinition, world: WorldState): readonly Resident[] {
  const seen = new Set<string>();
  const residents: Resident[] = [];

  for (const definition of stage.residents) {
    if (definition.id.trim() === '') {
      throw new RangeError('Resident id is required.');
    }

    if (seen.has(definition.id)) {
      throw new RangeError('Resident ids must be unique.');
    }

    seen.add(definition.id);

    const inside =
      Number.isInteger(definition.x) &&
      Number.isInteger(definition.y) &&
      definition.x >= 0 &&
      definition.y >= 0 &&
      definition.x < world.width &&
      definition.y < world.height;

    if (!inside) {
      throw new RangeError('Resident start must be an in-bounds cell.');
    }

    const terrain = world.terrain[definition.y * world.width + definition.x];

    if (terrain === undefined || !terrain.walkable) {
      throw new RangeError('Resident start must be walkable.');
    }

    const sex = definition.sex ?? 'female';

    if (sex !== 'male' && sex !== 'female') {
      throw new RangeError('Resident sex must be male or female.');
    }

    const bornAtMinute = definition.bornAtMinute ?? 0;

    if (!Number.isSafeInteger(bornAtMinute)) {
      throw new RangeError('Resident birth minute must be a safe integer.');
    }

    residents.push(
      idleResident(definition.id, definition.x, definition.y, null, sex, bornAtMinute),
    );
  }

  return residents;
}
