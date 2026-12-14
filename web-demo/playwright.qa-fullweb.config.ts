import { defineConfig } from '@playwright/test';

process.env.QA_FULLWEB_LIVE = 'true';

const baseURL = process.env.QA_BASE_URL || 'http://127.0.0.1:8080';

export default defineConfig({
  testDir: './tests/qa-fullweb-v2',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60000,
  expect: { timeout: 15000 },
  outputDir: 'test-results/qa-fullweb-v2',
  reporter: [
    ['list'],
    ['junit', { outputFile: '../target/qa-fullweb-v2/junit-results.xml' }],
    ['json', { outputFile: '../target/qa-fullweb-v2/json-results.json' }],
  ],
  use: {
    baseURL,
    headless: true,
    viewport: { width: 1366, height: 900 },
    trace: 'off',
    screenshot: 'only-on-failure',
  },
});
