import { defineConfig } from 'vitest/config';
import { base } from '@sayva/vitest-config/base';

export default defineConfig({
  ...base,
  // Every write here is really flushed, and on Windows a helper is started first.
  // That is slow while other suites run too.
  test: { ...base.test, testTimeout: 30_000 },
});
