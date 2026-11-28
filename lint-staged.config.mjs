/** Pre-commit: format and lint only the staged files. Typecheck, tests and build run in CI. */
export default {
  '*.{ts,tsx,mts,mjs,cjs,js}': [
    'eslint --max-warnings=0 --no-warn-ignored --fix',
    'prettier --write',
  ],
  '*.{json,jsonc,md,css,yml,yaml}': ['prettier --write'],
}
