import { type Mesh, type TransformNode } from '@babylonjs/core';

import { attachResourceToken } from './models/stored-piles';
import type { ModelContext } from './models/parts';

export type HeldGood = {
  key: string;
  resourceId: string;
  parent: TransformNode | null;
  x: number;
  y: number;
  z: number;
  scale: number;
};

type Token = {
  resourceId: string;
  meshes: Mesh[];
};

export function syncHeldGoods(
  ctx: ModelContext,
  goods: readonly HeldGood[],
  tokens: Map<string, Token>,
  release: (mesh: Mesh) => void,
): void {
  const wanted = new Set(goods.filter((good) => good.parent !== null).map((good) => good.key));

  for (const [key, token] of tokens) {
    if (wanted.has(key)) {
      continue;
    }

    releaseToken(token, release);
    tokens.delete(key);
  }

  for (const good of goods) {
    if (good.parent === null) {
      continue;
    }

    const existing = tokens.get(good.key);

    if (existing !== undefined && existing.resourceId === good.resourceId) {
      continue;
    }

    if (existing !== undefined) {
      releaseToken(existing, release);
      tokens.delete(good.key);
    }

    tokens.set(good.key, {
      resourceId: good.resourceId,
      meshes: attachResourceToken(ctx, good.parent, good.key, good.resourceId, good),
    });
  }
}

function releaseToken(token: Token, release: (mesh: Mesh) => void): void {
  for (const mesh of token.meshes) {
    if (mesh.isDisposed()) {
      continue;
    }

    release(mesh);
    mesh.dispose(false, false);
  }
}
