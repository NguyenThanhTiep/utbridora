import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import base from './playwright.config';

const port = process.env.E2E_PORT || '5178';
const productionBundle = process.env.PUBLIC_QA_PREVIEW === 'true';
const viteCli = fileURLToPath(new URL('./node_modules/vite/bin/vite.js', import.meta.url));
const viteMode = productionBundle ? 'preview ' : '';

export default defineConfig({
  ...base,
  timeout: 90000,
  testDir: './qa/public-content',
  use: { ...base.use, browserName: 'chromium' },
  webServer: {
    command: `"${process.execPath}" "${viteCli}" ${viteMode}--host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: productionBundle ? 90000 : 30000,
    env: { API_PROXY_TARGET: process.env.API_PROXY_TARGET || 'http://127.0.0.1:9' },
  },
});
