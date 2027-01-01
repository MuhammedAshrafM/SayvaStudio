import { registerHooks } from 'node:module';

/**
 * Lets a child process run this package's TypeScript directly: Node strips the
 * types, and this maps the `.js` in an import to the `.ts` that is on disk.
 * Tests only — it is how two real processes run the code under test.
 */
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && specifier.endsWith('.js')) {
      try {
        return next(specifier.replace(/\.js$/, '.ts'), context);
      } catch {
        // A real JavaScript file, then.
      }
    }
    return next(specifier, context);
  },
});
