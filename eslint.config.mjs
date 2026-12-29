import tseslint from 'typescript-eslint';

export default tseslint.config(
    { ignores: ['dist/', 'node_modules/', 'serverless/', 'coverage/'] },
    ...tseslint.configs.recommended,
    {
        rules: {
            // Mongoose documents are still loosely typed in places. Do not add new `any`s.
            '@typescript-eslint/no-explicit-any': 'warn',
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
            'no-console': ['error', { allow: ['warn', 'error', 'info'] }],
            eqeqeq: 'error',
        },
    },
);
