import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [
  js.configs.recommended,
  ...ts.configs.recommended,
  { rules: { 'no-irregular-whitespace': ['error', { skipJSXText: true }], 'no-empty': ['error', { allowEmptyCatch: true }] } }
];
