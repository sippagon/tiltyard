import js from '@eslint/js';

/* Browser globals are listed one by one instead of using the full browser set: a name like
   `screen` or `status` that is missing an import would otherwise silently resolve to window. */
const browser = Object.fromEntries(
  [
    'window',
    'document',
    'localStorage',
    'console',
    'performance',
    'matchMedia',
    'requestAnimationFrame',
    'setTimeout',
    'addEventListener',
    'innerWidth',
    'innerHeight',
    'devicePixelRatio',
    'AudioContext',
    'webkitAudioContext',
    'Element',
  ].map((n) => [n, 'readonly']),
);

export default [
  { ignores: ['dist/', 'node_modules/'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: browser },
    rules: {
      'no-import-assign': 'error',
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-sequences': 'off',
    },
  },
  {
    files: ['*.config.js'],
    languageOptions: { sourceType: 'module', globals: { process: 'readonly', Buffer: 'readonly' } },
  },
];
