import type { TreeInstance, TreeDefinition } from './types';
import type { GameState } from '../time/types';

// fruitReadyAt tracks the oldest unconsumed unit. A full tree cannot bank extra growth.
export function fruitCount(tree: TreeInstance, species: TreeDefinition | undefined, now: number) {
  if (
    !species?.fruitResourceId ||
    tree.phase !== 'mature' ||
    tree.fruitReadyAt === null ||
    now < tree.fruitReadyAt
  )
    return 0;
  return Math.min(
    species.fruitQuantity,
    1 + Math.floor((now - tree.fruitReadyAt) / species.fruitRegenGameMinutes),
  );
}

export function eatFruit(
  state: GameState,
  id: string,
  resource: string,
  quantity: number,
  now: number,
): GameState | null {
  const tree = state.forestry.trees.find((t) => t.id === id);
  const species = state.stage.treeCatalog.find((s) => s.speciesId === tree?.speciesId);
  if (!tree || tree.fruitReadyAt === null || species?.fruitResourceId !== resource) return null;
  const count = fruitCount(tree, species, now);
  if (count < quantity) return null;
  const oldest =
    count === species.fruitQuantity
      ? now - (count - 1) * species.fruitRegenGameMinutes
      : tree.fruitReadyAt;
  const fruitReadyAt = oldest + quantity * species.fruitRegenGameMinutes;
  return {
    ...state,
    forestry: {
      ...state.forestry,
      trees: state.forestry.trees.map((t) => (t === tree ? { ...tree, fruitReadyAt } : t)),
    },
  };
}
