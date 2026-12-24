import { defineConfig } from 'vitest/config';

export default defineConfig({
  // ui/src/util.ts reads this; the UI's Vite config sets it for the app.
  define: { __APP_VERSION__: JSON.stringify('test') },
  test: {
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    testTimeout: 60 * 1000 * 3, // 3 mins
    // moss-search.test.ts imports the UI's Moss code. These packages import their own
    // files without an extension, which only a bundler resolves.
    server: {
      deps: { inline: [/@holochain-open-dev\/(stores|utils|profiles|elements)/] },
    },
  },
});
