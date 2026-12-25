import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const port = process.env.E2E_PORT || '5178';
const productionBundle = process.env.PUBLIC_QA_PREVIEW === 'true';

export default defineConfig({
  ...base,
  timeout: 90000,
  testDir: './qa/public-content',
  use: { ...base.use, browserName: 'chromium' },
  webServer: productionBundle ? {
    command: `npm exec --no -- vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 30000,
    env: { API_PROXY_TARGET: process.env.API_PROXY_TARGET || 'http://127.0.0.1:9' },
  } : base.webServer,
});
