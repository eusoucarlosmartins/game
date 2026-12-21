// ESLint v9 flat config
import globals from 'globals';

export default [
  {
    files: ['src/**/*.js', 'tests/**/*.js', 'hub/**/*.js', 'futebol/**/*.js', 'fabrica/**/*.js', 'tampinha/**/*.js', 'taco/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      // Estilo
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-undef': 'error',
      'no-console': 'off',
      'prefer-const': 'warn',
      eqeqeq: ['warn', 'smart'],
      // Permite o estilo arrow fns inline que usamos no jogo
      'arrow-body-style': 'off',
    },
  },
  {
    files: ['tests/**/*.js', 'futebol/tests/**/*.js', 'fabrica/tests/**/*.js', 'tampinha/tests/**/*.js', 'taco/tests/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        describe: 'readonly',
        it: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        vi: 'readonly',
      },
    },
  },
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**'],
  },
];
