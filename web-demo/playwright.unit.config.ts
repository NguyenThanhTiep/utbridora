import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './tests/unit', outputDir: './test-results/playwright-unit', workers: 1, reporter: 'list' });
