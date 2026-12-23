import {defineConfig} from '@playwright/test';
import base from './playwright.config';

// ExploratoryFreelanceIT seeds the accounts and paginated drafts for this suite.
export default defineConfig({...base, testIgnore: [], testMatch: '**/qa-exploratory.spec.ts'});
