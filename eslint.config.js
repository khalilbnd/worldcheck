// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const noDynamicCode = {
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-script-url': 'error',
};

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**', '**/.turbo/**'] },
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      ...noDynamicCode,
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // Library packages stay portable: no Node built-ins, no host globals beyond core's src/host.ts.
    files: ['packages/*/src/**/*.ts'],
    // Node-only entry points, published under a `/node` subpath.
    ignores: ['packages/*/src/node.ts', 'packages/cli/src/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['node:*'], message: 'The core must not depend on Node.js APIs.' },
            {
              group: [
                'fs',
                'path',
                'os',
                'crypto',
                'buffer',
                'child_process',
                'http',
                'https',
                'net',
              ],
              message: 'The core must not depend on Node.js APIs.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'process', message: 'Not available outside Node.js.' },
        { name: 'Buffer', message: 'Not available outside Node.js.' },
        { name: 'require', message: 'Use ES module imports.' },
        { name: 'fetch', message: 'The core makes no network calls.' },
      ],
    },
  },
  {
    files: ['**/test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/only-throw-error': 'off',
      '@typescript-eslint/no-unnecessary-type-assertion': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly', URL: 'readonly' },
    },
    rules: noDynamicCode,
  },
);
