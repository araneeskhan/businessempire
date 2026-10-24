import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'android/**', '.expo/**', '.claude/**', 'assets/**'] },
  {
    files: ['App.tsx', 'index.ts', 'app.config.ts', 'src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, ...globals.jest, __DEV__: 'readonly' },
    },
    plugins: { 'react-hooks': hooks, '@typescript-eslint': tseslint.plugin },
    rules: {
      ...js.configs.recommended.rules,
      // TypeScript checks references; unused declarations are not runtime defects.
      'no-undef': 'off', 'no-unused-vars': 'off', 'no-redeclare': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  { files: ['src/**/*.test.{ts,tsx}'], rules: { 'react-hooks/exhaustive-deps': 'off' } },
];
