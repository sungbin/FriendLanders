import type { WorldDefinition } from 'game-core';

export function flatWorld(
  width: number,
  height: number,
  naturalElements: WorldDefinition['naturalElements'],
): WorldDefinition {
  return {
    width,
    height,
    cellSize: 1,
    terrain: Array.from({ length: width * height }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements,
  };
}
