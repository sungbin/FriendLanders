import { issueForestryId } from './query';
import type { CommandResult, GameState } from '../time/types';
// Simulate an independent food shipment at the same pickup coordinates for FIFO tests.
export function preparedLoad(state: GameState, treeId: string): CommandResult {
  const tree = state.forestry.trees.find((t) => t.id === treeId)!;
  const issued = issueForestryId(state, 'task');
  const f = issued.state.forestry;
  return {
    ok: true,
    state: {
      ...issued.state,
      forestry: {
        ...f,
        trees: f.trees.map((t) => (t === tree ? { ...t, fruitReadyAt: null } : t)),
        tasks: [
          ...f.tasks,
          {
            id: issued.id,
            x: tree.x,
            y: tree.y,
            residentId: null,
            purpose: 'pick',
            phase: 'to-site',
            approach: null,
            speciesId: null,
            treeId,
            yieldId: null,
            storageId: null,
            supply: { resourceId: 'food', quantity: 1 },
          },
        ],
      },
    },
  };
}
