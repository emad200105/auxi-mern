import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  {
    ignores: [
      '**/dist/**',
      '**/uploads/**',
      'test-results/**',
      'playwright-report/**',
      '.superpowers/**',
      // The old Java app, still in the repo for now.
      'src/**',
      'target/**',
      '.idea/**',
      'mysql-connector-j-8.3.0/**',
      'cve-assessment-results.json',
    ],
  },
  js.configs.recommended,
  {
    languageOptions: {
      sourceType: 'module',
      globals: globals.node,
    },
  },
  {
    files: ['client/**/*.{js,jsx}'],
    ...reactHooks.configs.flat.recommended,
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
];
