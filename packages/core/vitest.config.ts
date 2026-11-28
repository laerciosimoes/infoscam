import { defineConfig } from 'vitest/config';

export default defineConfig({
  // silent: false so the case-set metrics (test/casos.test.ts) are printed on every run.
  test: { include: ['test/**/*.test.ts'], silent: false },
});
