import { defineConfig } from '@playwright/test';
const port = process.env.E2E_PORT || '5178';
const cloud=process.env.MEETING_CLOUD_E2E==='true';
export default defineConfig({
  testDir: './tests', testIgnore: ['**/advisory.ui.spec.ts', '**/qa-exploratory.spec.ts'], fullyParallel: false, workers: 1, retries: 0, timeout: 45000, expect: { timeout: 15000 },
  // Each backend harness retains its failures/screenshots when the following harness starts.
  outputDir: 'test-results/' + (process.env.E2E_REPORT_FILE || 'default').split(/[\\/]/).pop()!.replace(/\.xml$/, ''),
  reporter: [['list'], ['junit', { outputFile: process.env.E2E_REPORT_FILE || 'test-results/e2e.xml' }]],
  use: { baseURL: `http://127.0.0.1:${port}`, headless: true, trace: 'off', screenshot: 'only-on-failure' },
  // Fixture routes must never fall through to the business demo on8080.
  // Real backend harnesses explicitly supply their isolated API_PROXY_TARGET.
  webServer: { command: cloud?'node tools/run-cloud-browser.mjs':`npm run dev -- --port ${port} --strictPort`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false, timeout: cloud?90000:30000, env: { API_PROXY_TARGET: process.env.API_PROXY_TARGET || 'http://127.0.0.1:9' } }
});
