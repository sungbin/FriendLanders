import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import eslintConfigPrettier from 'eslint-config-prettier';

export default defineConfig([
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/build/**'],
  },

  {
    files: ['**/*.config.{js,mjs,cjs,ts}', 'tools/specification/**/*.mjs'],
    languageOptions: {
      globals: globals.node,
    },
    extends: [js.configs.recommended],
  },

  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': 'error',
      'no-debugger': 'error',
      eqeqeq: ['error', 'always'],
    },
  },

  {
    files: ['apps/web-game/src/**/*.{js,ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
  },

  {
    files: ['**/*.config.{js,mjs,cjs,ts}'],
    languageOptions: {
      globals: globals.node,
    },
  },

  eslintConfigPrettier,
]);
