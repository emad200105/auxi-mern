import { defineConfig } from '@playwright/test';

const address = 'http://127.0.0.1:4100';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // A test that only passes the second time points at a real problem.
  failOnFlakyTests: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: address,
    trace: process.env.CI ? 'on-first-retry' : 'off',
  },
  projects: [
    { name: 'computer', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
  ],
  // `npm run test:e2e` builds the website first; the server then serves it.
  webServer: {
    command: 'node e2e/server.js',
    url: `${address}/api/health`,
    // A server that is already running would have its own settings and database.
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
