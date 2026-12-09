import { defineConfig } from '@playwright/test';
const port = process.env.E2E_PORT || '5178';
const mockedPatterns = [
  '**/*.ui.spec.ts',
  '**/demand.spec.ts',
  '**/student.spec.ts',
  '**/ux.spec.ts',
  '**/internship-uiux-dev07.spec.ts',
  '**/internship.unit.spec.ts',
];
export default defineConfig({
  testDir: './tests', testIgnore: '**/advisory.ui.spec.ts', fullyParallel: false, workers: 2, retries: 0, timeout: 45000, expect: { timeout: 15000 },
  // Each backend harness retains its failures/screenshots when the following harness starts.
  outputDir: 'test-results/' + (process.env.E2E_REPORT_FILE || 'default').split(/[\\/]/).pop()!.replace(/\.xml$/, ''),
  reporter: [['list'], ['junit', { outputFile: process.env.E2E_REPORT_FILE || 'test-results/e2e.xml' }]],
  use: { baseURL: `http://127.0.0.1:${port}`, headless: true, trace: 'off', screenshot: 'only-on-failure' },
  projects: [
    {
      name: 'mocked-ui',
      testMatch: mockedPatterns,
      fullyParallel: true,
    },
    {
      name: 'live-backend',
      testIgnore: ['**/advisory.ui.spec.ts', ...mockedPatterns],
      fullyParallel: false,
    },
  ],
  webServer: { command: `npm run dev -- --port ${port} --strictPort`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false, timeout: 30000 }
});
