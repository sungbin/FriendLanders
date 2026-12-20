import type { WorkRole } from './models/resident-assets';
import { professions } from '../../../../packages/game-content/src/professions';
export const productionArt = { sawmill: { animation: 'sawmill-work', heldProp: 'plank' } } as const;
export const outfits: Readonly<Record<string, WorkRole>> = {
  fisher: 'fisher',
  builder: 'builder',
  lumberjack: 'lumberjack',
  sawyer: 'sawmill',
  miner: 'quarry-worker',
  farmer: 'farmer',
  forester: 'forester',
  'camp-worker': 'lumberjack',
  'mill-worker': 'sawmill',
};
export const legacyRoles = new Map(professions.map((d) => [d.facilityKind, outfits[d.id]]));

export const taskArt = {
  stone: { animation: 'mine-rock', heldProp: 'pickaxe' },
  timber: { animation: 'chop-tree', heldProp: 'axe' },
  sow: { animation: 'sow-seeds', heldProp: 'seed-bag' },
  harvest: { animation: 'harvest-with-sickle', heldProp: 'sickle' },
  build: { animation: 'hammer', heldProp: 'hammer' },
} as const;
