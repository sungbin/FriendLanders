import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'game-core': fileURLToPath(new URL('./packages/game-core/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    globals: false,

    include: ['apps/**/*.test.ts', 'packages/**/*.test.ts', 'tests/**/*.test.ts'],

    clearMocks: true,
    restoreMocks: true,

    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json'],
      reportsDirectory: './coverage',

      include: ['apps/web-game/src/logic/**/*.ts', 'packages/*/src/**/*.ts'],

      exclude: ['**/*.test.ts', '**/*.d.ts'],
    },
  },
});
