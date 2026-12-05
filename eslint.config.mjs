import js from '@eslint/js'
import nextVitals from 'eslint-config-next/core-web-vitals'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/.next/**',
    '**/out/**',
    '**/coverage/**',
    '**/playwright-report/**',
    '**/test-results/**',
    '**/next-env.d.ts',
    'apps/web/public/sw.js',
    'packages/db-types/src/database.ts',
    'supabase/.temp/**',
    '.claude/**',
  ]),

  js.configs.recommended,

  // Next.js, React, hooks and jsx-a11y rules for the app.
  ...nextVitals.map((config) => ({ ...config, files: ['apps/web/**/*.{js,jsx,ts,tsx,mjs}'] })),
  {
    files: ['apps/web/**/*.{js,jsx,ts,tsx,mjs}'],
    settings: { next: { rootDir: 'apps/web/' } },
  },

  // Strict, type-aware TypeScript everywhere.
  {
    files: ['**/*.{ts,tsx,mts}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },

  // Module augmentation (next-intl AppConfig, NodeJS.ProcessEnv) requires `interface`.
  {
    files: ['**/*.d.ts'],
    rules: { '@typescript-eslint/consistent-type-definitions': 'off' },
  },

  {
    rules: {
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },

  // Node scripts and config files.
  {
    files: ['**/*.{mjs,cjs}', 'scripts/**', 'apps/web/scripts/**'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },
])
