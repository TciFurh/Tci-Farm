import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [js.configs.recommended, ...ts.configs.recommended, { rules: { 'no-empty': ['error', { allowEmptyCatch: true }] } }];
