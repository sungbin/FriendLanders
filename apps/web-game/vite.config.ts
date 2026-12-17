import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vite';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      'game-core': fileURLToPath(new URL('../../packages/game-core/src/index.ts', import.meta.url)),
    },
  },
  server: {
    fs: {
      allow: [fileURLToPath(new URL('.', import.meta.url)), repoRoot],
    },
  },
});
