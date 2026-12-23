import {defineConfig} from '@playwright/test';
import base from './playwright.config';
import sessions from './scripts/core-ui-sessions.json' with {type:'json'};

const sharedSessions=sessions.map(file=>'**/'+file);
// Only CorePlatformIT uses this configuration. Shared account mutations stay
// sequential; UI fixtures use fresh browser contexts and their own mock routes.
export default defineConfig({...base,workers:4,projects:[
  {name:'core-accounts',testMatch:sharedSessions,workers:1},
  // ExploratoryFreelanceIT supplies the real HTTP/MySQL fixtures and runs this spec.
  {name:'isolated-ui',testIgnore:['**/advisory.ui.spec.ts','**/qa-exploratory.spec.ts',...sharedSessions],workers:3},
]});
