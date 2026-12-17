import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    alias: {
      'game-core': fileURLToPath(new URL('../../packages/game-core/src/index.ts', import.meta.url)),
    },
  },
});
