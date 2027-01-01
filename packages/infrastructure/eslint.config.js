import base from '@sayva/eslint-config/base';
import boundaries from '@sayva/eslint-config/boundaries';

export default [
  ...base,
  ...boundaries,
  {
    // Run by Node itself, as the second process in the ownership tests.
    files: ['test-support/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly', setInterval: 'readonly' },
    },
  },
];
