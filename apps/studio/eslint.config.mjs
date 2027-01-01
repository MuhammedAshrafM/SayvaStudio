import react from '@sayva/eslint-config/react';
import boundaries from '@sayva/eslint-config/boundaries';
import designRules from '@sayva/eslint-config/design-rules';

/**
 * Nothing reaches the workspace around its queue — ADR-006 WL-06.
 *
 * The Composition Root hands out use cases that take a turn. A file that could
 * import an adapter, or Node's filesystem, could read or write without one.
 * Tests are exempt, because they build and inspect workspaces.
 */
const STORAGE =
  '(@sayva/infrastructure(/.*)?|(node:)?(fs|fs/promises|child_process|net|module|process))';
const ONLY_THROUGH_THE_SERVICE =
  'ADR-006 WL-06: storage is reached only through the services from the Composition Root, so that every request takes a turn in the queue.';

const storageOnlyThroughTheCompositionRoot = {
  files: ['src/**/*.{ts,tsx}'],
  ignores: ['src/composition-root/**', 'src/**/*.test.{ts,tsx}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [{ regex: `^${STORAGE}$`, message: ONLY_THROUGH_THE_SERVICE }],
      },
    ],
    // `no-restricted-imports` looks at static imports only.
    'no-restricted-syntax': [
      'error',
      {
        selector: `ImportExpression[source.value=/^${STORAGE.replaceAll('/', '\\u002F')}$/]`,
        message: ONLY_THROUGH_THE_SERVICE,
      },
      {
        selector: "MemberExpression[property.name='getBuiltinModule']",
        message: ONLY_THROUGH_THE_SERVICE,
      },
    ],
  },
};

export default [...react, ...boundaries, ...designRules, storageOnlyThroughTheCompositionRoot];
