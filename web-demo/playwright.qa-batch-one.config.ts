import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testDir: './qa/batch-one',
  use: { ...base.use, browserName: 'chromium' },
});
