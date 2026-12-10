import { defineConfig } from 'vitest/config';

export default defineConfig({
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
