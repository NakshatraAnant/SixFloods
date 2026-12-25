import { defineConfig } from '@playwright/test';

/** Browser tests run against the production build, on their own port and with their own storage. */
const port = Number(process.env.TEST_PORT ?? 4650);
const storage = process.env.TEST_STORAGE ?? '.cache/browser-tests';

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  workers: 3,
  timeout: 100_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1280, height: 860 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build && node apps/server/dist/main.js',
    url: `http://localhost:${port}/api/health`,
    env: { PORT: String(port), STORAGE_DIR: storage, ENV_FILE: `${storage}/.env` },
    reuseExistingServer: process.env.FRESH_SERVER !== '1',
    timeout: 90_000,
  },
});
