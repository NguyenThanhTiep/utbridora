import { defineConfig } from '@playwright/test';

const release = process.env.R2_RELEASE_DIST || 'dist/r2-release';
const fixtures = process.env.R2_FIXTURE_DIST || 'dist/r2-fixtures';
const receipts = process.env.R2_REPORT_DIR || 'test-results/screening-r2';

export default defineConfig({
  testDir: './tests',
  projects: [
    { name: 'screening-desktop', testMatch: 'screening-desktop.ui.spec.ts' },
    { name: 'screening-existing', testMatch: ['screening.ui.spec.ts', 'screening-rounds.ui.spec.ts', 'screening-enrollment.ui.spec.ts', 'screening-decision.ui.spec.ts', 'screening-chat-identity.ui.spec.ts'] },
    { name: 'screening-ai', testMatch: ['screening-ai.ui.spec.ts', 'screening-round-workbench.ui.spec.ts'] },
    { name: 'reference-unit', testMatch: ['**/unit/reference-display.spec.ts', '**/unit/reference-names.unit.spec.ts', '**/unit/screening-ai*.spec.ts'] },
    { name: 'screening-dialog-dependencies', testMatch: 'screening-dialog-dependencies.ui.spec.ts' },
  ],
  workers: 1,
  retries: 0,
  timeout: 40_000,
  expect: { timeout: 9_000 },
  reporter: [['line'], ['junit', { outputFile: `${receipts}/UI_JUNIT.xml` }]],
  outputDir: `${receipts}/artifacts`,
  use: { baseURL: 'http://127.0.0.1:5254', headless: true, viewport: { width: 1440, height: 1000 }, screenshot: 'only-on-failure' },
  webServer: [
    { command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5253 --strictPort --outDir ${JSON.stringify(release)}`, url: 'http://127.0.0.1:5253', reuseExistingServer: false, env: { API_PROXY_TARGET: 'http://127.0.0.1:9' } },
    { command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5254 --strictPort --outDir ${JSON.stringify(fixtures)}`, url: 'http://127.0.0.1:5254', reuseExistingServer: false, env: { API_PROXY_TARGET: 'http://127.0.0.1:9' } },
  ],
});
