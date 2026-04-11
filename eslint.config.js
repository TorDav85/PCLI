import js from '@eslint/js';
import ts from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import svelte from 'eslint-plugin-svelte';
import svelteParser from 'svelte-eslint-parser';
import globals from 'globals';

/** @type {import("eslint").Linter.Config[]} */
export default [
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tsParser,
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { extraFileExtensions: ['.svelte'] },
    },
    plugins: { '@typescript-eslint': ts },
    rules: {
      ...ts.configs.recommended.rules,
      'no-undef': 'off', // TypeScript handles this
      'no-unused-vars': 'off', // TypeScript handles this
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'warn',
    },
  },
  {
    files: ['**/*.svelte'],
    languageOptions: {
      parser: svelteParser,
      globals: { ...globals.browser },
      parserOptions: { parser: tsParser },
    },
    plugins: { svelte },
    rules: {
      ...svelte.configs.recommended.rules,
      'no-undef': 'off', // TypeScript handles this in Svelte scripts
      'no-unused-vars': 'off',
      'no-console': 'warn',
      'no-useless-assignment': 'off', // false positives with Svelte 5 $bindable() runes
    },
  },
  {
    ignores: ['dist/**', 'node_modules/**', 'src-tauri/**', '*.cjs', 'scripts/**'],
  },
];
