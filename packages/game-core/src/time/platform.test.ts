import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { advance } from './advance';
import { createPlay } from './create-play';
import { MVP_STAGE } from './stage';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      return sourceFiles(path);
    }

    if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
      return [path];
    }

    return [];
  });
}

describe('platform independence (NFR-MAINT-001, TC-005, SIM-V07)', () => {
  it('keeps game-core source free of Babylon.js and browser APIs', () => {
    const sourceRoot = fileURLToPath(new URL('..', import.meta.url));
    const forbidden =
      /@babylonjs|\b(document|window|performance|localStorage|indexedDB|HTMLElement)\b/;

    for (const path of sourceFiles(sourceRoot)) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(forbidden);
    }
  });

  it('advances time without a renderer or DOM', () => {
    const result = advance(createPlay(MVP_STAGE, { playId: 'play-1' }), 1_000);

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.state.time.minuteOfDay).toBe(24);
    }
  });
});
